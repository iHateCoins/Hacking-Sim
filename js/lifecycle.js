// Business lifecycle: firms fail (network taken offline, contracts cancelled)
// and new firms are founded and come online. Mixed onto Game.prototype.

import { buildOrg, payFor } from './sim.js';
import { addOrgNetwork } from './netgen.js';
import * as D from './data.js';

export const lifecycleMethods = {

  // A business fails: everyone is laid off, its network goes offline for good,
  // contracts against it are cancelled, and the town reads about it.
  bankruptOrg(org) {
    const sim = this.world.sim;
    for (const id of org.employees.slice()) { const p = sim.people[id]; p.employer = null; p.role = null; p.salary = 0; p.workIp = null; }
    org.employees = [];
    const net = Object.values(this.world.nets).find(nn => nn.orgId === org.id);
    const drop = (arr, active) => {
      for (const j of arr.slice()) {
        if (j.targetOrg === org.id || (net && j.ip === net.ip)) {
          arr.splice(arr.indexOf(j), 1);
          this.refundContract(j); // return any escrowed reward
          if (active) this.mail(j.client, `re: ${j.title}`, `Forget it — the target's gone under. Deal's off.`);
        }
      }
    };
    drop(this.s.jobs.open, false); drop(this.s.jobs.active, true);
    if (net) this.removeNet(net);
    if (org.accOp) delete this.s.fin.accounts[org.accOp];
    delete sim.orgs[org.id];
    const bi = sim.banks.indexOf(org.id); if (bi >= 0) sim.banks.splice(bi, 1);
    this.recordEvent('business', 2, `${org.name} has gone out of business.`, true, { org: org.id });
    while (this.s.jobs.open.length < 4) if (!this.genJob()) break; // refill the board (issue 3)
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
    const pool = sim.order.map(id => sim.people[id]).filter(p => !p.employer && p.age >= 20 && p.age <= 60);
    if (pool.length < 2) return;
    const kind = r.pick(Object.keys(D.ORG_KINDS).filter(k => k !== 'bank')); // banks are rare; don't spawn them
    const org = buildOrg(sim, r, kind);
    const n = Math.min(pool.length, Math.max(2, Math.min(org.sizeTarget, r.int(2, 5))));
    for (let i = 0; i < n; i++) {
      const p = pool.splice(r.int(0, pool.length - 1), 1)[0];
      const role = i === 0 ? org.adminRole : r.pick(Object.keys(org.roles));
      p.employer = org.id; p.role = role;
      p.salary = Math.round((payFor(role) * r.int(85, 120) / 100) / 500) * 500;
      if (!p.workPw) { p.workPw = p.homePw; p.workPwS = p.homePwS; }
      org.employees.push(p.id);
      if (role === org.adminRole && !org.adminId) org.adminId = p.id;
    }
    if (!org.adminId) org.adminId = org.employees[0];
    org.ownerId = org.employees[0]; // the founder owns it
    this._openOrgAccount(org, r); // give the new firm a ledger account
    this._openCommerce(org, r);   // products, prices and market metrics
    addOrgNetwork(this.world, sim, org, this.s.seed);
    this.recordEvent('business', 1, `A new business, ${org.name}, opened on ${org.domain}.`, true, { org: org.id });
  }
};
