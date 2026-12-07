// Cryptocurrency: one fictional coin, HushCoin (HUSH), running alongside the
// traditional banking system as an operational resource for underground work —
// not a speculation engine. Authoritative wallet balances (held as integer
// base-units for exact precision), a persistent market, an exchange, and a
// lightweight provenance tag. Fiat movements route through the existing ledger;
// crypto never duplicates fiat. Mixed onto Game.prototype. Entirely fictional,
// local and in-memory — no real networks, APIs or protocols.

import { RNG } from './rng.js';

// All balancing parameters in one place.
export const CRYPTO = {
  sym: 'HUSH', name: 'HushCoin',
  UNIT: 100000000,          // base-units per coin (8 dp of precision)
  initPrice: 10,            // USD per HUSH
  buyFee: 0.10,             // fiat -> crypto (exchange)
  sellFee: 0.10,            // crypto -> fiat (exchange)
  transferFee: 0.025,       // wallet -> wallet
  dailyVol: 0.02,           // ordinary ±2% daily move
  uncommon: [0.05, 0.15],   // uncommon swing magnitude
  crash: [0.25, 0.60],      // rare crash magnitude (down)
  uncommonChance: 0.08,
  crashChance: 0.012,
  histCap: 180,             // bounded daily price history
  txCap: 40,                // bounded per-wallet transaction history
  slipK: 0.55, slipCap: 0.25, // large-order slippage
  reserveNul: 60000,        // exchange crypto liquidity (HUSH)
  reserveFiat: 500000,      // exchange fiat liquidity (USD)
  exHost: 'hushx.market',
};
const PROV = ['legitimate', 'unverified', 'suspicious', 'restricted'];
const WORDS = ['ember', 'quartz', 'harbor', 'cedar', 'violet', 'cobalt', 'river', 'copper', 'onyx', 'cipher', 'vault', 'shard', 'relay', 'static', 'umbra', 'nexus'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const cryptoMethods = {
  // ---- setup ----
  initCrypto() {
    if (this.s.crypto) { this._cryptoReconcile(); return; }
    const r = new RNG('nul:' + this.s.seed);
    const c = this.s.crypto = {
      price: CRYPTO.initPrice, adoption: 1, lastDay: this.s.econ.day,
      history: [{ d: this.s.econ.day, p: CRYPTO.initPrice }],
      wallets: {}, seq: 1, extPool: 0,
      exchange: { nulReserve: this._nits(CRYPTO.reserveNul) },
      addrs: {},
    };
    // The exchange's fiat liquidity lives on the real ledger (no duplication).
    c.fiatAcct = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-HUSHX', cap: 0 });
    this.acct(c.fiatAcct).bal = CRYPTO.reserveFiat;
    // A holding account for escrowed crypto, and the "rest of network" sink.
    c.escrow = this._newWallet({ type: 'system', owner: { type: 'ext' }, label: 'escrow' }, r).id;
    // Player wallets: an exchange-held balance and one software wallet.
    this.s.player.exPw = this.s.player.exPw || this._cryptoWord(r) + r.int(10, 99);
    c.player = { exWallet: null };
    c.player.exWallet = this._newWallet({ type: 'exchange', owner: { type: 'player' }, label: 'Exchange balance' }, r).id;
    const sw = this._newWallet({ type: 'software', owner: { type: 'player' }, label: 'Main wallet' }, r);
    c.player.software = sw.id;
    this._seedNpcWallets(r);
    this.mail('HushX Exchange', 'Your HushX account', `Welcome to HushX, the HushCoin (HUSH) exchange.\n\n  sign in at ${CRYPTO.exHost}\n  username: ${this.s.player.user}\n  password: ${this.s.player.exPw}\n\nBuy HUSH with your bank funds, sell back to cash, and move coins to your own wallets. Open the Wallet app to manage your wallets and recovery phrases. HUSH starts at $${CRYPTO.initPrice}.00.`);
  },
  _cryptoReconcile() {
    const c = this.s.crypto;
    if (c.fiatAcct == null || !this.s.fin.accounts[c.fiatAcct]) { c.fiatAcct = this._openAccount({ type: 'ext', owner: { type: 'ext' }, field: 'bal', no: 'EXT-HUSHX', cap: 0 }); this.acct(c.fiatAcct).bal = CRYPTO.reserveFiat; }
    if (!c.escrow || !c.wallets[c.escrow]) c.escrow = this._newWallet({ type: 'system', owner: { type: 'ext' }, label: 'escrow' }, new RNG('nul:re:' + this.s.seed)).id;
  },

  // ---- precision + formatting ----
  _nits(nul) { return Math.round(nul * CRYPTO.UNIT); },
  _nul(nits) { return nits / CRYPTO.UNIT; },
  fmtNul(nits) { const n = this._nul(nits || 0); return n.toLocaleString(undefined, { maximumFractionDigits: 6 }); },
  nulPrice() { return this.s.crypto.price; },
  fiatOf(nits) { return this._nul(nits) * this.s.crypto.price; },
  _cryptoWord(r) { return r.pick(WORDS); },

  // ---- wallets ----
  _newWallet(spec, r) {
    const c = this.s.crypto;
    const id = 'w' + (c.seq++);
    let addr; do { addr = 'HUSH1' + r.hex(10); } while (c.addrs[addr]);
    c.addrs[addr] = id;
    const seed = Array.from({ length: 6 }, () => r.pick(WORDS)).join(' ');
    const w = { id, addr, label: spec.label || 'Wallet', type: spec.type, owner: spec.owner, balance: 0, seed, created: this.s.clock.min, prov: 'legitimate', history: [] };
    c.wallets[id] = w;
    return w;
  },
  wallet(id) { return this.s.crypto.wallets[id]; },
  walletByAddr(addr) { const id = this.s.crypto.addrs[(addr || '').trim()]; return id ? this.s.crypto.wallets[id] : null; },
  playerWallets() { return Object.values(this.s.crypto.wallets).filter(w => w.owner.type === 'player'); },
  totalPlayerNits() { return this.playerWallets().reduce((s, w) => s + w.balance, 0); },
  createPlayerWallet(type, label) {
    if (!['software', 'cold'].includes(type)) return { err: 'Unknown wallet type.' };
    if (this.playerWallets().length >= 8) return { err: 'Wallet limit reached.' };
    const w = this._newWallet({ type, owner: { type: 'player' }, label: label || (type === 'cold' ? 'Cold wallet' : 'Wallet') }, new RNG('nul:w:' + this.s.seed + ':' + this.s.clock.min + ':' + this.s.crypto.seq));
    return { ok: true, wallet: w };
  },
  _worseProv(a, b) { return PROV[Math.max(PROV.indexOf(a) < 0 ? 0 : PROV.indexOf(a), PROV.indexOf(b) < 0 ? 0 : PROV.indexOf(b))]; },
  _credit(w, nits, desc, otherAddr, prov) {
    w.balance += nits;
    if (prov) w.prov = this._worseProv(w.prov, prov);
    if (w.type !== 'system') this._pushCryptoHist(w, nits, desc, otherAddr);
  },
  _debit(w, nits, desc, otherAddr) { w.balance -= nits; if (w.type !== 'system') this._pushCryptoHist(w, -nits, desc, otherAddr); },
  _pushCryptoHist(w, amt, desc, other) {
    w.history.push({ t: this.s.clock.min, amt, desc, other: other || '—', prov: w.prov });
    if (w.history.length > CRYPTO.txCap) w.history.splice(0, w.history.length - CRYPTO.txCap);
  },

  // ---- wallet-to-wallet transfer (2.5% network fee) ----
  quoteTransfer(amtNits) { const fee = Math.round(amtNits * CRYPTO.transferFee); return { fee, recv: amtNits - fee }; },
  cryptoTransfer(fromId, toAddr, amtNits) {
    const from = this.wallet(fromId);
    if (!from || from.owner.type !== 'player') return { err: 'Unknown or unauthorized source wallet.' };
    const to = this.walletByAddr(toAddr);
    if (!to) return { err: 'No wallet with that address.' };
    if (to.id === from.id) return { err: 'Choose a different destination.' };
    amtNits = Math.round(amtNits);
    if (!Number.isSafeInteger(amtNits) || !(amtNits > 0)) return { err: 'Enter a valid amount greater than zero.' };
    if (from.balance < amtNits) return { err: 'Insufficient balance.' };
    const { fee, recv } = this.quoteTransfer(amtNits);
    this._debit(from, amtNits, 'Transfer out', to.addr);
    this._credit(to, recv, 'Transfer in', from.addr, from.prov);
    this.s.crypto.extPool += fee;
    return { ok: true, fee, recv };
  },

  // ---- exchange: slippage, quotes, buy/sell ----
  _slip(orderNits, side) {
    const res = this.s.crypto.exchange.nulReserve || 1;
    const s = CRYPTO.slipK * (orderNits / res);
    return Math.min(CRYPTO.slipCap, s) * (side === 'buy' ? 1 : -1);
  },
  quoteBuy(fiat) {
    fiat = Math.max(0, Math.round(fiat));
    const fee = Math.round(fiat * CRYPTO.buyFee);
    const net = fiat - fee;
    // Estimate size for slippage from the mid price, then price the fill.
    const estNits = this._nits(net / this.s.crypto.price);
    const execPrice = this.s.crypto.price * (1 + this._slip(estNits, 'buy'));
    const nulOut = this._nits(net / execPrice);
    return { fiat, fee, net, execPrice, nulOut };
  },
  buyCrypto(fiat) {
    if(this.justiceRestricted())return {err:'Temporary civic restriction: new exchange purchases unavailable. See Case Desk.'};
    const q = this.quoteBuy(fiat);
    if (!Number.isSafeInteger(q.fiat) || q.fiat <= 0 || !Number.isSafeInteger(q.nulOut) || q.nulOut <= 0) return { err: 'Enter a valid amount.' };
    if (this.acctBalance(this.s.player.accChk) < q.fiat) return { err: 'Insufficient bank funds.' };
    if (this.s.crypto.exchange.nulReserve < q.nulOut) return { err: 'The exchange is low on HUSH — try a smaller order.' };
    this.tx(this.s.player.accChk, this.s.crypto.fiatAcct, q.fiat, 'Buy HUSH');
    this.s.crypto.exchange.nulReserve -= q.nulOut;
    this._credit(this.wallet(this.s.crypto.player.exWallet), q.nulOut, 'Bought on HushX', 'HushX', 'legitimate');
    return { ok: true, ...q };
  },
  quoteSell(amtNits) {
    amtNits = Math.round(amtNits);
    const execPrice = this.s.crypto.price * (1 + this._slip(amtNits, 'sell'));
    const gross = Math.round(this._nul(amtNits) * execPrice);
    const fee = Math.round(gross * CRYPTO.sellFee);
    return { amtNits, execPrice, gross, fee, net: gross - fee };
  },
  sellCrypto(amtNits) {
    const w = this.wallet(this.s.crypto.player.exWallet);
    amtNits = Math.round(amtNits);
    if (!(amtNits > 0)) return { err: 'Enter an amount.' };
    if (w.balance < amtNits) return { err: 'Insufficient exchange balance. Deposit HUSH to the exchange first.' };
    const q = this.quoteSell(amtNits);
    if (this.acctBalance(this.s.crypto.fiatAcct) < q.net) return { err: 'The exchange is low on cash reserves — try a smaller order.' };
    this._debit(w, amtNits, 'Sold on HushX', 'HushX');
    this.s.crypto.exchange.nulReserve += amtNits;
    this.tx(this.s.crypto.fiatAcct, this.s.player.accChk, q.net, 'Sell HUSH');
    return { ok: true, ...q };
  },

  // ---- contract escrow in crypto ----
  cryptoFundContract(job, clientPersonId) {
    const c = this.s.crypto;
    job.escrowNul = 0; job.escrowNulSrc = null;
    const amt = job.rewardNul || 0;
    if (amt <= 0) return;
    const person = clientPersonId && this.world.sim.people[clientPersonId];
    const w = person && person.cryptoWallet && this.wallet(person.cryptoWallet);
    const esc = this.wallet(c.escrow);
    if (w && w.balance >= amt) { this._debit(w, amt, 'Contract escrow', 'escrow'); job.escrowNulSrc = w.id; }
    else { c.extPool -= amt; } // sourced from the wider network
    esc.balance += amt; job.escrowNul = amt;
  },
  cryptoPayContract(job) {
    const c = this.s.crypto;
    const esc = this.wallet(c.escrow);
    const amt = Math.min(job.escrowNul || 0, esc.balance);
    esc.balance -= amt;
    const extra = (job.rewardNul || 0) - amt;
    if (extra > 0) c.extPool -= extra;
    this._credit(this.wallet(c.player.exWallet), job.rewardNul || 0, `Contract: ${job.title}`, 'escrow', 'unverified');
  },
  cryptoRefundContract(job) {
    const c = this.s.crypto; const esc = this.wallet(c.escrow);
    const amt = Math.min(job.escrowNul || 0, esc.balance);
    if (amt <= 0) { job.escrowNul = 0; return; }
    esc.balance -= amt;
    if (job.escrowNulSrc && c.wallets[job.escrowNulSrc]) this._credit(c.wallets[job.escrowNulSrc], amt, 'Escrow refund', 'escrow', null);
    else c.extPool += amt;
    job.escrowNul = 0;
  },

  // ---- NPC wallets (future compromise targets; seeded by disposition) ----
  _seedNpcWallets(r) {
    const sim = this.world.sim;
    for (const id of sim.order) {
      const p = sim.people[id];
      const per = p.persona || {};
      const techie = p.employer && sim.orgs[p.employer] && sim.orgs[p.employer].kind === 'tech';
      const inclined = (per.risk || 0) * 0.6 + (per.ambition || 0) * 0.2 + (techie ? 0.3 : 0);
      if (inclined > 0.6 && (p.balance || 0) > 9000 && r.chance(0.5)) {
        const w = this._newWallet({ type: r.chance(0.3) ? 'cold' : 'software', owner: { type: 'person', id: p.id }, label: `${p.first}'s wallet` }, r);
        this._credit(w, this._nits(r.int(3, 240) + r.next()), 'Opening balance', '—', r.chance(0.2) ? 'unverified' : 'legitimate');
        this.s.crypto.extPool -= w.balance;
        p.cryptoWallet = w.id;
      }
    }
  },

  // ---- market ----
  cryptoStep() {
    const c = this.s.crypto;
    if (c.lastDay == null) c.lastDay = this.s.econ.day;
    let steps = Math.min(3, this.s.econ.day - c.lastDay);
    while (steps-- > 0) {
      c.lastDay++;
      const r = new RNG(`nul:${this.s.seed}:${c.lastDay}`);
      const roll = r.next();
      let move, kind = null;
      if (roll < CRYPTO.crashChance) { move = -(CRYPTO.crash[0] + r.next() * (CRYPTO.crash[1] - CRYPTO.crash[0])); kind = 'crash'; }
      else if (roll < CRYPTO.crashChance + CRYPTO.uncommonChance) { const m = CRYPTO.uncommon[0] + r.next() * (CRYPTO.uncommon[1] - CRYPTO.uncommon[0]); move = (r.chance(0.5) ? -1 : 1) * m; kind = 'swing'; }
      else move = (r.next() * 2 - 1) * CRYPTO.dailyVol;
      // Adoption drifts slowly within bounds (organic demand), with mean-reversion
      // toward it so there's no guaranteed appreciation and no easy pattern.
      c.adoption = clamp(c.adoption * (1 + (r.next() * 2 - 1) * 0.012), 0.6, 1.6);
      let p = c.price * (1 + move);
      p += (CRYPTO.initPrice * c.adoption - p) * 0.03;
      c.price = Math.max(0.25, Math.round(p * 100) / 100);
      c.history.push({ d: c.lastDay, p: c.price });
      if (c.history.length > CRYPTO.histCap) c.history.splice(0, c.history.length - CRYPTO.histCap);
      const pct = Math.round(move * 100);
      if (kind === 'crash') this.recordEvent('crypto', 2, `HushCoin (HUSH) crashed ${Math.abs(pct)}% to $${c.price.toFixed(2)}.`, true);
      else if (kind === 'swing') this.recordEvent('crypto', 1, `HushCoin ${move >= 0 ? 'surged' : 'slid'} ${Math.abs(pct)}% to $${c.price.toFixed(2)}.`, true);
      // Gentle exchange reserve replenishment so liquidity doesn't drain forever.
      c.exchange.nulReserve = Math.round(c.exchange.nulReserve * 0.97 + this._nits(CRYPTO.reserveNul) * 0.03);
    }
  },
};
