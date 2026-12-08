import { stampTree } from './fs.js';
// Business lifecycle: firms fail (network taken offline, contracts cancelled)
// and new firms are founded and come online. Mixed onto Game.prototype.

import { buildOrg, payFor, bankLimit } from './sim.js';
import { addOrgNetwork } from './netgen.js';
import { hostingStep } from './web-hosting.js';
import * as D from './data.js';
import {recordEmploymentFact} from './world-events.js';
import {publishInstitutionRecord,archiveInstitutionRecords} from './institution-records.js';

export const lifecycleMethods = {

  // Older worlds may have randomly generated excess banks. Consolidate once
  // after all subsystems load; retain the player's bank and customer accounts.
  consolidateBanks() {
    const sim = this.world.sim;
    const banks = sim.banks.map(id => sim.orgs[id]).filter(o => o && o.kind === 'bank');
    const limit = bankLimit(sim.order.length);
    if (banks.length <= limit) return;
    const primary = banks.find(b => b.id === this.p.bank);
    const keep = (primary ? [primary, ...banks.filter(b => b !== primary)] : banks).slice(0, limit);
    const retained = new Set(keep.map(b => b.id));
    for (const old of banks.filter(b => !retained.has(b.id))) {
      const dest = keep.slice().sort((a, b) => this._bankCustomers(a.id).length - this._bankCustomers(b.id).length)[0];
      const net = this.netOfOrg(old.id);
      for (const id of sim.order) if (sim.people[id].bank === old.id) sim.people[id].bank = dest.id;
      if (this.p.bank === old.id) this.p.bank = dest.id;
      for (const loan of Object.values(this.s.fin.loans)) if (loan.bank === old.id) loan.bank = dest.id;
      // Cancel only jobs whose target went offline; refund escrow in its native currency.
      for (const arr of [this.s.jobs.open, this.s.jobs.active]) {
        for (const job of arr.slice()) {
          if (job.targetOrg === old.id || (net && job.ip === net.ip)) {
            arr.splice(arr.indexOf(job), 1);
            this.refundJob(job);
            if (arr === this.s.jobs.active) this.mail(job.client, 're: ' + job.title, 'The bank merged and the target is offline. Contract cancelled.');
          } else if (job.escrowSrc === old.accOp) job.escrowSrc = dest.accOp;
        }
      }
      // Transfer the operating balance and funding/investment liabilities together.
      if (old.cash > 0) this.tx(old.accOp, dest.accOp, old.cash, 'Bank merger');
      else if (old.cash < 0) this.tx(dest.accOp, old.accOp, -old.cash, 'Bank merger — assumed deficit');
      for (const key of ['investments', 'wholesale', 'centralDebt', 'capital', 'recapitalized', 'incomeCarry', 'costCarry', 'centralCarry']) {
        dest.banking[key] = (dest.banking[key] || 0) + (old.banking[key] || 0);
      }
      // Preserve jobs where the surviving bank has room; release redundant staff.
      for (const id of old.employees.slice()) {
        const p = sim.people[id],previous={org:old.id,role:p.role,salary:p.salary};
        old.employees=old.employees.filter(x=>x!==id);
        p.workIp = null;p.employer=null;
        const ended=recordEmploymentFact(this,p,old,'ended',previous);if(ended)publishInstitutionRecord(this,old,'employment',p.id,ended.id);
        if (dest.employees.length < dest.sizeTarget) {
          p.employer = dest.id; dest.employees.push(id);
          const fact=recordEmploymentFact(this,p,dest,'started',null);
          if(fact)publishInstitutionRecord(this,dest,'employment',p.id,fact.id);
        } else { p.role = null; p.salary = 0; }
      }
      this.reassignOrgAdmin(dest);
      this.reconcileOrg(dest);
      archiveInstitutionRecords(this,old);
      if (net) this.removeNet(net);
      if (old.accOp) delete this.s.fin.accounts[old.accOp];
      delete sim.orgs[old.id];
      sim.banks = sim.banks.filter(id => id !== old.id);
      this.recordEvent('finance', 1, `${old.name} merged into ${dest.name}; customer balances and loans transferred intact.`, true, { org: dest.id });
    }
    this.refreshFinances(s => s[0].toUpperCase() + s.slice(1));
    this.mail('Banking notice', 'Local bank consolidation', 'Local banks have consolidated. Your existing bank login and account balances are unchanged. Closed bank networks are offline.');
    // Refill cancelled contracts only after the old networks have been removed.
    this.revalidateJobs();
  },

  // A business fails: everyone is laid off, its network goes offline for good,
  // contracts against it are cancelled, and the town reads about it.
  bankruptOrg(org) {
    const sim = this.world.sim;
    const staff=org.employees.slice();org.employees=[];
    for (const id of staff) {
      const p=sim.people[id],previous={org:org.id,role:p.role,salary:p.salary};
      p.employer=null;p.role=null;p.salary=0;p.workIp=null;
      const ended=recordEmploymentFact(this,p,org,'ended',previous);if(ended)publishInstitutionRecord(this,org,'employment',p.id,ended.id);
    }
    const net = Object.values(this.world.nets).find(nn => nn.orgId === org.id);
    const drop = (arr, active) => {
      for (const j of arr.slice()) {
        if (j.targetOrg === org.id || (net && j.ip === net.ip)) {
          arr.splice(arr.indexOf(j), 1);
          this.refundJob(j); // return any escrowed reward
          if (active) this.mail(j.client, `re: ${j.title}`, `Forget it — the target's gone under. Deal's off.`);
        }
      }
    };
    drop(this.s.jobs.open, false); drop(this.s.jobs.active, true);
    archiveInstitutionRecords(this,org);
    if (net) this.removeNet(net);
    if (org.accOp) delete this.s.fin.accounts[org.accOp];
    delete sim.orgs[org.id];
    const bi = sim.banks.indexOf(org.id); if (bi >= 0) sim.banks.splice(bi, 1);
    this.recordEvent('business', 2, `${org.name} has gone out of business.`, true, { org: org.id });
    while (this.normalOpenCount() < 4) if (!this.genJob()) break; // refill the board (issue 3)
  },


  // Take a network offline: kick anyone connected and forget it everywhere.
  removeNet(net) {
    for (const sh of this.shells) {
      sh.sessions = sh.sessions.filter((s, i) => i === 0 || s.net !== net);
      sh.trace = 0;
    }
    delete this.world.nets[net.ip];
    if (net.domain) delete this.world.domains[net.domain];
    this.s.admin = this.s.admin.filter(a => a.ip !== net.ip);
    this.s.reviews = this.s.reviews.filter(a => a.ip !== net.ip);
  },


  // A new firm is founded: it hires from the unemployed and comes online.
  foundBusiness(r) {
    const sim = this.world.sim;
    const pool = sim.order.map(id => sim.people[id]).filter(p => !p.employer && p.age >= 20 && p.age <= 60 && (p.jobSearchUntil||0)<=this.s.clock.min);
    if (pool.length < 2) return;
    const kind = r.pick(Object.keys(D.ORG_KINDS).filter(k => k !== 'bank')); // banks are rare; don't spawn them
    const org = buildOrg(sim, r, kind);
    const n = Math.min(pool.length, Math.max(2, Math.min(org.sizeTarget, r.int(2, 5))));
    for (let i = 0; i < n; i++) {
      const p = pool.splice(r.int(0, pool.length - 1), 1)[0];
      const role = i === 0 ? org.adminRole : r.pick(Object.keys(org.roles));
      p.employer = org.id; p.role = role;delete p.jobSearchUntil;
      p.salary = Math.round((payFor(role) * r.int(85, 120) / 100) / 500) * 500;
      if (!p.workPw) { p.workPw = p.homePw; p.workPwS = p.homePwS; }
      org.employees.push(p.id);
      if (role === org.adminRole && !org.adminId) org.adminId = p.id;
    }
    if (!org.adminId) org.adminId = org.employees[0];
    org.ownerId = org.employees[0]; // the founder owns it
    this._openOrgAccount(org, r); // give the new firm a ledger account
    this._openCommerce(org, r);   // products, prices and market metrics
    const createdNet=addOrgNetwork(this.world,sim,org,this.s.seed);
    for(const m of createdNet.machines)stampTree(m.fs,this.clock.min);
    for(const id of org.employees){const p=sim.people[id],fact=recordEmploymentFact(this,p,org,'started',null);if(fact)publishInstitutionRecord(this,org,'employment',id,fact.id);}
    if(this.s.webHosting)hostingStep(this,true);
    this.recordEvent('business', 1, `A new business, ${org.name}, opened on ${org.domain}.`, true, { org: org.id });
  }
};
