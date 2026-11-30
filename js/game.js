// Game state: the world, the player, sessions, jobs, mail, heat and trace.
// Commands (commands.js) call into this; the terminal never touches state directly.

import { RNG, fakeHash, hashStr } from './rng.js';
import { getNode, put, file, walk, parentOf, mkdirp } from './fs.js';
import * as W from './world.js';
import * as D from './data.js';
import { Shell } from './shell.js';
import { makePassword, payFor, buildOrg, roleLabel } from './sim.js';
import { addOrgNetwork } from './netgen.js';
import * as C from './clock.js';
import { publishEdition } from './news.js';

const SAVE_KEY = 'greyline.save.v1';
const SAVE_VER = 2; // bumped: saves are not kept compatible across builds yet
const HEAT_MAX = 10;
const HEAT_DECAY_MIN = 300; // in-game minutes per heat point shed

// Economy tuning. Daily, per-resident and per-employee amounts.
const ECON = {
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

// Passwords that aren't tied to a person (the player's own box).
const EXTRA_PW = { [fakeHash('toor')]: { pw: 'toor', s: 0 } };
const r_pick = (...a) => a[Math.floor(Math.random() * a.length)];

export class Game {
  constructor(state) {
    this.s = state;
    this.shells = new Set(); // runtime: one Shell per open terminal
    this.onMessage = () => {};
    this.timeScale = 1; // in-game minutes per real second; raised in developer mode
    if (!state.player.hw) state.player.hw = { cpu: 0, ram: 0, gpu: 0, net: 0 }; // migrate old saves
    if (!state.clock) {
      state.clock = { min: C.START_MIN }; state.events = []; state.news = [];
      state.econ = { day: Math.floor(C.START_MIN / C.DAY), paperIdx: C.paperIndex(C.START_MIN), avgBalance: 0 };
    }
    if (!state.admin) state.admin = []; // pending administrator responses
  }

  static newGame(user = 'ghost', seed = String(Date.now() % 1e9)) {
    const world = W.generateWorld(seed);
    const home = W.setupPlayer(world, user);
    const state = {
      v: SAVE_VER, seed, world,
      player: { user, ip: home.ip, money: 250, heat: 0, items: [], db: {}, hw: { cpu: 0, ram: 0, gpu: 0, net: 0 } },
      mail: [], jobs: { open: [], active: [], done: 0 }, nextId: 1,
      reviews: [], lastHeatDecay: C.START_MIN, busted: false,
      clock: { min: C.START_MIN },
      events: [], news: [], admin: [],
      econ: { day: Math.floor(C.START_MIN / C.DAY), paperIdx: C.paperIndex(C.START_MIN), avgBalance: 0 },
    };
    const g = new Game(state);
    g.mail('nyx', 'you made it', `Good. You're online.\n\nI'll keep it short. People pay for access, and I find the people. Type "jobs" to see what's open. Pick something easy first: a home network, or anything with security 1-2.\n\nAlways look before you touch: nmap, then scan. And clean the logs before you leave a box. Admins read them.\n\nIf you get lost, type "tutorial".\n\n- nyx`);
    for (let i = 0; i < 4; i++) g.genJob();
    return g;
  }

  static load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const st = JSON.parse(raw);
      if (st.v !== SAVE_VER) return null;
      return new Game(st);
    } catch { return null; }
  }

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.s)); return true; } catch { return false; }
  }
  static wipe() { try { localStorage.removeItem(SAVE_KEY); } catch {} }

  // ---- accessors ----
  get world() { return this.s.world; }
  get p() { return this.s.player; }
  get homeNet() { return this.s.world.nets[this.s.player.ip]; }
  hasItem(id) { return this.p.items.includes(id); }

  // ---- hardware ----
  spec(part) { return D.HARDWARE[part].tiers[this.p.hw[part]]; }
  cpuMult() { return this.spec('cpu').mult; }
  gpuMult() { return this.spec('gpu').mult; }
  netMult() { return this.spec('net').mult; }
  maxTerminals() { return this.spec('ram').terms; }
  upgrade(part) {
    const ladder = D.HARDWARE[part];
    const next = ladder.tiers[this.p.hw[part] + 1];
    if (!next) return { err: `${ladder.label} is already maxed out.` };
    if (this.p.money < next.price) return { err: `Not enough money. ${next.name} costs $${next.price}.` };
    this.p.money -= next.price;
    this.p.hw[part]++;
    return { ok: `Installed ${next.name}. Balance $${this.p.money}.`, next };
  }

  // ---- shells (terminals) ----
  makeShell(id) { const s = new Shell(this, id); this.shells.add(s); return s; }
  dropShell(s) { this.shells.delete(s); }

  isActive(net, m) {
    if (net.player) return true;
    return hashStr(net.ip + m.lan + Math.floor(Date.now() / 90000)) % 2 === 0;
  }

  // Which machine answers on a port of a network, given where we stand.
  machineForPort(net, port, lanTarget) {
    if (lanTarget) return lanTarget.services.find(s => s.port === port) ? lanTarget : null;
    const lan = net.fwd[port];
    return lan ? net.machines.find(m => m.lan === lan) : null;
  }

  // ---- logs, sessions, trace ----
  stamp() {
    const f = C.fmt(this.s.clock.min);
    return `${f.date} ${f.time}`;
  }

  log(m, text) {
    const n = getNode(m.fs, '/var/system.log');
    const line = `[${this.stamp()}] ${text}`;
    if (n) n.c = (n.c ? n.c + '\n' : '') + line;
    else put(m.fs, '/var/system.log', file(line, 'root', true));
  }

  addHeat(n, why) {
    this.p.heat = Math.min(HEAT_MAX, this.p.heat + n);
    this.onMessage(`!! ${why} Heat +${n} (${this.p.heat}/${HEAT_MAX})`, 'err');
    if (this.p.heat >= HEAT_MAX && !this.s.busted) {
      this.s.busted = true;
      for (const sh of this.shells) sh.disconnectAll();
      this.onMessage('\n*** KNOCK KNOCK ***\nYour door comes off its hinges. Too many logs, too many traces.\nGAME OVER. Type "newgame" to start again.', 'err');
    }
  }

  // Timing rules (see README > Timing):
  //  - dt is REAL seconds elapsed. tick() is called once per animation interval.
  //  - The world clock advances by dt * timeScale in-game minutes (timeScale is 1
  //    in normal play — 1 min/sec — and higher in developer mode). Everything the
  //    world does on its own keys off the clock: economy/society/business/news
  //    (daily), administrator responses, and log-review detection + heat decay.
  //  - The trace meter runs on REAL time (raw dt), so an active connection is
  //    always a live, real-time threat regardless of timeScale.
  tick(dt) {
    this.advanceClock(dt); // world time (scaled); runs the daily/scheduled sim
    if (this.s.busted) return;
    for (const sh of this.shells) sh.tick(dt); // trace: real-time, unscaled
    const now = this.s.clock.min;
    for (const r of this.s.reviews.slice()) {
      if (now < r.at) continue;
      this.s.reviews.splice(this.s.reviews.indexOf(r), 1);
      const net = this.world.nets[r.ip];
      const m = net && net.machines.find(x => x.lan === r.lan);
      if (!net || !m) continue;
      const logN = getNode(m.fs, '/var/system.log');
      // Not every admin reads every log. Better-run networks always do.
      const careful = Math.random() < 0.35 + 0.13 * net.sec;
      if (logN && logN.c.includes(this.p.ip) && careful) {
        this.addHeat(1, `The admin of ${net.name} found your IP in ${m.host}'s logs.`);
        // A detected break-in is public knowledge: it can make the papers.
        this.recordEvent('incident', 2, `Break-in reported at ${net.name} after intruder traced to ${m.host}.`, true);
        this.scheduleAdmin(net, m);
      }
    }
    if (now - this.s.lastHeatDecay > HEAT_DECAY_MIN) {
      this.s.lastHeatDecay = now;
      if (this.p.heat > 0) this.p.heat--;
    }
    this.checkJobs();
  }

  // ---- in-game time, economy and news ----
  get clock() { return this.s.clock; }
  timeText() { return C.fmt(this.s.clock.min); }

  advanceClock(dt) {
    const c = this.s.clock;
    c.min += dt * this.timeScale; // in-game minutes
    const dayNow = Math.floor(c.min / C.DAY);
    if (dayNow > this.s.econ.day) {
      this.economicStep(Math.min(3, dayNow - this.s.econ.day)); // cap catch-up after a pause
      this.s.econ.day = dayNow;
    }
    const pIdx = C.paperIndex(c.min);
    if (pIdx > this.s.econ.paperIdx) {
      this.publishPaper(pIdx);
      this.s.econ.paperIdx = pIdx;
    }
    this.processAdmin();
  }

  // ---- reactive administrators ----
  // A detected break-in prompts the admin to respond, after a delay that shrinks
  // with the network's security level (a bank reacts fast; a home barely at all).
  scheduleAdmin(net, m) {
    if (net.player) return;
    if (this.s.admin.some(a => a.ip === net.ip && a.lan === m.lan)) return; // one response pending at a time
    const delay = Math.max(45, 240 - net.sec * 35) + Math.floor(Math.random() * 60); // in-game minutes
    this.s.admin.push({ ip: net.ip, lan: m.lan, at: this.s.clock.min + delay });
  }

  processAdmin() {
    for (const a of this.s.admin.slice()) {
      if (this.s.clock.min < a.at) continue;
      this.s.admin.splice(this.s.admin.indexOf(a), 1);
      const net = this.world.nets[a.ip];
      const m = net && net.machines.find(x => x.lan === a.lan);
      if (net && m) this.adminRespond(net, m);
    }
  }

  adminRespond(net, m) {
    const r = new RNG(`admin:${this.s.seed}:${net.ip}:${m.lan}:${Math.floor(this.s.clock.min)}`);
    const sec = net.sec;
    const did = [];
    if (this.rotatePasswords(net, m, r, sec >= 3)) did.push('rotated credentials');
    if (sec >= 2 && this.patchService(net, m, r)) did.push('patched software');
    if (sec >= 3 && this.closeForward(net, m)) did.push('closed an exposed port');
    if (sec >= 4) { // a serious shop hardens the whole LAN
      for (const mm of net.machines) if (!mm.isRouter && mm !== m) this.rotatePasswords(net, mm, r, false);
      did.push('locked down the network');
    }
    if (sec >= 3) net.alertUntil = this.s.clock.min + C.DAY; // faster traces while on alert
    if (!did.length) return;
    this.recordEvent('admin', sec >= 3 ? 1 : 0, `${net.name} tightened security after the break-in (${did.join(', ')}).`, sec >= 3);
    this.revalidateJobs(); // a lockdown may have voided a contract — drop & refill
  }

  // New passwords on a machine. Anything you cracked here stops working; the new
  // ones are registered so they are crackable again, and matching contracts update.
  rotatePasswords(net, m, r, includeRoot) {
    let changed = false;
    for (const u of m.users) {
      if (u === 'root' && !includeRoot) continue;
      const np = makePassword(r, Math.min(8, net.sec + r.int(0, 2)));
      m.pw[u] = np.pw;
      this.world.sim.pw[fakeHash(np.pw)] = { pw: np.pw, s: np.s };
      for (const job of this.s.jobs.open.concat(this.s.jobs.active)) {
        if (job.type === 'creds' && job.ip === net.ip && job.lan === m.lan && job.user === u) job.answer = np.pw;
      }
      changed = true;
    }
    const pwNode = getNode(m.fs, '/etc/passwd');
    if (pwNode) pwNode.c = m.users.map(u => `${u}:${fakeHash(m.pw[u])}`).join('\n');
    return changed;
  }

  // Upgrade a vulnerable service to a newer version — the hole you used is gone.
  patchService(net, m, r) {
    const vuln = m.services.filter(s => W.getVulns(this.s.seed, s.lib, s.ver).length > 0);
    if (!vuln.length) return false;
    const s = r.pick(vuln);
    const idx = D.LIB_VERSIONS.indexOf(s.ver);
    s.ver = D.LIB_VERSIONS[Math.min(D.LIB_VERSIONS.length - 1, idx + r.int(2, 4))];
    const libN = getNode(m.fs, '/lib/' + s.lib);
    if (libN) libN.c = `library ${s.lib}\nversion ${s.ver}`;
    return true;
  }

  // Pull a port forward that exposed this machine, forcing a router pivot next time.
  closeForward(net, m) {
    const port = Object.keys(net.fwd).find(p => net.fwd[p] === m.lan);
    if (port === undefined) return false;
    delete net.fwd[port];
    return true;
  }

  recordEvent(kind, sev, text, pub = false, tags = null) {
    this.s.events.push({ m: this.s.clock.min, kind, sev, text, pub, tags });
    if (this.s.events.length > 400) this.s.events.splice(0, this.s.events.length - 400);
  }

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
  }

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
          if (active) this.mail(j.client, `re: ${j.title}`, `Forget it — the target's gone under. Deal's off.`);
        }
      }
    };
    drop(this.s.jobs.open, false); drop(this.s.jobs.active, true);
    if (net) this.removeNet(net);
    delete sim.orgs[org.id];
    const bi = sim.banks.indexOf(org.id); if (bi >= 0) sim.banks.splice(bi, 1);
    this.recordEvent('business', 2, `${org.name} has gone out of business.`, true, { org: org.id });
    while (this.s.jobs.open.length < 4) if (!this.genJob()) break; // refill the board (issue 3)
  }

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
  }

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
    addOrgNetwork(this.world, sim, org, this.s.seed);
    this.recordEvent('business', 1, `A new business, ${org.name}, opened on ${org.domain}.`, true, { org: org.id });
  }

  // The town's labour market and social graph drift each day: people are hired,
  // laid off, poached and given raises, and acquaintances form and fade. This
  // keeps emergent contracts fresh (new rivalries, new ties) without rebuilding
  // the network — a workstation stays put; only the model's who-works-where moves.
  socialStep(r) {
    const sim = this.world.sim;
    const orgs = Object.values(sim.orgs);
    const working = sim.order.map(id => sim.people[id]).filter(p => p.age >= 18 && p.age <= 67);
    const unemployed = working.filter(p => !p.employer);
    const employed = working.filter(p => p.employer);

    const reassignAdmin = (org) => {
      if (org.adminId && org.employees.includes(org.adminId)) return;
      org.adminId = org.employees[0] || null;
      const net = Object.values(this.world.nets).find(nn => nn.orgId === org.id);
      if (net) {
        const a = org.adminId ? sim.people[org.adminId] : null;
        net.admin = { name: a ? a.full : 'IT', email: a ? a.email : `it@${org.domain}` };
      }
    };
    const hire = (person, org) => {
      const role = r.pick(Object.keys(org.roles || { staff: 1 }));
      person.employer = org.id; person.role = role;
      person.salary = Math.round((payFor(role) * r.int(85, 120) / 100) / 500) * 500;
      if (!person.workPw) { person.workPw = person.homePw; person.workPwS = person.homePwS; }
      if (!org.employees.includes(person.id)) org.employees.push(person.id);
      this.reconcileOrg(org); // give them a desk if one's free
    };
    const leave = (person) => {
      const org = sim.orgs[person.employer];
      person.employer = null; person.role = null; person.salary = 0;
      if (org) { org.employees = org.employees.filter(e => e !== person.id); reassignAdmin(org); this.reconcileOrg(org); }
    };

    // Hiring: thriving/under-staffed firms pick up people looking for work.
    for (let i = 0; i < r.int(0, 2) && unemployed.length; i++) {
      const org = r.pick(orgs);
      if (org.employees.length >= org.sizeTarget * 1.5) continue;
      if ((org.cash || 0) < 0 && !r.chance(0.2)) continue; // broke firms rarely hire
      const person = unemployed.splice(r.int(0, unemployed.length - 1), 1)[0];
      hire(person, org);
      if (r.chance(0.25)) this.recordEvent('labor', 0, `${org.name} hired ${person.full} as ${person.role}.`, r.chance(0.3), { org: org.id });
    }
    // Poaching: someone moves to a different firm.
    if (employed.length && r.chance(0.5)) {
      const person = r.pick(employed);
      const dest = r.pick(orgs);
      if (dest.id !== person.employer && dest.employees.length < dest.sizeTarget * 1.5) {
        const fromName = sim.orgs[person.employer] ? sim.orgs[person.employer].name : 'their job';
        leave(person); hire(person, dest);
        if (r.chance(0.3)) this.recordEvent('labor', 0, `${person.full} left ${fromName} for ${dest.name}.`, false, { org: dest.id });
      }
    }
    // Layoffs: a firm in the red lets someone go.
    for (const org of orgs) {
      if ((org.cash || 0) >= 0 || org.employees.length <= 1 || !r.chance(0.3)) continue;
      const person = sim.people[r.pick(org.employees)];
      leave(person);
      this.recordEvent('labor', 1, `${org.name} laid off ${person.full}.`, true, { org: org.id });
    }
    // Raises: slow wage drift for the employed.
    for (let i = 0; i < 3 && employed.length; i++) {
      const p = r.pick(employed);
      if (r.chance(0.5)) p.salary = Math.round((p.salary * (1 + r.next() * 0.06)) / 500) * 500;
    }
    // Relationships: new acquaintances form; a few fade.
    for (let i = 0; i < r.int(1, 3); i++) {
      const a = r.pick(working), b = r.pick(working);
      if (a.id === b.id) continue;
      if (!a.contacts.includes(b.id) && a.contacts.length < 10) a.contacts.push(b.id);
      if (!b.contacts.includes(a.id) && b.contacts.length < 10) b.contacts.push(a.id);
    }
    if (r.chance(0.4)) {
      const p = r.pick(working);
      if (p.contacts.length > 2) p.contacts.splice(r.int(0, p.contacts.length - 1), 1);
    }
  }

  // ---- keeping the network in step with the society (issue 1) ----
  // A workstation belongs to the org it sits on. Its occupant (personId) must be
  // a current employee, and that employee's workIp must point back at it. When
  // employment changes we vacate desks whose occupant left and hand empty desks
  // to employees who have none — moving the account and files with them — so the
  // model, the machines, the logins and the files never contradict each other.
  netOfOrg(orgId) { return Object.values(this.world.nets).find(n => n.orgId === orgId) || null; }

  vacateWorkstation(net, m) {
    const sim = this.world.sim;
    const p = m.personId != null ? sim.people[m.personId] : null;
    if (p) {
      m.users = m.users.filter(u => u !== p.login);
      delete m.pw[p.login];
      const home = getNode(m.fs, '/home');
      if (home && home.c[p.login]) delete home.c[p.login];
      if (p.workIp === net.ip) p.workIp = null;
    }
    m.personId = null;
    const pw = getNode(m.fs, '/etc/passwd');
    if (pw) pw.c = m.users.map(u => `${u}:${fakeHash(m.pw[u])}`).join('\n');
  }

  assignWorkstation(net, m, person) {
    const sim = this.world.sim;
    if (!person.workPw) { person.workPw = person.homePw; person.workPwS = person.homePwS; }
    const login = person.login;
    if (!m.users.includes(login)) m.users.push(login);
    m.pw[login] = person.workPw;
    sim.pw[fakeHash(person.workPw)] = { pw: person.workPw, s: person.workPwS ?? 2 };
    const base = `/home/${login}`;
    if (!getNode(m.fs, base)) mkdirp(m.fs, base + '/Desktop', login, false);
    const org = net.orgId ? sim.orgs[net.orgId] : null;
    put(m.fs, `${base}/Desktop/notes.txt`, file(`${person.full}\n${org ? org.name : ''} - ${roleLabel(person.role || 'staff')}`, login, false));
    m.personId = person.id;
    person.workIp = net.ip;
    const pw = getNode(m.fs, '/etc/passwd');
    if (pw) pw.c = m.users.map(u => `${u}:${fakeHash(m.pw[u])}`).join('\n');
  }

  reconcileOrg(org) {
    const net = this.netOfOrg(org.id);
    if (!net) return;
    const sim = this.world.sim;
    const current = new Set(org.employees);
    const hasJob = (m) => this.s.jobs.open.concat(this.s.jobs.active).some(j => j.ip === net.ip && j.lan === m.lan);
    // Vacate desks whose occupant no longer works here — but never one a live
    // contract depends on (that would void the contract behind the player's back).
    for (const m of net.machines) {
      if (m.isRouter || m.personId == null) continue;
      if (!current.has(m.personId) && !hasJob(m)) this.vacateWorkstation(net, m);
    }
    // Hand empty desks to employees who have none.
    const occupied = new Set(net.machines.filter(m => !m.isRouter && m.personId != null).map(m => m.personId));
    const needy = org.employees.filter(id => !occupied.has(id) && !sim.people[id].workIp);
    let ni = 0;
    for (const m of net.machines) {
      if (m.isRouter || m.personId != null || ni >= needy.length) continue;
      this.assignWorkstation(net, m, sim.people[needy[ni++]]);
    }
  }

  // The newspaper lives in news.js; the game just triggers it at each 5am.
  publishPaper(idx) { return publishEdition(this, idx); }
  unreadNews() { return this.s.news.filter(e => !e.read).length; }

  // ---- exploits ----
  vulns(lib, ver) { return W.getVulns(this.s.seed, lib, ver); }

  remember(lib, ver, list) {
    const key = `${lib}@${ver}`;
    const known = this.p.db[key] || [];
    for (const v of list) {
      if (!known.some(k => k.addr === v.addr)) known.push({ addr: v.addr, key: v.key });
    }
    this.p.db[key] = known;
  }

  learnResult(lib, ver, addr, text) {
    const k = (this.p.db[`${lib}@${ver}`] || []).find(x => x.addr === addr);
    if (k) k.result = text;
  }

  // Crack time grows with the password's real strength (0 weak .. 8 strong),
  // and shrinks with the GPU you've installed.
  crackSeconds(hash) {
    const reg = this.world.sim.pw[hash] || EXTRA_PW[hash];
    if (!reg) return null;
    let t = (1.5 + reg.s * 1.15) / this.gpuMult();
    if (this.hasItem('decipher2')) t /= 4; // legacy tool from older saves
    if (this.hasItem('crackrig')) t /= 3;
    return { pw: reg.pw, t: Math.max(0.4, t) };
  }

  // ---- mail ----
  mail(from, subject, body) {
    this.s.mail.unshift({ id: this.s.nextId++, from, subject, body, read: false, t: this.stamp() });
    if (this.s.mail.length > 40) this.s.mail.length = 40;
  }
  unread() { return this.s.mail.filter(m => !m.read).length; }

  // ---- jobs & feasibility ----
  // What access the player could actually attain on a machine, by level:
  //  root       — full control (needed to read /etc/passwd, touch root-owned files)
  //  ownerShell — a shell as the box's own user (read+write their files)
  //  ownerFile  — read-only file access as that user (read their files)
  caps(net, m) {
    const seed = this.s.seed;
    const ok = (mm) => (v) => v.reqs.every(q => q.k === 'active' || W.reqMet(q, net, mm));
    const svcVulns = (mm, services) => services.flatMap(s => W.getVulns(seed, s.lib, s.ver).filter(ok(mm)));
    const fwd = (mm) => mm.services.filter(s => net.fwd[s.port] === mm.lan);
    const router = net.machines[0];
    const pivot = W.getVulns(seed, D.ROUTER_LIB, router.routerVer).filter(ok(router)).some(v => v.result === 'shell')
      || net.machines.some(mm => !mm.isRouter && svcVulns(mm, fwd(mm)).some(v => v.result === 'shell'));
    const reach = [...svcVulns(m, fwd(m)), ...(pivot ? svcVulns(m, m.services) : [])];
    const kernelRoot = W.getVulns(seed, D.KERNEL_LIB, m.kernelVer).filter(ok(m)).some(v => v.level === 'root');
    const anyShell = reach.some(v => v.result === 'shell');
    const root = reach.some(v => v.level === 'root') || (anyShell && kernelRoot);
    const user = m.users.find(u => u !== 'root');
    const ownerShell = root || reach.some(v => v.result === 'shell' && W.landUser(m, v.level) === user);
    const ownerFile = ownerShell || reach.some(v => v.result === 'file' && W.landUser(m, v.level) === user);
    return { root, ownerShell, ownerFile };
  }

  // Which contract types a machine can actually support, given its security
  // (sec 3+ keeps the target file root-owned, so those need root).
  feasibleTypes(net, m) {
    const c = this.caps(net, m);
    const t = [];
    if (c.root) t.push('creds');
    if (net.sec >= 3) { if (c.root) t.push('delete', 'steal'); }
    else {
      if (c.root || c.ownerShell) t.push('delete');
      if (c.root || c.ownerFile) t.push('steal');
    }
    return t;
  }

  feasible(net, m) { return this.feasibleTypes(net, m).length > 0; }

  // Can an existing contract still be completed? (used after the world changes)
  jobDoable(job) {
    const net = this.world.nets[job.ip];
    if (!net) return false;
    const m = net.machines.find(x => x.lan === job.lan);
    if (!m) return false;
    const c = this.caps(net, m);
    if (job.type === 'creds') return c.root && m.users.includes(job.user);
    const rootOwned = job.path && job.path.startsWith('/root');
    if (job.type === 'delete') return rootOwned ? c.root : (c.root || c.ownerShell);
    if (job.type === 'steal') return rootOwned ? c.root : (c.root || c.ownerFile);
    return false;
  }

  // Drop any contracts the world has made impossible, then refill the board.
  revalidateJobs() {
    const kill = (arr, active) => {
      for (const j of arr.slice()) {
        if (!this.jobDoable(j)) {
          arr.splice(arr.indexOf(j), 1);
          if (active) this.mail(j.client, `re: ${j.title}`, `No good — your way in got shut. Call it off.`);
        }
      }
    };
    kill(this.s.jobs.open, false);
    kill(this.s.jobs.active, true);
    while (this.s.jobs.open.length < 4) if (!this.genJob()) break;
  }

  // Contracts emerge from the simulation. A lead is a real motive that already
  // exists in the world — a business rivalry, a bank debt, a grudge between two
  // people who know each other — and the target's machine holds the real data.
  genJob() {
    const r = new RNG(`${this.s.seed}:job:${this.s.nextId}`);
    const sim = this.world.sim;
    const level = Math.min(5, 1 + Math.floor(this.s.jobs.done / 3));
    const taken = this.s.jobs.open.concat(this.s.jobs.active);

    // Breachable targets: a real person's machine we could actually get into.
    let cands = [];
    for (const net of Object.values(this.world.nets)) {
      if (net.player || net.sec > level + 1) continue;
      for (const m of net.machines) {
        if (m.isRouter || !m.personId) continue;
        if (taken.some(j => j.ip === net.ip && j.lan === m.lan)) continue;
        cands.push({ net, m, org: net.orgId ? sim.orgs[net.orgId] : null });
      }
    }
    cands = r.shuffle(cands).slice(0, 90).filter(c => this.feasible(c.net, c.m));
    if (!cands.length) return null;

    const lead = this.pickLead(r, cands, sim);
    if (!lead) return null;

    const { net, m, target, client, rel, source, motive } = lead;
    const where = net.domain || net.ip;
    const at = `"${m.host}" (${m.lan}) on ${where}`;
    // Only offer a contract type the player can actually pull off on this box.
    const types = this.feasibleTypes(net, m);
    if (!types.length) return null;
    const type = (lead.forceType && types.includes(lead.forceType)) ? lead.forceType : r.pick(types);
    const bonus = (source === 'espionage' || source === 'debt') ? 280 : 0;
    const reward = Math.round((220 + net.sec * 300 + r.int(0, 200) + (type === 'creds' ? 120 : 0) + bonus) / 50) * 50;
    const job = {
      id: this.s.nextId++, type, ip: net.ip, lan: m.lan, host: m.host, where,
      client: client.full, clientEmail: client.email, clientId: client.id,
      targetId: target.id, targetName: target.full, rel, source, reward, sec: net.sec, netType: net.type,
      targetOrg: net.orgId || null, clientOrg: client.employer || null,
    };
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
      put(m.fs, path, file(`${r.pick(['CONFIDENTIAL', 'do not share', 'private'])}\nre: ${target.full}\nref ${token}\n${'x'.repeat(r.int(8, 24))}`, owner, false));
      job.path = path; job.token = token;
      if (type === 'delete') {
        job.title = source === 'debt' ? `Erase a record at ${net.name}` : `Delete a file on ${m.host}`;
        job.desc = `${motive} There's a file that needs to disappear: ${path} on ${at}. Delete it; I'll know when it's gone.`;
      } else {
        job.title = source === 'espionage' ? `Steal data from ${net.name}` : `Retrieve a file from ${m.host}`;
        job.desc = `${motive} Get me ${path} from ${at}. "get" it from a shell on the target; I'll pay when it lands in your home folder.`;
      }
    }
    this.s.jobs.open.push(job);
    return job;
  }

  // Try each kind of motive in a shuffled order; the first the world supports wins.
  pickLead(r, cands, sim) {
    for (const kind of r.shuffle(['espionage', 'debt', 'personal', 'personal'])) {
      const L = this['lead_' + kind](r, cands, sim);
      if (L) return L;
    }
    for (const c of cands) { const L = this.personalFrom(r, c, sim); if (L) return L; }
    return null;
  }

  personalFrom(r, cand, sim) {
    const target = sim.people[cand.m.personId];
    const client = target.contacts.length ? sim.people[r.pick(target.contacts)] : sim.people[r.pick(sim.order)];
    if (!client || client.id === target.id) return null;
    const rel = W.relationLabel(sim, client.id, target.id);
    return { net: cand.net, m: cand.m, target, client, rel, source: 'personal', motive: this.motive(rel, target) };
  }
  lead_personal(r, cands, sim) { return this.personalFrom(r, r.pick(cands), sim); }

  // Corporate espionage: a firm wants an edge on a competitor in the same trade.
  lead_espionage(r, cands, sim) {
    const orgCands = cands.filter(c => c.org && c.org.employees.length);
    if (!orgCands.length) return null;
    const byKind = {};
    for (const o of Object.values(sim.orgs)) (byKind[o.kind] ??= []).push(o);
    for (const c of r.shuffle(orgCands)) {
      const B = c.org;
      const rivals = (byKind[B.kind] || []).filter(o => o.id !== B.id && o.adminId);
      if (!rivals.length) continue;
      const client = sim.people[r.pick(rivals).adminId];
      const target = sim.people[c.m.personId];
      if (!client || client.id === target.id) continue;
      const rivalOrg = sim.orgs[client.employer];
      const motive = `${rivalOrg ? rivalOrg.name : 'We'} and ${B.name} chase the same contracts, and ${B.name} keeps winning.`;
      return { net: c.net, m: c.m, target, client, rel: 'rival firm', source: 'espionage', motive, forceType: r.chance(0.6) ? 'steal' : 'creds' };
    }
    return null;
  }

  // Debt: someone the bank has leverage over wants a record gone.
  lead_debt(r, cands, sim) {
    const bankCands = cands.filter(c => c.org && c.org.kind === 'bank');
    if (!bankCands.length) return null;
    for (const c of r.shuffle(bankCands)) {
      const bank = c.org;
      const debtors = sim.order.map(id => sim.people[id]).filter(p => p.bank === bank.id && p.employer !== bank.id);
      if (!debtors.length) continue;
      debtors.sort((a, b) => (a.balance || 0) - (b.balance || 0));
      const client = debtors[r.int(0, Math.min(5, debtors.length - 1))];
      const target = sim.people[c.m.personId];
      if (!client || client.id === target.id) continue;
      return { net: c.net, m: c.m, target, client, rel: 'in debt', source: 'debt', motive: `${bank.name} is about to call in my loan.`, forceType: 'delete' };
    }
    return null;
  }

  motive(rel, target) {
    const t = target.first[0].toUpperCase() + target.first.slice(1);
    if (rel === 'partner') return r_pick(`I think ${t} is seeing someone else.`, `${t} and I share everything. Supposedly.`);
    if (rel === 'family') return r_pick(`It's family business. ${t}.`, `${t} owes me, and won't admit it.`);
    if (rel === 'coworker') return r_pick(`${t} is up for the same promotion I am.`, `${t} took credit for my work.`);
    return r_pick(`${t} has something of mine.`, `Let's just say ${t} and I have history.`);
  }

  jobById(id) { return this.s.jobs.active.find(j => j.id === id) || this.s.jobs.open.find(j => j.id === id); }

  completeJob(job) {
    this.s.jobs.active = this.s.jobs.active.filter(j => j !== job);
    this.s.jobs.done++;
    this.p.money += job.reward;
    this.mail(job.client, `re: ${job.title}`, `Done. Paid you $${job.reward}. Pleasure doing business.`);
    this.onMessage(`\n$$ Contract #${job.id} complete. +$${job.reward} (balance $${this.p.money})`, 'ok');
    this.recordEvent('contract', 0, `Completed "${job.title}" for ${job.client}.`); // private to you
    // Economic fallout: espionage/sabotage hurts the target firm (and helps the
    // client's). Enough hits can push a company into the red and under.
    const sim = this.world.sim;
    const tOrg = job.targetOrg && sim.orgs[job.targetOrg];
    if (tOrg && (job.source === 'espionage' || job.type !== 'creds')) {
      tOrg.cash = (tOrg.cash || 0) - (5000 + Math.floor(Math.random() * 7000));
      const cOrg = job.clientOrg && sim.orgs[job.clientOrg];
      if (cOrg && job.source === 'espionage') cOrg.cash = (cOrg.cash || 0) + 3000;
      if (job.source === 'espionage') this.recordEvent('business', 1, `${tOrg.name} lost ground after a data breach.`, true, { org: tOrg.id });
    }
    while (this.s.jobs.open.length < 4) if (!this.genJob()) break;
  }

  checkJobs() {
    for (const job of this.s.jobs.active.slice()) {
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
}


export { parentOf };
