import {recordFinancialObservation,recordPersonalObservation,recordPersonalRecovery} from './investigations.js';
// The financial subsystem. One authoritative place for accounts, transactions
// and loans — mixed onto Game.prototype like the other subsystems.
//
// Balances are NOT duplicated: an account points at the single field that
// already holds the balance (a person's `balance`, an org's `cash`, the
// player's `money`), plus one new field for savings. Every flow of money —
// salaries, living costs, business revenue, overhead, owner draws, contract
// payouts, purchases, loan payments — goes through tx(), which adjusts those
// fields and files a bounded transaction record on each side. Money that enters
// or leaves the town (wages' ultimate source, taxes, out-of-town spending,
// benefits, interest) flows through an explicit external account, so the ledger
// is always balanced. Everything is fictional and in-memory.

import { RNG, fakeHash } from './rng.js';
import { makePassword } from './sim.js';

const DAY = 1440;
// Simplified fictional banking model. The local ledger represents customer cash
// separately; an explicit outside-town funding/investment book avoids reusing it.
export const BANKING = {
  initialRate: 0.045, minRate: 0.02, maxRate: 0.08, reviewDays: 90,
  discountSpread: 0.01, savingRateFactor: 0.35,
  wholesaleSpread: 0.01, investmentSpread: 0.02,
  portfolioPerHead: 300000, wholesaleFraction: 0.9,
  capitalBase: 100000, capitalPerHead: 40000,
  reserveFraction: 0.05, reserveBase: 15000,
  servicePerHead: 230, regionalServiceBase: 100, regionalServicePerCustomer: 3,
  loanSpreadMin: 0.035, loanSpreadMax: 0.12, collateralFraction: 0.6,
  dividendRate: 0.025,
};
const HIST_CAP = { checking: 10, savings: 6, org: 12, player: 30, ext: 0 };

