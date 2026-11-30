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
    // Player banks at the first bank in town.
    this.s.player.bank = sim.banks[0] || null;
    if (this.s.player.savings == null) this.s.player.savings = 0;
    this.s.player.accChk = this._openAccount({ type: 'player', owner: { type: 'player' }, field: 'money', no: this._genNo(r), cap: HIST_CAP.player });
    this.s.player.accSav = this._openAccount({ type: 'player', owner: { type: 'player' }, field: 'savings', no: this._genNo(r), cap: HIST_CAP.savings });
    if (!this.s.player.bankPw) this.s.player.bankPw = makePassword(r, 3).pw;
    for (const id of sim.order) this._openPerson(sim.people[id], r);
    for (const org of Object.values(sim.orgs)) this._openOrgAccount(org, r);
    this._seedLoans(r);
    const bank = this.s.player.bank && sim.orgs[this.s.player.bank];
    if (bank) this.mail('Greyline Mutual', 'Your online banking', `Welcome. Your account is set up at ${bank.name} (${bank.domain}).\n\nSign in with:\n  username: ${this.s.player.user}\n  password: ${this.s.player.bankPw}\n\nYou can check your balance, move money between checking and savings, and more. Keep this to yourself.`);
  },

  // Keep accounts in step with the world (new orgs get accounts; dead ones drop).
  _finReconcile() {
    const sim = this.world.sim;
    for (const id of sim.order) if (!sim.people[id].accChk) this._openPerson(sim.people[id], new RNG('fin:' + this.s.seed + ':' + id));
    for (const org of Object.values(sim.orgs)) if (!org.accOp) this._openOrgAccount(org, new RNG('fin:' + this.s.seed + ':' + org.id));
  },

  _genNo(r) { let no; do { no = 'ACC' + r.int(100000, 999999); } while (this.s.fin.nos[no]); this.s.fin.nos[no] = 1; return no; },
  _openAccount(spec) {
    const id = 'a' + (this.s.fin.seq++);
    this.s.fin.accounts[id] = { id, no: spec.no, type: spec.type, owner: spec.owner, field: spec.field, history: [], cap: spec.cap };
    return id;
  },
  _openPerson(p, r) {
    if (p.accChk) return;
    if (p.savings == null) p.savings = Math.max(0, Math.round((p.balance || 0) * (0.1 + r.next() * 0.6)));
    if (!p.bankPw) { const bp = r.chance(p.reuse) ? { pw: p.homePw, s: p.homePwS } : makePassword(r, p.homePwS); p.bankPw = bp.pw; this.world.sim.pw[fakeHash(bp.pw)] = { pw: bp.pw, s: bp.s }; }
    p.accChk = this._openAccount({ type: 'checking', owner: { type: 'person', id: p.id }, field: 'balance', no: p.acct || this._genNo(r), cap: HIST_CAP.checking });
    this.s.fin.nos[p.acct] = 1;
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
  accountsOfPerson(pid) { const p = this.world.sim.people[pid]; return p ? [p.accChk, p.accSav].filter(id => id && this.s.fin.accounts[id]) : []; },

  // ---- the one transaction primitive ----
  tx(srcId, dstId, amount, desc) {
    amount = Math.round(amount);
    if (!(amount > 0) || !this.s.fin.accounts[srcId] || !this.s.fin.accounts[dstId]) return null;
    this.acctAdjust(srcId, -amount);
    this.acctAdjust(dstId, amount);
    const id = 't' + (this.s.fin.txSeq++);
    this._pushHist(srcId, -amount, desc, dstId);
    this._pushHist(dstId, amount, desc, srcId);
    return { id, t: this.s.clock.min, src: srcId, dst: dstId, amount, desc };
  },
  _pushHist(id, amt, desc, otherId) {
    const a = this.s.fin.accounts[id]; if (!a || a.owner.type === 'ext' || a.cap === 0) return;
    const other = this.s.fin.accounts[otherId];
    a.history.push({ t: this.s.clock.min, amt, desc, other: other ? other.no : '—' });
    if (a.history.length > a.cap) a.history.splice(0, a.history.length - a.cap);
  },

  // Player-facing helpers: earn routes money in from the outside world, spend out.
  earn(amount, desc) { return this.tx(this.s.fin.extWorld, this.s.player.accChk, amount, desc); },
  spend(amount, desc) { return this.tx(this.s.player.accChk, this.s.fin.extWorld, amount, desc); },

  // ---- transfers (used by the bank website) ----
  transfer(fromId, toNo, amount, desc, byPlayerOwnAccount) {
    amount = Math.round(amount);
    if (!(amount > 0)) return { error: 'Enter an amount greater than zero.' };
    const from = this.s.fin.accounts[fromId];
    if (!from) return { error: 'Unknown source account.' };
    const toId = this.acctByNo((toNo || '').trim());
    if (!toId) return { error: 'No account with that number.' };
    if (toId === fromId) return { error: 'Choose a different destination.' };
    if (this.acctBalance(fromId) < amount) return { error: 'Insufficient funds.' };
    this.tx(fromId, toId, amount, desc || 'Transfer');
    // Moving money out of someone else's account is theft — the bank notices.
    if (!byPlayerOwnAccount && from.owner.type === 'person') {
      const bank = this._bankOfAccount(from);
      this.addHeat(2, `A fraudulent transfer was flagged${bank ? ' at ' + bank.name : ''}.`);
      this.recordEvent('incident', 2, `${bank ? bank.name : 'A bank'} reported a fraudulent transfer from a customer account.`, true);
    }
    return { ok: true };
  },
  _bankOfAccount(a) { return this.s.player.bank ? this.world.sim.orgs[this.s.player.bank] : null; },

  // ---- loans ----
  grantLoan(personId, bankId, principal, rate, r) {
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
    const bank = this.world.sim.orgs[bankId];
    const borrower = this.world.sim.people[personId];
    if (bank && borrower) this.tx(bank.accOp, borrower.accChk, principal, `Loan advance ${loan.no}`);
    return loan;
  },
  _seedLoans(r) {
    const sim = this.world.sim;
    if (!sim.banks.length) return;
    for (const id of sim.order) {
      const p = sim.people[id];
      const strain = (p.balance || 0) < 8000 ? 0.35 : 0.08;
      if (r.chance(strain * (0.6 + (1 - (p.trait === 'paranoid' ? 0.8 : 0.3))))) {
        const bank = sim.orgs[p.bank] && sim.orgs[p.bank].kind === 'bank' ? p.bank : r.pick(sim.banks);
        this.grantLoan(id, bank, r.int(2, 30) * 1000, 0.05 + r.next() * 0.12, r);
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
    // New borrowing: a strained resident occasionally takes out a loan.
    if (sim.banks.length && r.chance(0.5)) {
      const pool = sim.order.map(id => sim.people[id]).filter(p => p.employer && (p.balance || 0) < 6000 && !Object.values(this.s.fin.loans).some(l => l.borrower === p.id && (l.status === 'active' || l.status === 'default')));
      if (pool.length) {
        const p = r.pick(pool);
        const bank = sim.orgs[p.bank] && sim.orgs[p.bank].kind === 'bank' ? p.bank : r.pick(sim.banks);
        this.grantLoan(p.id, bank, r.int(2, 18) * 1000, 0.06 + r.next() * 0.12, r);
      }
    }
  },
  _serviceLoan(loan) {
    const sim = this.world.sim;
    const bank = sim.orgs[loan.bank];
    const borrower = sim.people[loan.borrower];
    if (!bank || !borrower) { loan.status = 'void'; return; }
    const interest = loan.balance * loan.rate * (loan.periodDays / 365);
    const due = Math.min(loan.payment, loan.balance + interest);
    if (this.acctBalance(borrower.accChk) >= due) {
      this.tx(borrower.accChk, bank.accOp, due, `Loan payment ${loan.no}`);
      loan.balance = Math.max(0, Math.round(loan.balance + interest - due));
      loan.missed = 0;
      if (loan.balance <= 1) { loan.status = 'paid'; }
    } else {
      loan.missed++;
      loan.balance = Math.round(loan.balance + interest + loan.payment * 0.08); // interest + late fee
      this.recordEvent('finance', loan.missed >= 2 ? 1 : 0, `${borrower.full} missed a payment to ${bank.name}.`, loan.missed >= 2, { org: bank.id });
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
