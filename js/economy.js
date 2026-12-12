import {coverageRound} from './business-public.js';
import {coordinatorRound,staffRound,reviewOpenings,employmentRound,recordFinancialObservation} from './investigations.js';
import {educationStep} from './education.js';
// The money economy: residents earn and spend, businesses trade, owners draw
// surplus, and live balances are written into the fictional ledgers. Mixed onto
// Game.prototype. Tuning lives in ECON.

import { RNG } from './rng.js';
import { getNode } from './fs.js';
import { BANKING } from './finance.js';
import { reviewBusiness,ownerDrawLimit,businessAvailability } from './npc-business.js';

// Economy tuning. Daily, per-resident and per-employee amounts.
export const ECON = {
  costBase: 20,          // fixed daily cost of living
  wageTaxBands: [25000, 75000], // fictional annual tax brackets
  wageTaxRates: [0.08, 0.18, 0.28],
  drawTax: 0.25,
  reserveMonths: 6,      // protected liquid buffer for optional large expenses
  purchaseChance: 1 / 28, // occasional durable goods, repairs, travel
  surplusPurchaseMin: 0.05,
  surplusPurchaseMax: 0.10,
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

  // Fictional tax brackets, evaluated on annual wages, not on accumulated savings.
  _dailyWageTax(salary) {
    const n = Math.max(0, salary || 0);
    const [a, b] = ECON.wageTaxBands, [x, y, z] = ECON.wageTaxRates;
    return (Math.min(n, a) * x + Math.max(0, Math.min(n, b) - a) * y + Math.max(0, n - b) * z) / 365;
  },
  _residentDailyCosts(p) {
    const lifestyle = Math.max(0.3, Math.min(0.85, p.lifestyle ?? 0.65));
    if (!p.employer) return ECON.costBase + 20 * lifestyle;
    const takeHome = Math.max(0, (p.salary || 0) / 365 - this._dailyWageTax(p.salary));
    return Math.max(ECON.costBase, takeHome * (0.76 + 0.22 * lifestyle));
  },
  // Wealthier residents periodically spend surplus on real outside-town goods/services.
  // No balance cap, confiscation, or automatic depletion of their emergency reserve.
  _residentMajorExpense(p, days, r) {
    if (p.age < 18 || !r.chance(1 - Math.pow(1 - ECON.purchaseChance, days))) return;
    if(!p.employer&&p.searchStarted!=null&&this.clock.min-p.searchStarted<14*1440)return;
    const checking = this.acctBalance(p.accChk), saving = this.acctBalance(p.accSav);
    const buffer = this._residentDailyCosts(p) * 30 * ECON.reserveMonths;
    const surplus = Math.max(0, checking + saving - buffer);
    const frugality = p.persona?.frugality ?? 0.5;
    const rate = ECON.surplusPurchaseMin + (ECON.surplusPurchaseMax - ECON.surplusPurchaseMin) * (1 - frugality);
    const amount = Math.min(Math.floor(surplus), Math.round(surplus * rate));
    if (amount < 50) return;
    const desc = r.pick(['Major purchase — household goods', 'Home and vehicle maintenance', 'Travel and discretionary expenses']);
    if (checking < amount) this.tx(p.accSav, p.accChk, amount - checking, 'Savings for major purchase');
    this.tx(p.accChk, this.s.fin.extWorld, amount, desc);
  },
  residentWealth() {
    const vals = this.world.sim.order.map(id => {
      const p = this.world.sim.people[id];
      return (p.balance || 0) + (p.savings || 0);
    }).sort((a, b) => a - b);
    const n = vals.length;
    const total = vals.reduce((s, v) => s + v, 0);
    const top = vals.slice(-Math.ceil(n / 10)).reduce((s, v) => s + v, 0);
    return { count: n, mean: n ? Math.round(total / n) : 0,
      median: n ? Math.round((vals[Math.floor((n - 1) / 2)] + vals[Math.floor(n / 2)]) / 2) : 0,
      top10Share: total > 0 ? Math.round(top / total * 100) : 0 };
  },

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
    const ext = this.s.fin.extWorld;

    // Pre-pass: make sure every firm has cash and a ledger account, and snapshot
    // the day's opening cash so struggling/thriving events compare fairly.
    const orgs = Object.values(sim.orgs);
    const cash0 = {};
    for (const org of orgs) {
      if (org.cash == null) org.cash = 3000 + org.employees.length * 1500;
      if (!org.accOp) this._openOrgAccount(org, r);
      cash0[org.id] = org.cash;
      reviewBusiness(this,org,ECON.overheadPerHead,ECON.overheadRent);
    }

    this.cryptoStep();        // advance the HushCoin market for the day
    this.commerceBegin(days); // roll market metrics, adjust prices, run B2B trade

    // Today's itemized shoppers: a rotating slice who buy from real businesses by
    // need and preference; everyone else's local spending still feeds an aggregate
    // pool. A resident's local spend is counted once, either way (no double-count).
    const sc = this.s.commerce, N = sim.order.length;
    const slice = Math.min(Math.ceil(N*28/150), N), shoppers = new Set();
    for (let k = 0; k < slice; k++) shoppers.add(sim.order[(sc.cursor + k) % N]);
    sc.cursor = (sc.cursor + slice) % N;

    // Pass 1: residents earn and spend; build the day's local-spending pool.
    // Wages flow from the employer's account (so payroll IS the sum of wages),
    // the unemployed draw a safety net from outside town, and spending splits into
    // out-of-town costs (the external sink) and local spending.
    const postings=new Map();
    let consumerPool = 0;
    for (const id of sim.order) {
      const p = sim.people[id];
      if (p.lifestyle == null) p.lifestyle = 0.52 + r.next() * 0.26; // stable spend ratio
      // Residents outside the employment age range cannot recover by finding a job.
      // Cover their modest living costs plus a small contingency; working-age
      // jobseekers retain the existing benefit and incentive to find employment.
      const income = p.employer ? (p.salary || 0) / 365 : (p.age<20||p.age>67 ? Math.ceil(this._residentDailyCosts(p))+2 : ECON.benefit); // wage, or a small safety net
      if (income > 0) {
        const emp = p.employer && sim.orgs[p.employer];
        const src = (emp && emp.accOp) ? emp.accOp : ext;
        const credit=this.tx(src, p.accChk, income * days, emp ? `Salary — ${emp.name}` : 'Assistance');
        const tax=emp&&this.tx(p.accChk, ext, Math.min(Math.round(this._dailyWageTax(p.salary) * days), p.balance || 0), 'Income tax');
        if(credit)postings.set(id,{minute:credit.t,ref:credit.id,org:emp?.id||null,source:emp?.name||'Assistance',amount:credit.amount,tax:tax?.amount||0});
      }
      const wantCost = this._residentDailyCosts(p) * days;
      const spend = Math.max(0, Math.min(Math.round(wantCost), p.balance || 0)); // can't spend what you don't have
      if (spend <= 0) continue;
      const local = Math.round(spend * ECON.localShare);
      const external = spend - local;
      if (external > 0) this.tx(p.accChk, ext, external, 'Living expenses'); // rent / out of town
      if (local > 0) {
        if (shoppers.has(id)) {
          const frug = (p.persona && p.persona.frugality != null) ? p.persona.frugality : 0.5;
          const got = this.commerceBuy(p, local, frug, r); // real purchases from real firms
          const rest = local - got;
          if (rest > 0) this.tx(p.accChk, ext, rest, 'Living expenses'); // unplaced remainder
        } else {
          this.tx(p.accChk, ext, local, 'Living expenses');
          consumerPool += local / days; // aggregate, distributed to firms below
        }
      }
    }

    // Pass 2: route local spending to consumer firms and run every firm's books.
    // Payroll already left via wages in pass 1, so here it's revenue in, overhead
    // out, and the owner's draw.
    // Aggregate consumer revenue is distributed weighted by headcount AND
    // reputation, so well-regarded firms win a bigger share — real competition.
    let consumerWeight = 0;
    const consumes = o => ECON.consumer.has(o.kind) && o.products && o.products.length;
    for (const o of orgs) if (consumes(o)) consumerWeight += (o.employees.length || 1) * (0.5 + o.commerce.reputation);
    for (const org of orgs) {
      const heads = org.employees.length;
      const perHead = (org.kind === 'tech' || org.kind === 'law' || org.kind === 'news') ? ECON.exportPerHead : ECON.b2bPerHead;
      const external = heads * (org.kind === 'bank' ? BANKING.servicePerHead : perHead) * (0.8 + r.next() * 0.5) * businessAvailability(this,org);
      const consumer = (consumes(org) && consumerWeight) ? consumerPool * (((heads || 1) * (0.5 + org.commerce.reputation)) / consumerWeight) : 0;
      const overhead = heads * ECON.overheadPerHead + ECON.overheadRent;
      if (external > 0) this.tx(ext, org.accOp, external * days, org.kind === 'bank' ? 'External banking services' : 'Revenue');
      if (consumer > 0) { this.tx(ext, org.accOp, consumer * days, 'Sales'); this.recordAggregateSale(org, consumer * days); }
      if (overhead > 0) this.tx(org.accOp, ext, overhead * days, 'Overhead');
      // Owners draw surplus as personal income — caps runaway firm cash and makes
      // business owners the town's wealthy (and juicy targets).
      if (org.kind !== 'bank' && org.cash > ECON.drawFloor) {
        const draw = ownerDrawLimit(org,Math.round((org.cash - ECON.drawFloor) * ECON.drawRate * days),org.cash);
        const owner = org.ownerId && sim.people[org.ownerId];
        if (owner && draw > 0) {
          this.tx(org.accOp, owner.accChk, draw, `Owner draw — ${org.name}`);
          this.tx(owner.accChk, ext, Math.round(draw * ECON.drawTax), 'Tax on owner distribution');
        }
      }
      const before = cash0[org.id];
      org.redDays = org.cash < 0 ? (org.redDays || 0) + days : 0;
      if (before >= 0 && org.cash < 0) {
        const event=this.recordEvent('business', 2, `${org.name} is struggling to make payroll.`, true, { org: org.id, kind: 'struggling' });
        recordFinancialObservation(this,event,org,{kind:'shortfall',before,after:org.cash});
      }
      else if (before < 12000 && org.cash >= 12000 && r.chance(0.4)) {
        const event=this.recordEvent('business', 1, `${org.name} is posting strong numbers and looking to hire.`, true, { org: org.id, kind: 'thriving' });
        recordFinancialObservation(this,event,org,{kind:'recovery',before,after:org.cash});
      }
    }
    for (const id of sim.order) this._residentMajorExpense(sim.people[id], days, r);
    this.financeStep(days); // service loans and handle defaults
    this.bankingStep(days); // portfolio income, savings interest and bank liquidity
    // Lifecycle: firms that stay meaningfully insolvent for a while fail for good.
    // Banks are treated as too-important-to-vanish, so banking never disappears.
    for (const org of Object.values(sim.orgs)) {
      if (org.kind !== 'bank' && (org.redDays || 0) >= 5 && org.cash < -1500 && r.chance(0.35)) this.bankruptOrg(org);
    }
    educationStep(this); // actual adult education, before future hiring decisions
    this.socialStep(r); // the labour market and relationships move too
    reviewOpenings(this);
    this.npcStep(days); // residents make their own decisions (incl. saving) and correspond
    // Keep the town's firm count near target: found eagerly when short, rarely when full.
    const orgCount = Object.keys(sim.orgs).length;
    const scale=sim.order.length/150;
    if (orgCount < Math.round(48*scale) && r.chance(1-Math.pow(1-(orgCount < Math.round(ECON.orgTarget*scale) ? 0.45 : 0.07),scale))) this.foundBusiness(r);
    coordinatorRound(this);
    employmentRound(this,postings);
    staffRound(this);
    coverageRound(this);
    this.undergroundStep(days); // small persistent fictional hacker community
    // Average checking wealth, measured at the very end so it reflects owner
    // draws, loan activity and NPC saving/spending decisions for the full day.
    let total = 0, n = 0;
    for (const id of sim.order) { total += sim.people[id].balance || 0; n++; }
    this.s.econ.avgBalance = n ? Math.round(total / n) : 0;
    this.refreshFinances(cap); // make the live wealth visible to anyone who hacks in
  }
};
