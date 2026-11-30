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
    this._seedLoans(r);
    const bank = this.s.player.bank && sim.orgs[this.s.player.bank];
    if (bank) this.mail('Greyline Mutual', 'Your online banking', `Welcome. Your account is set up at ${bank.name} (${bank.domain}).\n\nSign in with:\n  username: ${this.s.player.user}\n  password: ${this.s.player.bankPw}\n\nYou can check your balance, move money between checking and savings, and more. Keep this to yourself.`);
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
    const cash = bank.cash || 0;
    if (this._bankExposure(bank.id) + principal > Math.max(150000, cash * 6)) return false;
    return true;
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
    return this.grantLoan(personId, bankId, principal, 0.05 + r.next() * 0.13, r);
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
      // The bank writes to the borrower — a real, discoverable dunning notice.
      if (loan.missed <= 3 && borrower.email && this.sendEmail) {
        const dire = loan.missed >= 3;
        this.sendEmail(`collections@${bank.domain}`, borrower.email, `${dire ? 'FINAL NOTICE' : 'Payment overdue'} — ${loan.no}`,
          `${dire ? 'Your loan is now in default.' : 'Our records show a missed payment.'} Loan ${loan.no}, outstanding balance $${Math.round(loan.balance).toLocaleString()}. Please bring the account current${dire ? ' immediately to avoid collection.' : ' to avoid late fees.'}`);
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
