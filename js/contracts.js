import {offerJob,removeJob,activateJob,finishJob} from './job-state.js';
import {isWorldReview,requestReviewRecord} from './investigations.js';
// Contracts: feasibility (what access a machine yields), lead generation from
// the simulation's real structure, completion and its economic fallout, and
// board upkeep. Mixed onto Game.prototype.

import { RNG } from './rng.js';
import { getNode, put, file, walk } from './fs.js';
import * as W from './world.js';
import * as D from './data.js';
import {weaknessDisclosed} from './technology.js';


export const contractsMethods = {

  // ---- jobs & feasibility ----
  // What access the player could actually attain on a machine, by level:
  //  root       — root read access (including root file-only sessions)
  //  rootShell  — root shell, required to change root-owned files
  //  ownerShell — a shell as the box's own user (read+write their files)
  //  ownerFile  — read-only file access as that user (read their files)
  caps(net, m) {
    const seed = this.s.seed;
    const ok = (mm) => (v) => v.reqs.every(q => q.k === 'active' || W.reqMet(q, net, mm));
    const svcVulns = (mm, services) => services.filter(s=>weaknessDisclosed(this,s.lib,s.ver)).flatMap(s => W.getVulns(seed, s.lib, s.ver).filter(ok(mm)));
    const fwd = (mm) => mm.services.filter(s => net.fwd[s.port] === mm.lan);
    const router = net.machines[0];
    const pivot = W.getVulns(seed, D.ROUTER_LIB, router.routerVer).filter(ok(router)).some(v => v.result === 'shell')
      || net.machines.some(mm => !mm.isRouter && svcVulns(mm, fwd(mm)).some(v => v.result === 'shell'));
    const reach = [...svcVulns(m, fwd(m)), ...(pivot ? svcVulns(m, m.services) : [])];
    const kernel = W.getVulns(seed, D.KERNEL_LIB, m.kernelVer).filter(ok(m));
    const anyShell = reach.some(v => v.result === 'shell');
    const rootShell = reach.some(v => v.level==='root'&&v.result==='shell') || (anyShell&&kernel.some(v=>v.level==='root'&&v.result==='shell'));
    const root = rootShell||reach.some(v=>v.level==='root')||(anyShell&&kernel.some(v=>v.level==='root'));
    const user = m.users.find(u => u !== 'root');
    const ownerShell = rootShell || reach.some(v => v.result === 'shell' && W.landUser(m, v.level) === user);
    const ownerFile = root || ownerShell || reach.some(v => v.result === 'file' && W.landUser(m, v.level) === user);
    return { root, rootShell, ownerShell, ownerFile };
  },


  // Which contract types a machine can actually support, given its security
  // (sec 3+ keeps the target file root-owned, so those need root).
  feasibleTypes(net, m) {
    const c = this.caps(net, m);
    const t = [];
    if (c.root) t.push('creds');
    if (net.sec >= 3) { if(c.rootShell)t.push('delete');if(c.root)t.push('steal'); }
    else {
      if (c.ownerShell) t.push('delete');
      if (c.root || c.ownerFile) t.push('steal');
    }
    return t;
  },


  feasible(net, m) { return this.feasibleTypes(net, m).length > 0; },

  // Starter jobs must have a direct, permanently available route on the
  // actual objective machine. Do not count router access, pivots, temporary
  // active-user conditions, or privileges on a different LAN device.
  starterTypes(net,m){
    if(net.player||net.sec>2||m.isRouter||!m.personId)return [];
    const owner=this.world.sim.people[m.personId]?.login;
    if(!owner||!m.users.includes(owner))return [];
    const direct=m.services.filter(s=>net.fwd[s.port]===m.lan)
      .flatMap(s=>this.vulns(s.lib,s.ver))
      .filter(v=>v.reqs.every(q=>q.k!=='active'&&W.reqMet(q,net,m)));
    const root=direct.some(v=>v.level==='root');
    const readable=root||direct.some(v=>W.landUser(m,v.level)===owner);
    return [...(root?['creds']:[]),...(readable?['steal']:[])];
  },

  beginnerContract(job){
    if(this.advancedJob(job)||!['creds','steal'].includes(job.type))return false;
    const net=this.world.nets[job.ip],m=net?.machines.find(x=>x.lan===job.lan);
    return !!m&&this.starterTypes(net,m).includes(job.type)&&
      (job.type!=='steal'||!job.path.startsWith('/root/')||this.starterTypes(net,m).includes('creds'));
  },

  prepareStarterBoard(){
    const J=this.s.jobs;
    if(J.done>=3||this.s.busted)return;
    // Existing accepted work is never removed here. Replace only unsuitable
    // public offers on old profiles; normal refunds keep escrow reconciled.
    for(const j of J.open.slice()){
      if(j.sponsor||this.advancedJob(j)||this.beginnerContract(j))continue;
      removeJob(J,j);this.refundJob(j);
    }
    while(this.normalOpenCount()<4)if(!this.genJob())break;
  },


  // Can an existing contract still be completed? (used after the world changes)
  jobDoable(job) {
    if(this.advancedJob(job))return this.operationDoable(job);
    const net = this.world.nets[job.ip];
    if (!net) return false;
    const m = net.machines.find(x => x.lan === job.lan);
    if (!m) return false;
    if(job.starter&&!this.beginnerContract(job))return false;
    const c = this.caps(net, m);
    if (job.type === 'creds') return c.root && m.users.includes(job.user);
    const rootOwned = job.path && job.path.startsWith('/root');
    if (job.type === 'delete') return rootOwned ? c.rootShell : c.ownerShell;
    if (job.type === 'steal') return rootOwned ? c.root : (c.root || c.ownerFile);
    return false;
  },


  // Drop any contracts the world has made impossible, then refill the board.
  revalidateJobs() {
    const kill = (arr, active) => {
      for (const j of arr.slice()) {
        if (!this.jobDoable(j)) {
          removeJob(this.s.jobs,j,active);
          this.refundJob(j); // return the escrowed reward to the client
          if (active) this.mail(j.client, `re: ${j.title}`, `No good — your way in got shut. Call it off.`);
        }
      }
    };
    kill(this.s.jobs.open, false);
    kill(this.s.jobs.active, true);
    this.reconcileReleasedDesks();
    while (this.normalOpenCount() < 4) if (!this.genJob()) break;
  },


  // Contracts emerge from the simulation. A lead is a real motive that already
  // exists in the world — a business rivalry, a bank debt, a grudge between two
  // people who know each other — and the target's machine holds the real data.
  normalOpenCount() { return this.s.jobs.open.filter(j => !j.sponsor&&!this.advancedJob(j)).length; },

  genJob(sponsor = null) {
    this.reconcileReleasedDesks();
    const r = new RNG(`${this.s.seed}:job:${this.s.nextId}`);
    const sim = this.world.sim;
    const level = Math.min(5, 1 + Math.floor(this.s.jobs.done / 3));
    const starter=!sponsor&&this.s.jobs.done<3;
    const taken = this.s.jobs.open.concat(this.s.jobs.active);
    if(sponsor){const advanced=this.operationOffer(r,sponsor,level,taken);if(advanced)return advanced;}

    // Breachable targets: a real person's machine we could actually get into.
    let cands = [];
    for (const net of Object.values(this.world.nets)) {
      if (net.player || net.sec > level + 1 || taken.some(j=>j.type==='audit'&&j.ip===net.ip)) continue;
      for (const m of net.machines) {
        if (m.isRouter || !m.personId) continue;
        if (taken.some(j => j.ip === net.ip && j.lan === m.lan)) continue;
        cands.push({ net, m, org: net.orgId ? sim.orgs[net.orgId] : null });
      }
    }
    cands = r.shuffle(cands);
    cands = starter ? cands.filter(c=>this.starterTypes(c.net,c.m).length) : cands.slice(0,90).filter(c=>this.feasible(c.net,c.m));
    if (!cands.length) return null;

    const homes=cands.filter(c=>c.net.type==='home'&&c.net.sec<=2);
    const lead = starter ? (this.lead_personal(r,homes,sim)||this.lead_personal(r,cands,sim)) : sponsor==='switchboard' ? (this.lead_espionage(r,cands,sim)||this.lead_personal(r,cands,sim)) : this.pickLead(r, cands, sim);
    if (!lead) return null;

    const { net, m, target, client, rel, source, motive } = lead;
    const where = net.domain || net.ip;
    const at = `"${m.host}" (${m.lan}) on ${where}`;
    // Only offer a contract type the player can actually pull off on this box.
    const types = starter?this.starterTypes(net,m):this.feasibleTypes(net, m);
    if (!types.length) return null;
    const simple=types.filter(t=>t==='creds'||t==='steal');
    const type = starter&&simple.length?r.pick(simple):(lead.forceType && types.includes(lead.forceType)) ? lead.forceType : r.pick(types);
    const bonus = (source === 'espionage' || source === 'debt') ? 280 : 0;
    const reward = starter?Math.round((150+net.sec*40+r.int(0,65))/10)*10:Math.round((220 + net.sec * 300 + r.int(0, 200) + (type === 'creds' ? 120 : 0) + bonus) / 50) * 50;
    const job = {
      id: this.s.nextId++, type, ip: net.ip, lan: m.lan, host: m.host, where,
      client: client.full, clientEmail: client.email, clientId: client.id,
      targetId: target.id, targetName: target.full, rel, source, reward, sec: net.sec, netType: net.type,
      targetOrg: net.orgId || null, clientOrg: client.employer || null, currency: 'fiat',
    };
    if(starter)job.starter=true;
    if(sponsor==='switchboard')job.sponsor=sponsor;
    // Some underground jobs pay in HushCoin. The crypto amount is fixed at
    // posting (not re-pegged to later price moves); its fiat value then floats.
    if (this.s.crypto && level >= 2 && (source === 'espionage' || source === 'debt' || net.sec >= 3) && r.chance(0.3)) {
      job.currency = 'crypto';
      job.rewardNul = this._nits(reward / this.s.crypto.price);
    }
    if (lead.loanId) job.loanId = lead.loanId; // debt contracts tie to a real loan
    if (type === 'creds') {
      job.user = target.login;
      job.answer = m.pw[target.login];
      job.title = source === 'espionage' ? `Login into ${net.name}` : `${target.full}'s password`;
      job.desc = `${motive} I need the login password for "${target.login}" on ${at}. Crack it off the machine, then: submit ${job.id} <password>`;
    } else {
      const pool = source === 'espionage' ? ['client_list', 'pricing', 'contracts', 'roadmap', 'accounts']
        : source === 'debt' ? ['loan_record', 'ledger', 'statement', 'collateral']
        : ['evidence', 'photos', 'messages', 'memo', 'records'];
      const name = r.pick(pool) + '_' + r.hex(4) + r.pick(['.dat', '.txt', '.pdf']);
      const owner = net.sec >= 3 ? 'root' : target.login;
      const path = (owner === 'root' ? '/root/' : `/home/${target.login}/`) + name;
      const token = `#${r.hex(12)}`;
      put(m.fs, path, file(`${r.pick(['CONFIDENTIAL', 'do not share', 'private'])}\nre: ${target.full}\nref ${token}\n${'x'.repeat(r.int(8, 24))}`, owner, false),this.clock.min);
      job.path = path; job.token = token;
      if (type === 'delete') {
        job.title = source === 'debt' ? `Erase a record at ${net.name}` : `Delete a file on ${m.host}`;
        job.desc = `${motive} There's a file that needs to disappear: ${path} on ${at}. Delete it; I'll know when it's gone.`;
      } else {
        job.title = source === 'espionage' ? `Steal data from ${net.name}` : `Retrieve a file from ${m.host}`;
        job.desc = `${motive} Get me ${path} from ${at}. "get" it from a shell or file session on the target; I'll pay automatically when the file is downloaded to your personal ~/Downloads folder (or another folder under /home/your-username). No need to move it afterward.`;
      }
    }
    // The client escrows the reward from a real account/wallet.
    if (job.currency === 'crypto') this.cryptoFundContract(job, client.id);
    else this.fundContract(job, client.id, job.source === 'espionage' ? client.employer : null);
    if(!offerJob(this.s.jobs,job)){this.refundJob(job);return null;}
    return job;
  },


  // Try each kind of motive in a shuffled order; the first the world supports wins.
  pickLead(r, cands, sim) {
    for (const kind of r.shuffle(['espionage', 'debt', 'personal', 'personal'])) {
      const L = this['lead_' + kind](r, cands, sim);
      if (L) return L;
    }
    for (const c of cands) { const L = this.personalFrom(r, c, sim); if (L) return L; }
    return null;
  },


  personalFrom(r, cand, sim) {
    const target = sim.people[cand.m.personId];
    const client = target.contacts.length ? sim.people[r.pick(target.contacts)] : sim.people[r.pick(sim.order)];
    if (!client || client.id === target.id) return null;
    const rel = W.relationLabel(sim, client.id, target.id);
    return { net: cand.net, m: cand.m, target, client, rel, source: 'personal', motive: this.motive(rel, target) };
  },

  lead_personal(r, cands, sim) {
    for(const c of r.shuffle(cands)){const lead=this.personalFrom(r,c,sim);if(lead)return lead;}
    return null;
  },


  // Corporate espionage: a firm losing ground wants an edge on the competitor
  // that's beating it. The target is preferentially a sector leader and the
  // client a rival doing worse — a motive drawn from the real market.
  lead_espionage(r, cands, sim) {
    const orgCands = cands.filter(c => c.org && c.org.employees.length);
    if (!orgCands.length) return null;
    const byKind = {};
    for (const o of Object.values(sim.orgs)) (byKind[o.kind] ??= []).push(o);
    // Consider stronger firms as targets first (highest market share).
    const ranked = orgCands.slice().sort((a, b) => this.marketShare(b.org) - this.marketShare(a.org));
    const ordered = r.chance(0.7) ? ranked : r.shuffle(orgCands);
    for (const c of ordered) {
      const B = c.org;
      const rivals = (byKind[B.kind] || []).filter(o => o.id !== B.id && o.adminId);
      if (!rivals.length) continue;
      // The worst-performing rival is the one most motivated to hire you.
      rivals.sort((a, b) => (this.marketShare(a) - (a.cash || 0) / 1e6) - (this.marketShare(b) - (b.cash || 0) / 1e6));
      const client = sim.people[rivals[0].adminId];
      const target = sim.people[c.m.personId];
      if (!client || client.id === target.id) continue;
      const rivalOrg = sim.orgs[client.employer];
      const share = Math.round(this.marketShare(B) * 100);
      const motive = `${rivalOrg ? rivalOrg.name : 'We'} is losing customers to ${B.name}${share ? `, now around ${share}% of our market` : ''}. I need to know how they're doing it.`;
      return { net: c.net, m: c.m, target, client, rel: 'rival firm', source: 'espionage', motive, forceType: r.chance(0.6) ? 'steal' : 'creds' };
    }
    return null;
  },


  // Debt: someone with a real outstanding loan at a bank wants the record gone.
  // The lead is sourced from actual loans in the financial subsystem, and the
  // job will erase that loan on completion.
  lead_debt(r, cands, sim) {
    const bankCands = cands.filter(c => c.org && c.org.kind === 'bank');
    if (!bankCands.length) return null;
    for (const c of r.shuffle(bankCands)) {
      const bank = c.org;
      const loans = Object.values(this.s.fin.loans).filter(l => l.bank === bank.id && (l.status === 'active' || l.status === 'default'));
      if (!loans.length) continue;
      const loan = r.pick(loans);
      const client = sim.people[loan.borrower];
      const target = sim.people[c.m.personId];
      if (!client || !target || client.id === target.id || client.employer === bank.id) continue;
      const amt = Math.round(loan.balance).toLocaleString();
      const motive = loan.status === 'default'
        ? `I defaulted on a $${amt} loan at ${bank.name} and they're coming after me.`
        : `${bank.name} is about to call in my $${amt} loan.`;
      return { net: c.net, m: c.m, target, client, rel: 'in debt', source: 'debt', motive, forceType: 'delete', loanId: loan.id };
    }
    return null;
  },


  motive(rel, target) {
    const r = new RNG('motive:'+this.s.seed+':'+rel+':'+target.id);
    const r_pick = (...options) => r.pick(options);
    const t = target.first[0].toUpperCase() + target.first.slice(1);
    if (rel === 'partner') return r_pick(`I think ${t} is seeing someone else.`, `${t} and I share everything. Supposedly.`);
    if (rel === 'family') return r_pick(`It's family business. ${t}.`, `${t} owes me, and won't admit it.`);
    if (rel === 'coworker') return r_pick(`${t} is up for the same promotion I am.`, `${t} took credit for my work.`);
    return r_pick(`${t} has something of mine.`, `Let's just say ${t} and I have history.`);
  },


  contractBoardAction(action,id,answer=''){
    if(this.s.busted||!this.livingWorkReady())return {err:'Connect and join Accomplice to access work.'};
    if(!Number.isSafeInteger(id)||id<=0)return {err:'Invalid contract number.'};
    const J=this.s.jobs;
    this.operationExpire();this.prepareStarterBoard();
    if(action==='negotiate'||action==='remediate')return action==='negotiate'?this.operationNegotiate(id):this.operationRemediate(id);
    if(action==='accept'){
      const j=J.open.find(x=>x.id===id);
      if(!j)return {err:'no open contract #'+id};
      if(J.active.length>=3)return {err:'You already hold 3 contracts.'};
      if(!this.operationAccept(j))return {err:'This opportunity is no longer available.'};
      if(!activateJob(J,j))return {err:'This opportunity is no longer available.'};
      this.mail(j.client,j.title,j.desc+'\n\nPayment: '+this.rewardText(j));
      while(this.normalOpenCount()<4)if(!this.genJob())break;
      return {ok:true,message:'Accepted #'+id+'. Details sent to your mail.',job:j};
    }
    const j=J.active.find(x=>x.id===id);
    if(!j)return {err:'no active contract #'+id};
    if(action==='request-record')return requestReviewRecord(this,j);
    if(action==='drop'){
      removeJob(J,j,true);this.refundJob(j,'abandoned');this.factionContractDropped(j);
      this.prepareStarterBoard();while(this.normalOpenCount()<4)if(!this.genJob())break;
      return {ok:true,message:'Dropped #'+id+'.'+(j.sponsor?' Private referral trust reduced.':' No reputation penalty.')};
    }
    if(action==='submit'){
      if(this.advancedJob(j))return this.operationSubmit(j,answer);
      if(j.type!=='creds')return {ok:true,message:'That contract checks itself. Just do the work.'};
      if(answer!==j.answer)return {err:j.client+': that password does not work.'};
      this.completeJob(j);return {ok:true,message:'Contract completed.'};
    }
    return {err:'Unknown contract action.'};
  },

  jobById(id) { return this.s.jobs.active.find(j => j.id === id) || this.s.jobs.open.find(j => j.id === id); },

  // Reward shown in its native currency, with an approximate fiat value for HUSH.
  rewardText(job) {
    if (job.currency === 'crypto') return `${this.fmtNul(job.rewardNul)} HUSH (~$${Math.round(this.fiatOf(job.rewardNul)).toLocaleString()})`;
    return `$${(job.reward || 0).toLocaleString()}`;
  },
  // Return a contract's escrow to its client, in whichever currency it used.
  refundJob(job,status='cancelled') { if (job.currency === 'crypto') this.cryptoRefundContract(job); else this.refundContract(job); if(this.advancedJob(job))this.operationHistory(job,status); },


  completeJob(job) {
    if(!this.s.jobs.active.includes(job))return;
    if(this.advancedJob(job)&&(this.s.clock.min>=job.deadline||job.stage<(job.type==='audit'?2:3)))return;
    if(!finishJob(this.s.jobs,job))return;
    this.reconcileReleasedDesks();
    if(job.outcome!=='partial')this.factionContractComplete(job);
    if (job.currency === 'crypto') this.cryptoPayContract(job); // paid in HUSH to your exchange wallet
    else {const before=this.p.money;this.payContract(job);this.repayBenefactor(Math.max(0,this.p.money-before));} // actual fiat contract payout
    const paid = this.rewardText(job);
    this.operationHistory(job,'completed');
    this.mail(job.client, `re: ${job.title}`, job.outcome==='partial'?`Limited findings accepted. Paid you ${paid}; the review is closed.`:`Done. Paid you ${paid}. Pleasure doing business.`);
    this.onMessage(`\n$$ Contract #${job.id} complete. +${paid}${job.currency === 'crypto' ? ' (in your HushX wallet)' : ` (balance $${this.p.money})`}`, 'ok');
    this.recordEvent('contract', 0, job.outcome==='partial'?`Closed "${job.title}" with limited findings for ${job.client}.`:`Completed "${job.title}" for ${job.client}.`); // private to you
    // A debt contract wipes a real loan from the bank's books.
    if (job.loanId && this.s.fin.loans[job.loanId]) {
      this.eraseLoan(job.loanId);
      this.recordEvent('finance', 1, `A loan record vanished from ${this.world.sim.orgs[this.s.fin.loans[job.loanId].bank] ? this.world.sim.orgs[this.s.fin.loans[job.loanId].bank].name : 'a bank'}'s systems.`, true);
    }
    // Economic fallout: espionage/sabotage hurts the target firm (and helps the
    // client's). Enough hits can push a company into the red and under.
    const sim = this.world.sim;
    const ext = this.s.fin.extWorld;
    const tOrg = job.targetOrg && sim.orgs[job.targetOrg];
    if (tOrg && job.type!=='audit' && !isWorldReview(job) && (job.source === 'espionage' || job.type !== 'creds')) {
      const loss = new RNG('breach-loss:'+this.s.seed+':'+job.id).int(5000,11999);
      if (tOrg.accOp) this.tx(tOrg.accOp, ext, loss, 'Breach losses'); else tOrg.cash = (tOrg.cash || 0) - loss;
      const cOrg = job.clientOrg && sim.orgs[job.clientOrg];
      if (cOrg && job.source === 'espionage') { if (cOrg.accOp) this.tx(ext, cOrg.accOp, 3000, 'Competitive gain'); else cOrg.cash = (cOrg.cash || 0) + 3000; }
      if (job.source === 'espionage') this.recordEvent('business', 1, `${tOrg.name} lost ground after a data breach.`, true, { org: tOrg.id });
    }
    while (this.normalOpenCount() < 4) if (!this.genJob()) break;
    this.refreshOperations();
  },


  checkJobs() {
    for (const job of this.s.jobs.active.slice()) {
      if(this.advancedJob(job)){this.operationCheck(job);continue;}
      if (job.type === 'creds') continue;
      const net = this.world.nets[job.ip];
      const m = net.machines.find(x => x.lan === job.lan);
      if (job.type === 'delete' && !getNode(m.fs, job.path)) this.completeJob(job);
      if (job.type === 'steal') {
        const hm = this.homeNet.machines[1];
        const base = `/home/${this.p.user}`;
        const hdir = getNode(hm.fs, base);
        if (hdir && walk(hdir, base).some(p => { const n = getNode(hm.fs, p); return n && n.t === 'f' && n.c.includes(job.token); })) this.completeJob(job);
      }
    }
  }
};
