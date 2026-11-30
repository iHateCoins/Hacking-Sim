// The money economy: residents earn and spend, businesses trade, owners draw
// surplus, and live balances are written into the fictional ledgers. Mixed onto
// Game.prototype. Tuning lives in ECON.

import { RNG } from './rng.js';
import { getNode } from './fs.js';

// Economy tuning. Daily, per-resident and per-employee amounts.
export const ECON = {
  costBase: 20,          // fixed daily cost of living
  benefit: 26,           // daily income for the unemployed (safety net / odd jobs)
  localShare: 0.55,      // fraction of a resident's spend that stays in town
  b2bPerHead: 170,       // per-employee external revenue, ordinary firms
  exportPerHead: 240,    // per-employee external revenue, tech/law/news (exports)
  overheadPerHead: 28,   // per-employee overhead
  overheadRent: 70,      // flat overhead per firm
  drawFloor: 15000,      // cash above this is drawn by the owner as personal income
  drawRate: 0.08,        // how fast the owner skims the surplus
  orgTarget: 33,         // town aims to keep roughly this many firms
  consumer: new Set(['retail', 'clinic', 'bank', 'utility', 'logistics']),
};

export const economyMethods = {

  // Write current balances into the simulated files, so a resident's home PC and
  // a bank's ledger show real, live wealth when you break in — the economy is
  // something you read by hacking, not a free UI readout.
  refreshFinances(cap) {
    const sim = this.world.sim;
    for (const net of Object.values(this.world.nets)) {
      if (net.player) continue;
      const org = net.orgId ? sim.orgs[net.orgId] : null;
      for (const m of net.machines) {
        if (!m.personId) continue;
        const p = sim.people[m.personId];
        if (!p) continue;
        const bt = getNode(m.fs, `/home/${p.login}/bank.txt`);
        if (bt && p.bank && sim.orgs[p.bank]) bt.c = `${sim.orgs[p.bank].name}\n${p.acct}\nbalance: $${(p.balance || 0).toLocaleString()}`;
        if (m.role === 'server' && org && org.ledger) {
          const led = getNode(m.fs, '/srv/ledger/accounts.db');
          if (led) {
            const holders = Object.values(sim.people).filter(x => x.bank === org.id).slice(0, 16);
            led.c = holders.map(x => `${x.acct}  ${cap(x.last)}  $${(x.balance || 0).toLocaleString()}`).join('\n') || '(no accounts)';
          }
        }
      }
    }
  },


  // One or more in-game days of money moving through the town. The loop:
  // residents earn wages and spend on cost-of-living; a share of that spending
  // is local business revenue; businesses also earn external/B2B income, pay
  // wages and overhead, and net slightly positive on average (with variance, so
  // weak firms still fail). Enough of it is a true sink (rent out of town, taxes)
  // that nothing runs away.
  economicStep(days) {
    const sim = this.world.sim;
    const r = new RNG(`econ:${this.s.seed}:${this.s.econ.day}`);
    const cap = s => s[0].toUpperCase() + s.slice(1);

    // Pass 1: residents earn and spend; build the day's local-spending pool.
    // A resident can only spend what they actually have, so the pool reflects
    // real expenditure (no money conjured from an overdrawn account).
    let consumerPool = 0;
    for (const id of sim.order) {
      const p = sim.people[id];
      if (p.lifestyle == null) p.lifestyle = 0.52 + r.next() * 0.26; // stable spend ratio
      const means = p.employer ? (p.salary || 0) / 365 : 95;
      const income = p.employer ? means : ECON.benefit; // wage, or a small safety net
      const wantCost = (ECON.costBase + p.lifestyle * means) * days;
      const available = (p.balance || 0) + income * days;
      const spend = Math.max(0, Math.min(wantCost, available)); // can't spend what you don't have
      p.balance = Math.round(available - spend);
      consumerPool += (spend / days) * ECON.localShare; // back to per-day for distribution
    }

    // Pass 2: route local spending to consumer firms and run every firm's books.
    const orgs = Object.values(sim.orgs);
    let consumerWeight = 0;
    for (const o of orgs) if (ECON.consumer.has(o.kind)) consumerWeight += o.employees.length || 1;
    for (const org of orgs) {
      if (org.cash == null) org.cash = 3000 + org.employees.length * 1500;
      const heads = org.employees.length;
      const payroll = org.employees.reduce((s, eid) => s + (sim.people[eid].salary || 0), 0) / 365;
      const perHead = (org.kind === 'tech' || org.kind === 'law' || org.kind === 'news') ? ECON.exportPerHead : ECON.b2bPerHead;
      const external = heads * perHead * (0.8 + r.next() * 0.5);
      const consumer = (ECON.consumer.has(org.kind) && consumerWeight) ? consumerPool * ((heads || 1) / consumerWeight) : 0;
      const overhead = heads * ECON.overheadPerHead + ECON.overheadRent;
      const before = org.cash;
      org.cash = Math.round(org.cash + (external + consumer - payroll - overhead) * days);
      // Owners draw surplus as personal income — caps runaway firm cash and makes
      // business owners the town's wealthy (and juicy targets).
      if (org.cash > ECON.drawFloor) {
        const draw = (org.cash - ECON.drawFloor) * ECON.drawRate * days;
        org.cash = Math.round(org.cash - draw);
        // Surplus goes to the business owner, not the IT admin.
        const owner = org.ownerId && sim.people[org.ownerId];
        if (owner) owner.balance = Math.round((owner.balance || 0) + draw);
      }
      org.redDays = org.cash < 0 ? (org.redDays || 0) + days : 0;
      if (before >= 0 && org.cash < 0) this.recordEvent('business', 2, `${org.name} is struggling to make payroll.`, true, { org: org.id, kind: 'struggling' });
      else if (before < 12000 && org.cash >= 12000 && r.chance(0.4)) this.recordEvent('business', 1, `${org.name} is posting strong numbers and looking to hire.`, true, { org: org.id, kind: 'thriving' });
    }
    // Average wealth is measured AFTER owner draws, so it reflects the full day.
    let total = 0, n = 0;
    for (const id of sim.order) { total += sim.people[id].balance || 0; n++; }
    this.s.econ.avgBalance = n ? Math.round(total / n) : 0;
    this.refreshFinances(cap); // make the live wealth visible to anyone who hacks in
    // Lifecycle: firms that stay meaningfully insolvent for a while fail for good.
    // Banks are treated as too-important-to-vanish, so banking never disappears.
    for (const org of Object.values(sim.orgs)) {
      if (org.kind !== 'bank' && (org.redDays || 0) >= 5 && org.cash < -1500 && r.chance(0.35)) this.bankruptOrg(org);
    }
    this.socialStep(r); // the labour market and relationships move too
    // Keep the town's firm count near target: found eagerly when short, rarely when full.
    const orgCount = Object.keys(sim.orgs).length;
    if (orgCount < 48 && r.chance(orgCount < ECON.orgTarget ? 0.45 : 0.07)) this.foundBusiness(r);
  }
};