export const financeMethods = {
  // ---- setup (idempotent; safe on new game and on load) ----
  initFinance() {
    if (this.s.fin) { this._finReconcile(); return; }
    const sim = this.world.sim;
    const r = new RNG('fin:' + this.s.seed);
    const fin = this.s.fin = { seq: 1, txSeq: 1, loanSeq: 1, accounts: {}, loans: {}, nos: {} };
    fin.extWorld = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-WORLD', cap: 0 });
    this.acct(fin.extWorld).bal = 0;
    fin.escrow = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-ESCROW', cap: 0 });
    this.acct(fin.escrow).bal = 0;
    // Player banks at the first bank in town.
    this.s.player.bank = sim.banks[0] || null;
    if (this.s.player.savings == null) this.s.player.savings = 0;
    this.s.player.accChk = this._openAccount({ type: 'checking', owner: { type: 'player' }, field: 'money', no: this._genNo(r), cap: HIST_CAP.player });
    this.s.player.accSav = this._openAccount({ type: 'savings', owner: { type: 'player' }, field: 'savings', no: this._genNo(r), cap: HIST_CAP.savings });
    if (!this.s.player.bankPw) this.s.player.bankPw = makePassword(r, 3).pw;
    for (const id of sim.order) this._openPerson(sim.people[id], r);
    for (const org of Object.values(sim.orgs)) this._openOrgAccount(org, r);
    this.initBanking();
    this._seedLoans(r);
    const bank = this.s.player.bank && sim.orgs[this.s.player.bank];
    if (bank) this.mail(bank.name, 'Your online banking', `Welcome. Your account is set up at ${bank.name} (${bank.domain}).\n\nSign in with:\n  username: ${this.s.player.user}\n  password: ${this.s.player.bankPw}\n\nYou can check your balance, move money between checking and savings, and more. Keep this to yourself.`);
  },

  // Keep accounts in step with the world (new orgs get accounts; dead ones drop),
  // and backfill system accounts that an older save may be missing.
  _finReconcile() {
    const fin = this.s.fin;
    if (fin.extWorld == null || !fin.accounts[fin.extWorld]) { fin.extWorld = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-WORLD', cap: 0 }); this.acct(fin.extWorld).bal = 0; }
    if (fin.escrow == null || !fin.accounts[fin.escrow]) { fin.escrow = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-ESCROW', cap: 0 }); this.acct(fin.escrow).bal = 0; }
    const sim = this.world.sim;
    for (const id of sim.order) if (!sim.people[id].accChk) this._openPerson(sim.people[id], new RNG('fin:' + this.s.seed + ':' + id));
    for (const org of Object.values(sim.orgs)) if (!org.accOp) this._openOrgAccount(org, new RNG('fin:' + this.s.seed + ':' + org.id));
    this.initBanking();
  },

  _genNo(r) { let no; do { no = 'ACC' + r.int(100000, 999999); } while (this.s.fin.nos[no]); this.s.fin.nos[no] = 1; return no; },
  _openAccount(spec) {
    const id = 'a' + (this.s.fin.seq++);
    this.s.fin.accounts[id] = { id, no: spec.no, type: spec.type, owner: spec.owner, field: spec.field, history: [], cap: spec.cap };
    return id;
  },
  _openPerson(p, r) {
    if (p.accChk) return;
    if (p.savings == null) {
      // Allocate the opening liquid balance; savings are not newly created money.
      p.savings = Math.max(0, Math.round((p.balance || 0) * (0.1 + r.next() * 0.6)));
      p.balance -= p.savings;
    }
    if (!p.bankPw) { const bp = r.chance(p.reuse) ? { pw: p.homePw, s: p.homePwS } : makePassword(r, p.homePwS); p.bankPw = bp.pw; this.world.sim.pw[fakeHash(bp.pw)] = { pw: bp.pw, s: bp.s }; }
    // Account numbers must be globally unique: a resident's seeded number can
    // collide with another's, so regenerate on any clash.
    if (!p.acct || this.s.fin.nos[p.acct]) p.acct = this._genNo(r); else this.s.fin.nos[p.acct] = 1;
    p.accChk = this._openAccount({ type: 'checking', owner: { type: 'person', id: p.id }, field: 'balance', no: p.acct, cap: HIST_CAP.checking });
    p.accSav = this._openAccount({ type: 'savings', owner: { type: 'person', id: p.id }, field: 'savings', no: this._genNo(r), cap: HIST_CAP.savings });
  },
  _openOrgAccount(org, r) {
    if (org.accOp) return;
    org.accOp = this._openAccount({ type: 'checking', owner: { type: 'org', id: org.id }, field: 'cash', no: this._genNo(r), cap: HIST_CAP.org });
  },

  // ---- balances (read/write the single authoritative field) ----
  acct(id) { return this.s.fin.accounts[id]; },
  acctBalance(id) {
    const a = this.s.fin.accounts[id]; if (!a) return 0;
    const o = a.owner;
    if (o.type === 'ext') return a.bal || 0;
    if (o.type === 'player') return this.s.player[a.field] || 0;
    if (o.type === 'org') { const org = this.world.sim.orgs[o.id]; return org ? (org[a.field] || 0) : 0; }
    const p = this.world.sim.people[o.id]; return p ? (p[a.field] || 0) : 0;
  },
  _setBalance(a, v) {
    v = Math.round(v);
    const o = a.owner;
    if (o.type === 'ext') { a.bal = v; return; }
    if (o.type === 'player') { this.s.player[a.field] = v; return; }
    if (o.type === 'org') { const org = this.world.sim.orgs[o.id]; if (org) org[a.field] = v; return; }
    const p = this.world.sim.people[o.id]; if (p) p[a.field] = v;
  },
  acctAdjust(id, delta) { const a = this.s.fin.accounts[id]; if (a) this._setBalance(a, this.acctBalance(id) + delta); },
  acctByNo(no) { for (const id in this.s.fin.accounts) if (this.s.fin.accounts[id].no === no) return id; return null; },
  playerAccounts() { return [this.s.player.accChk, this.s.player.accSav].filter(id => id && this.s.fin.accounts[id]); },
  accountsOfPerson(pid) { const p = this.world.sim.people[pid]; return p ? [p.accChk, p.accSav, p.accPhilanthropy].filter(id => id && this.s.fin.accounts[id]) : []; },

  initBenefactor(){
    if(this.s.benefactor)return;
    const actor=this.mentorActor(),person=this.world.sim.people[actor?.personId];
    if(!person?.accChk)throw Error('Benefactor has no ledger account');
    const r=new RNG('benefactor:'+this.s.seed),amount=120;
    person.philanthropy=0;
    const account=person.accPhilanthropy=this._openAccount({type:'checking',owner:{type:'person',id:person.id},field:'philanthropy',no:this._genNo(r),cap:30});
    this.acct(account).label='Philanthropy';
    this.s.benefactor={account,personId:person.id,owed:0,advances:0};
    const local=Math.min(Math.max(0,this.acctBalance(person.accChk)),amount);
    if(local)this.tx(person.accChk,account,local,'Reserve allocation');
    if(local<amount)this.tx(this.s.fin.extWorld,account,amount-local,'Opening reserve funding');
    if(!this.tx(account,this.p.accChk,amount,'Personal assistance'))throw Error('Benefactor funding failed');
    this.s.benefactor.owed=amount;this.s.benefactor.advances=1;
    this.mentorMail('A little help','Check your account. I put $120 in there.\n\nYou need a roof and a working outlet. The coffee shop Wi-Fi lets you reach rentals.prestige. Look for a garage. Four days up front will run you $40.\n\nPay me back from your first completed job.');
  },
  recoveryAdvance(){
    const l=this.s.living,b=this.s.benefactor;
    if(!b||!l?.m25Start||l.housing!=='street'||!l.collapses||b.lastRecovery===l.collapses)return 0;
    if(Math.max(0,this.p.money)+Math.max(0,this.p.savings||0)>=40)return 0;
    const account=b.account,person=this.world.sim.people[b.personId],floor=120;
    // The benefactor funds a short reserve from their checking balance, with
    // an explicit outside-world donor contribution only when necessary.
    let reserve=this.acctBalance(account),short=Math.max(0,floor-reserve);
    if(short){const local=Math.min(short,Math.max(0,this.acctBalance(person?.accChk)));
      if(local&&this.tx(person.accChk,account,local,'Recovery reserve funding'))short-=local;
      if(short&&!this.tx(this.s.fin.extWorld,account,short,'Outside donor reserve funding'))return 0;
    }
    reserve=this.acctBalance(account);if(reserve<floor||!this.tx(account,this.p.accChk,reserve,'Recovery assistance'))return 0;
    b.owed=floor;b.advances++;b.lastRecovery=l.collapses;
    this.mentorMail('Back where we started','I heard you lost your place. I sent you $'+reserve.toLocaleString()+' to get back on your feet. Find another garage. Same arrangement as before.');
    return reserve;
  },
  repayBenefactor(payout){
    const b=this.s.benefactor;if(!b||!b.owed||!Number.isSafeInteger(payout)||payout<=0)return 0;
    const amount=Math.min(b.owed,payout,Math.max(0,this.p.money));
    if(!amount||!this.tx(this.p.accChk,b.account,amount,'Advance repayment'))return 0;
    b.owed-=amount;if(!b.owed)this.mentorMail('Square','We are even. Keep working.');return amount;
  },
  // ---- the one transaction primitive ----
  tx(srcId, dstId, amount, desc) {
    amount = Math.round(amount);
    if (!Number.isSafeInteger(amount) || !(amount > 0) || !this.s.fin.accounts[srcId] || !this.s.fin.accounts[dstId]) return null;
    const src=this.acctBalance(srcId),dst=this.acctBalance(dstId);
    if(!Number.isSafeInteger(src)||!Number.isSafeInteger(dst)||!Number.isSafeInteger(src-amount)||!Number.isSafeInteger(dst+amount))return null;
    this.acctAdjust(srcId, -amount);
    this.acctAdjust(dstId, amount);
    // M25 diagnostics: distinguish regional flows from local ledger circulation.
    // Escrow and central accounts are internal, not the external world.
    const flow=this.s.fin.flows??={inflow:0,outflow:0,internal:0};
    if(srcId!==dstId){
      const key=srcId===this.s.fin.extWorld?'inflow':dstId===this.s.fin.extWorld?'outflow':'internal';
      flow[key]+=amount;
    }
    const id = 't' + (this.s.fin.txSeq++);
    this._pushHist(srcId, -amount, desc, dstId);
    this._pushHist(dstId, amount, desc, srcId);
    return { id, t: this.s.clock.min, src: srcId, dst: dstId, amount, desc };
  },
  _pushHist(id, amt, desc, otherId) {
    const a = this.s.fin.accounts[id]; if (!a || a.owner.type === 'ext' || a.cap === 0) return;
    const other = this.s.fin.accounts[otherId];
    const anonymousAssistance=a.owner.type==='player'&&otherId===this.s.benefactor?.account&&['Personal assistance','Advance repayment','Recovery assistance'].includes(desc);
    a.history.push({ t: this.s.clock.min, amt, desc, other: anonymousAssistance?'Private remittance':other ? other.no : '—' });
    if (a.history.length > a.cap) a.history.splice(0, a.history.length - a.cap);
  },

  // Diagnostic snapshot computed on demand, not stored redundantly in saves.
  // Balances are signed liquid ledger values, not net worth/property equity.
  economicFlowSummary(){
    const fin=this.s.fin,liquid={player:0,person:0,org:0,ext:0};
    for(const a of Object.values(fin.accounts)){
      const kind=a.owner.type;if(Object.hasOwn(liquid,kind))liquid[kind]+=this.acctBalance(a.id);
    }
    const flow=fin.flows||{inflow:0,outflow:0,internal:0};
    return {...flow,netExternal:flow.inflow-flow.outflow,liquid};
  },
  // Player-facing helpers: earn routes money in from the outside world, spend out.
  earn(amount, desc) { return this.tx(this.s.fin.extWorld, this.s.player.accChk, amount, desc); },
  spend(amount, desc) { return this.tx(this.s.player.accChk, this.s.fin.extWorld, amount, desc); },

  // ---- contract escrow ----
  // When a contract is posted, the client escrows the reward from a real account
  // (the hiring firm's for corporate espionage, otherwise the client's own).
  // Whatever they can't cover is topped up from outside town, so the board never
  // stalls, but the money the player earns is drawn from the town's accounts.
  fundContract(job, clientPersonId, clientOrgId) {
    const sim = this.world.sim;
    const org = clientOrgId && sim.orgs[clientOrgId];
    const person = clientPersonId && sim.people[clientPersonId];
    const src = (org && org.accOp) ? org.accOp : (person && person.accChk);
    job.escrow = 0; job.escrowSrc = null;
    if (!src) return;
    const amt = Math.max(0, Math.min(job.reward, Math.floor(this.acctBalance(src) * 0.9)));
    if (amt > 0) { this.tx(src, this.s.fin.escrow, amt, `Escrow — ${job.title}`); job.escrow = amt; job.escrowSrc = src; }
  },
  payContract(job) {
    const esc = job.escrow || 0;
    if (esc > 0) this.tx(this.s.fin.escrow, this.s.player.accChk, esc, `Contract: ${job.title}`);
    const rest = (job.reward || 0) - esc;
    if (rest > 0) this.tx(this.s.fin.extWorld, this.s.player.accChk, rest, `Contract: ${job.title}`);
  },
  refundContract(job) {
    const esc = job.escrow || 0;
    if (esc > 0) {
      const dst = (job.escrowSrc && this.s.fin.accounts[job.escrowSrc]) ? job.escrowSrc : this.s.fin.extWorld;
      this.tx(this.s.fin.escrow, dst, esc, `Refund — ${job.title}`);
    }
    job.escrow = 0;
  },

  // ---- transfers (used by the bank website) ----
  transfer(fromId, toNo, amount, desc, byPlayerOwnAccount) {
    amount = Math.round(amount);
    if (!Number.isSafeInteger(amount)||!(amount > 0)) return { error: 'Enter a valid amount greater than zero.' };
    const from = this.s.fin.accounts[fromId];
    if (!from) return { error: 'Unknown source account.' };
    const toId = this.acctByNo((toNo || '').trim());
    if (!toId) return { error: 'No account with that number.' };
    if (toId === fromId) return { error: 'Choose a different destination.' };
    const to=this.acct(toId);
    if(from.owner.type==='player'&&to.owner.type!=='player'&&this.justiceRestricted())return {error:'Temporary civic restriction: third-party bank transfers unavailable. See Case Desk.'};
    if (this.acctBalance(fromId) < amount) return { error: 'Insufficient funds.' };
    const posted=this.tx(fromId, toId, amount, desc || 'Transfer');
    if(!posted)return {error:'Transfer unavailable.'};
    // Moving money out of someone else's account is theft — the bank notices.
    if (!byPlayerOwnAccount && from.owner.type === 'person') {
      const bank = this._bankOfAccount(from);
      // A flagged transfer is attributed only when the recorded destination
      // identifies the player's own account. Other fraud remains an incident.
      if(to.owner.type==='player')this.addHeat(2, `A fraudulent transfer to your account was flagged${bank ? ' at ' + bank.name : ''}.`,{kind:'fraud',txId:posted.id,label:bank?.name||'Bank',victim:fromId,amount});
      this.recordEvent('incident', 2, `${bank ? bank.name : 'A bank'} reported a fraudulent transfer from a customer account.`, true);
    }
    return { ok: true };
  },
  // The bank an account actually belongs to — by the owner's bank, not the
  // player's.
  _bankOfAccount(a) {
    if (!a) return null;
    const o = a.owner;
    if (o.type === 'person') { const p = this.world.sim.people[o.id]; return p && p.bank ? this.world.sim.orgs[p.bank] : null; }
    if (o.type === 'player') return this.s.player.bank ? this.world.sim.orgs[this.s.player.bank] : null;
    if (o.type === 'org') return this.world.sim.orgs[o.id] || null;
    return null;
  },
  initBanking() {
    const fin = this.s.fin;
    if (!fin.central) {
      const acct = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-CENTRAL', cap: 0 });
      fin.central = { acct, rate: BANKING.initialRate, nextReview: this.s.econ.day + BANKING.reviewDays };
    }
    for (const bank of Object.values(this.world.sim.orgs)) if (bank.kind === 'bank') this._initBankBook(bank);
  },
  _initBankBook(bank) {
    if (bank.banking) return;
    const heads = Math.max(1, bank.employees.length);
    const investments = heads * BANKING.portfolioPerHead;
    const wholesale = Math.round(investments * BANKING.wholesaleFraction);
    // Existing negative operating balances are absorbed by a one-time outside
    // capital investment, not by changing customer deposits or forgiving loans.
    const capital = BANKING.capitalBase + heads * BANKING.capitalPerHead + Math.max(0, -(bank.cash || 0));
    bank.banking = { investments, wholesale, centralDebt: 0, capital, recapitalized: 0, incomeCarry: 0, costCarry: 0, centralCarry: 0 };
    this.tx(this.s.fin.extWorld, bank.accOp, capital, 'Opening bank capital');
    this.tx(this.s.fin.extWorld, bank.accOp, wholesale, 'Wholesale funding');
    this.tx(bank.accOp, this.s.fin.extWorld, investments, 'Investment portfolio purchase');
  },
  bankRates() {
    const base = this.s.fin.central.rate;
    return { base, savings: base * BANKING.savingRateFactor, discount: base + BANKING.discountSpread };
  },
  _bankCustomers(bankId) {
    const sim = this.world.sim;
    const customers = sim.order.map(id => sim.people[id]).filter(p => p.bank === bankId);
    if (this.p.bank === bankId) customers.push(this.p);
    return customers;
  },
  _reserveTarget(bank) {
    const deposits = this._bankCustomers(bank.id).reduce((s, p) => s + (p.balance ?? p.money ?? 0) + (p.savings || 0) + (p.philanthropy || 0), 0);
    return BANKING.reserveBase + Math.round(deposits * BANKING.reserveFraction);
  },
  _performingLoans(bankId) {
    return Object.values(this.s.fin.loans).reduce((s, l) => s + (l.bank === bankId && l.status === 'active' ? l.balance : 0), 0)+(this.s.fin.mortgage?.bank===bankId&&this.s.fin.mortgage.status==='active'?this.s.fin.mortgage.balance:0);
  },
  _centralCreditLimit(bank) {
    const b = bank.banking;
    return Math.floor(BANKING.collateralFraction * (Math.max(0, b.investments - b.wholesale) + this._performingLoans(bank.id)));
  },
  _bankLiquidity(bank, target) {
    const b = bank.banking;
    const amount = Math.max(0, Math.min(Math.ceil(target - bank.cash), this._centralCreditLimit(bank) - b.centralDebt));
    if (amount > 0) { this.tx(this.s.fin.central.acct, bank.accOp, amount, 'Central bank advance'); b.centralDebt += amount; }
  },
  bankingStep(days) {
    this.initBanking();
    const fin = this.s.fin, cb = fin.central, sim = this.world.sim;
    if (this.s.econ.day + days >= cb.nextReview) {
      const r = new RNG('central:' + this.s.seed + ':' + cb.nextReview), old = cb.rate;
      cb.rate = Math.max(BANKING.minRate, Math.min(BANKING.maxRate, Math.round((old + (BANKING.initialRate - old) * 0.15 + (r.next() - 0.5) * 0.015) * 400) / 400));
      cb.nextReview = this.s.econ.day + days + BANKING.reviewDays;
      if (cb.rate !== old) this.recordEvent('finance', 1, `Central bank sets its benchmark rate at ${(cb.rate * 100).toFixed(2)}%.`, true);
    }
    const rates = this.bankRates();
    const settle = (bank, field, amount, from, to, desc) => {
      const b = bank.banking; b[field] = (b[field] || 0) + amount;
      const whole = Math.floor(b[field]);
      if (whole > 0) { this.tx(from, to, whole, desc); b[field] -= whole; }
    };
    for (const bank of Object.values(sim.orgs)) {
      if (bank.kind !== 'bank') continue;
      const b = bank.banking, ext = fin.extWorld, customers = this._bankCustomers(bank.id);
      // Branches also serve regional commercial clients beyond the town.
      // The customer count proxies market size, not a fee on local deposits.
      this.tx(ext, bank.accOp, (BANKING.regionalServiceBase + BANKING.regionalServicePerCustomer * customers.filter(p => p !== this.p).length) * days, 'Regional payment and banking services');
      settle(bank, 'incomeCarry', b.investments * (rates.base + BANKING.investmentSpread) * days / 365, ext, bank.accOp, 'Investment interest');
      settle(bank, 'costCarry', b.wholesale * Math.max(0.005, rates.base - BANKING.wholesaleSpread) * days / 365, bank.accOp, ext, 'Wholesale funding interest');
      settle(bank, 'centralCarry', b.centralDebt * rates.discount * days / 365, bank.accOp, cb.acct, 'Central bank interest');
      for (const p of customers) {
        const a = this.acct(p.accSav); if (!a) continue;
        a.interestCarry = (a.interestCarry || 0) + Math.max(0, this.acctBalance(a.id)) * rates.savings * days / 365;
        const amount = Math.floor(a.interestCarry);
        if (amount > 0) { this.tx(bank.accOp, a.id, amount, 'Savings interest'); a.interestCarry -= amount; }
      }
      const target = this._reserveTarget(bank);
      this._bankLiquidity(bank, target);
      // Explicit last-resort recapitalization preserves essential banking.
      // Its cumulative cost is tracked separately from income and borrowing.
      if (bank.cash < 0) {
        const amount = target - bank.cash;
        const transaction=this.tx(ext, bank.accOp, amount, 'Emergency bank recapitalization');
        b.capital += amount; b.recapitalized += amount;
        const event=this.recordEvent('finance', 3, `${bank.name} received emergency capital after a liquidity crisis.`, true, { org: bank.id });
        recordFinancialObservation(this,event,bank,{kind:'capital',transaction});
      }
      if (b.centralDebt > 0 && bank.cash > target) {
        const amount = Math.min(b.centralDebt, bank.cash - target);
        this.tx(bank.accOp, cb.acct, amount, 'Central bank principal repayment'); b.centralDebt -= amount;
      }
      const owner = sim.people[bank.ownerId];
      if (owner && b.centralDebt === 0 && bank.cash > target * 2) {
        const amount = Math.round((bank.cash - target * 2) * BANKING.dividendRate * days);
        if (amount > 0) {
          this.tx(bank.accOp, owner.accChk, amount, 'Bank dividend');
          this.tx(owner.accChk, ext, Math.round(amount * 0.25), 'Tax on owner distribution');
        }
      }
    }
  },
  // Outstanding principal a bank currently has on its books.
  _bankExposure(bankId) { let s = 0; for (const l of Object.values(this.s.fin.loans)) if (l.bank === bankId && (l.status === 'active' || l.status === 'default')) s += l.balance; return s; },
  // Reasonable lending limits: a borrower's total debt stays within a multiple
  // of their annual income (or a floor for the unemployed), they hold at most a
  // couple of loans, and a bank won't lend past a multiple of its own cash.
  _canLend(bank, person, principal) {
    if (!bank || bank.kind !== 'bank' || !person) return false;
    const existing = this.loansOf(person.id);
    if (existing.length >= 2) return false;
    const income = person.salary || 12000;
    const debt = existing.reduce((s, l) => s + l.balance, 0);
    if (debt + principal > income * 1.5 + 4000) return false;
    this._initBankBook(bank);
    return bank.cash - principal >= this._reserveTarget(bank);
  },

  // ---- loans ----
  // A resident's own bank (fallbacks to any bank). Used for borrowing.
  _bankFor(person, r) { const sim = this.world.sim; return (sim.orgs[person.bank] && sim.orgs[person.bank].kind === 'bank') ? person.bank : (sim.banks.length ? r.pick(sim.banks) : null); },
  // A resident applies for a loan; the bank approves only within lending limits,
  // clamping the amount to what the borrower can reasonably service.
  requestLoan(personId, principalWanted, r) {
    const sim = this.world.sim;
    const person = sim.people[personId];
    if (!person) return null;
    const bankId = this._bankFor(person, r);
    const bank = bankId && sim.orgs[bankId];
    if (!bank) return null;
    const income = person.salary || 12000;
    const debt = this.loansOf(personId).reduce((s, l) => s + l.balance, 0);
    let principal = Math.round(Math.min(principalWanted, income * 1.5 + 4000 - debt));
    principal = Math.round(principal / 500) * 500;
    if (principal < 1000) return null;
    if (!this._canLend(bank, person, principal)) return null;
    return this.grantLoan(personId, bankId, principal, this.bankRates().base + BANKING.loanSpreadMin + r.next() * (BANKING.loanSpreadMax - BANKING.loanSpreadMin), r);
  },
  grantLoan(personId, bankId, principal, rate, r) {
    const bank = this.world.sim.orgs[bankId];
    const borrower = this.world.sim.people[personId];
    if (!bank || !borrower || !this._canLend(bank, borrower, principal)) return null;
    const term = r.int(12, 48); // periods
    const periodInterest = rate / 12;
    const payment = Math.max(25, Math.round((principal * periodInterest) / (1 - Math.pow(1 + periodInterest, -term)))); // amortized
    const loan = {
      id: 'ln' + (this.s.fin.loanSeq++), no: 'LN' + r.int(100000, 999999),
      borrower: personId, bank: bankId, principal, rate, balance: principal,
      payment, periodDays: 30, nextDue: this.s.clock.min + 30 * DAY, opened: this.s.clock.min, missed: 0, status: 'active',
    };
    this.s.fin.loans[loan.id] = loan;
    // The bank advances the principal into the borrower's checking.
    this.tx(bank.accOp, borrower.accChk, principal, `Loan advance ${loan.no}`);
    return loan;
  },
  _seedLoans(r) {
    const sim = this.world.sim;
    if (!sim.banks.length) return;
    for (const id of sim.order) {
      const p = sim.people[id];
      if (p.age < 18 || !p.employer) continue;
      const strain = (p.balance || 0) < 8000 ? 0.35 : 0.08;
      if (r.chance(strain * (0.6 + (1 - (p.trait === 'paranoid' ? 0.8 : 0.3))))) {
        this.requestLoan(id, r.int(2, 24) * 1000, r);
      }
    }
  },
  financeStep(days) {
    const sim = this.world.sim;
    const r = new RNG(`finstep:${this.s.seed}:${this.s.econ.day}`);
    for (const loan of Object.values(this.s.fin.loans)) {
      if (loan.status !== 'active' && loan.status !== 'default') continue;
      let guard = 0;
      while (this.s.clock.min >= loan.nextDue && guard++ < 4) this._serviceLoan(loan);
    }
  },
  _serviceLoan(loan) {
    const sim = this.world.sim;
    const bank = sim.orgs[loan.bank];
    const borrower = sim.people[loan.borrower];
    if (!bank || !borrower) { loan.status = 'void'; return; }
    const interest = loan.balance * loan.rate * (loan.periodDays / 365);
    const due = Math.min(loan.payment, Math.round(loan.balance + interest));
    if (this.acctBalance(borrower.accChk) >= due) {
      const previousMissed=loan.missed,transaction=this.tx(borrower.accChk, bank.accOp, due, `Loan payment ${loan.no}`);
      loan.balance = Math.max(0, Math.round(loan.balance + interest - due));
      loan.missed = 0;
      if (loan.balance <= 1) { loan.status = 'paid'; }
      if(previousMissed>=2&&transaction&&borrower.email&&this.sendEmail){
        const event=this.recordEvent('finance',1,borrower.full+' resumed scheduled payments to '+bank.name+'.',true,{org:bank.id});
        const notice=this.sendEmail('collections@'+bank.domain,borrower.email,'Payment received — '+loan.no,'Payment of $'+transaction.amount+' received. Scheduled payments have resumed; this receipt does not establish that the debt is forgiven.');
        recordPersonalRecovery(this,event,loan,borrower,notice,transaction,previousMissed);
      }
    } else {
      loan.missed++;
      loan.balance = Math.min(Math.max(loan.balance, Math.round(loan.principal * 1.5)), Math.round(loan.balance + interest + loan.payment * 0.08)); // interest + late fee
      const missedEvent=this.recordEvent('finance', loan.missed >= 2 ? 1 : 0, `${borrower.full} missed a payment to ${bank.name}.`, loan.missed >= 2, { org: bank.id });
      // The bank writes to the borrower — a real, discoverable dunning notice.
      if (loan.missed <= 3 && borrower.email && this.sendEmail) {
        const dire = loan.missed >= 3;
        const notice=this.sendEmail(`collections@${bank.domain}`, borrower.email, `${dire ? 'FINAL NOTICE' : 'Payment overdue'} — ${loan.no}`,
          `${dire ? 'Your loan is now in default.' : 'Our records show a missed payment.'} Loan ${loan.no}, outstanding balance $${Math.round(loan.balance).toLocaleString()}. Please bring the account current${dire ? ' immediately to avoid collection.' : ' to avoid late fees.'}`);
        if(loan.missed===2)recordPersonalObservation(this,missedEvent,loan,borrower,notice);
      }
      if (loan.missed >= 3 && loan.status === 'active') {
        loan.status = 'default';
        this.recordEvent('finance', 2, `${borrower.full} defaulted on a loan at ${bank.name}.`, true, { org: bank.id });
      }
    }
    loan.nextDue += loan.periodDays * DAY;
  },
  loansOf(personId) { return Object.values(this.s.fin.loans).filter(l => l.borrower === personId && l.status !== 'paid' && l.status !== 'erased' && l.status !== 'void'); },
  payLoanFrom(loanId, fromAccId, amount) {
    const loan = this.s.fin.loans[loanId];
    if (!loan || (loan.status !== 'active' && loan.status !== 'default')) return { error: 'Loan not found.' };
    amount = Math.round(amount);
    if (!(amount > 0)) return { error: 'Enter an amount.' };
    if (this.acctBalance(fromAccId) < amount) return { error: 'Insufficient funds.' };
    const bank = this.world.sim.orgs[loan.bank];
    if (!bank) return { error: 'Bank unavailable.' };
    const pay = Math.min(amount, loan.balance);
    this.tx(fromAccId, bank.accOp, pay, `Loan payment ${loan.no}`);
    loan.balance = Math.max(0, loan.balance - pay);
    if (loan.balance <= 1) { loan.status = 'paid'; }
    return { ok: true };
  },
  // Wipe a loan from existence (a hacked/deleted record) — real consequence for
  // debt contracts sourced from actual loans.
  eraseLoan(loanId) {
    const loan = this.s.fin.loans[loanId];
    if (!loan) return;
    loan.status = 'erased'; loan.balance = 0;
  },
};
