// Game state: the world, the player, sessions, jobs, mail, heat and trace.
// Commands (commands.js) call into this; the terminal never touches state directly.

import { RNG, fakeHash, hashStr } from './rng.js';
import { getNode, put, file, walk, parentOf } from './fs.js';
import * as W from './world.js';
import * as D from './data.js';

const SAVE_KEY = 'greyline.save.v1';
const TRACE_RATE = [0, 0, 0, 0.9, 1.6, 2.6]; // % per second by security level
const HEAT_MAX = 10;

// Passwords that aren't tied to a person (the player's own box).
const EXTRA_PW = { [fakeHash('toor')]: { pw: 'toor', s: 0 } };
const r_pick = (...a) => a[Math.floor(Math.random() * a.length)];

export class Game {
  constructor(state) {
    this.s = state;
    this.sessions = [];
    this.trace = 0;
    this.onMessage = () => {};
    const home = this.homeNet;
    this.sessions.push({ net: home, m: home.machines[1], user: this.s.player.user, kind: 'shell', cwd: `/home/${this.s.player.user}`, local: true });
  }

  static newGame(user = 'ghost', seed = String(Date.now() % 1e9)) {
    const world = W.generateWorld(seed);
    const home = W.setupPlayer(world, user);
    const state = {
      v: 1, seed, world,
      player: { user, ip: home.ip, money: 250, heat: 0, items: [], db: {} },
      mail: [], jobs: { open: [], active: [], done: 0 }, nextId: 1,
      reviews: [], lastHeatDecay: Date.now(), busted: false,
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
      if (st.v !== 1) return null;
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
  get sess() { return this.sessions[this.sessions.length - 1]; }
  get remote() { return this.sessions.length > 1; }
  hasItem(id) { return this.p.items.includes(id); }

  prompt() {
    const s = this.sess;
    const h = `/home/${s.user}`;
    const cwd = s.cwd === h ? '~' : s.cwd.startsWith(h + '/') ? '~' + s.cwd.slice(h.length) : s.cwd;
    return { user: s.user, host: s.m.host, cwd, sym: s.user === 'root' ? '#' : '$', kind: s.kind, remote: !s.local };
  }

  isActive(net, m) {
    if (net.player) return true;
    return hashStr(net.ip + m.lan + Math.floor(Date.now() / 90000)) % 2 === 0;
  }

  // Resolve an address from where the current session sits.
  // Returns { net, m } where m is null for a bare public IP (router side).
  locate(addr) {
    const here = this.sess.net;
    if (W.isLan(addr)) {
      const m = here.machines.find(x => x.lan === addr);
      return m ? { net: here, m } : null;
    }
    const ip = W.resolveHost(this.world, addr);
    if (!ip) return null;
    return { net: this.world.nets[ip], m: null };
  }

  // Which machine answers on a port of a network, given where we stand.
  machineForPort(net, port, lanTarget) {
    if (lanTarget) return lanTarget.services.find(s => s.port === port) ? lanTarget : null;
    const lan = net.fwd[port];
    return lan ? net.machines.find(m => m.lan === lan) : null;
  }

  // ---- logs, sessions, trace ----
  stamp() {
    const d = new Date();
    return d.toISOString().slice(0, 19).replace('T', ' ');
  }

  log(m, text) {
    const n = getNode(m.fs, '/var/system.log');
    const line = `[${this.stamp()}] ${text}`;
    if (n) n.c = (n.c ? n.c + '\n' : '') + line;
    else put(m.fs, '/var/system.log', file(line, 'root', true));
  }

  connect(net, m, user, kind, how) {
    this.log(m, `${how}: connection from ${this.p.ip} as ${user}`);
    const cwd = user === 'root' ? '/root' : `/home/${user}`;
    this.sessions.push({ net, m, user, kind, cwd: getNode(m.fs, cwd) ? cwd : '/' });
  }

  disconnect() {
    if (!this.remote) return false;
    const s = this.sessions.pop();
    const logN = getNode(s.m.fs, '/var/system.log');
    if (logN && logN.c.includes(this.p.ip) && !this.s.reviews.some(r => r.ip === s.net.ip && r.lan === s.m.lan)) {
      this.s.reviews.push({ ip: s.net.ip, lan: s.m.lan, at: Date.now() + 45000 + s.net.sec * -5000 });
    }
    if (!this.remote) this.trace = 0;
    return s;
  }

  disconnectAll() { while (this.remote) this.disconnect(); }

  traceRate() {
    let sec = 0;
    for (const s of this.sessions) if (!s.local) sec = Math.max(sec, s.net.sec);
    let r = TRACE_RATE[sec] || 0;
    if (this.hasItem('proxy')) r *= 0.5;
    return r * (1 + this.p.heat * 0.06);
  }

  addHeat(n, why) {
    this.p.heat = Math.min(HEAT_MAX, this.p.heat + n);
    this.onMessage(`!! ${why} Heat +${n} (${this.p.heat}/${HEAT_MAX})`, 'err');
    if (this.p.heat >= HEAT_MAX && !this.s.busted) {
      this.s.busted = true;
      this.disconnectAll();
      this.onMessage('\n*** KNOCK KNOCK ***\nYour door comes off its hinges. Too many logs, too many traces.\nGAME OVER. Type "newgame" to start again.', 'err');
    }
  }

  tick(dt) {
    if (this.s.busted) return;
    const now = Date.now();
    const rate = this.traceRate();
    if (rate > 0) {
      this.trace += rate * dt;
      if (this.trace >= 100) {
        this.trace = 0;
        const where = this.sess.net;
        this.disconnectAll();
        this.onMessage(`\n!! TRACE COMPLETE. ${where.name} traced your connection. Kicked back home.`, 'err');
        this.addHeat(2, 'You were traced.');
        this.onPromptChange && this.onPromptChange();
      }
    }
    for (const r of this.s.reviews.slice()) {
      if (now < r.at) continue;
      this.s.reviews.splice(this.s.reviews.indexOf(r), 1);
      const net = this.world.nets[r.ip];
      const m = net && net.machines.find(x => x.lan === r.lan);
      const logN = m && getNode(m.fs, '/var/system.log');
      // Not every admin reads every log. Better-run networks always do.
      const careful = Math.random() < 0.35 + 0.13 * net.sec;
      if (logN && logN.c.includes(this.p.ip) && careful) this.addHeat(1, `The admin of ${net.name} found your IP in ${m.host}'s logs.`);
    }
    if (now - this.s.lastHeatDecay > 300000) {
      this.s.lastHeatDecay = now;
      if (this.p.heat > 0) this.p.heat--;
    }
    this.checkJobs();
  }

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

  // Crack time grows with the password's real strength (0 weak .. 8 strong).
  crackSeconds(hash) {
    const reg = this.world.sim.pw[hash] || EXTRA_PW[hash];
    if (!reg) return null;
    let t = 1.5 + reg.s * 1.15;
    if (this.hasItem('decipher2')) t /= 4;
    if (this.hasItem('crackrig')) t /= 3;
    return { pw: reg.pw, t: Math.max(0.6, t) };
  }

  // ---- mail ----
  mail(from, subject, body) {
    this.s.mail.unshift({ id: this.s.nextId++, from, subject, body, read: false, t: this.stamp() });
    if (this.s.mail.length > 40) this.s.mail.length = 40;
  }
  unread() { return this.s.mail.filter(m => !m.read).length; }

  // ---- jobs ----
  feasible(net, m) {
    const seed = this.s.seed;
    const ok = (mm) => (v) => v.reqs.every(q => q.k === 'active' || W.reqMet(q, net, mm));
    const svcVulns = (mm, services) => services.flatMap(s => W.getVulns(seed, s.lib, s.ver).filter(ok(mm)));
    const fwdServices = (mm) => mm.services.filter(s => net.fwd[s.port] === mm.lan);
    const router = net.machines[0];
    const pivot = W.getVulns(seed, D.ROUTER_LIB, router.routerVer).filter(ok(router)).some(v => v.result === 'shell')
      || net.machines.some(mm => !mm.isRouter && svcVulns(mm, fwdServices(mm)).some(v => v.result === 'shell'));
    const direct = svcVulns(m, fwdServices(m));
    const inside = pivot ? svcVulns(m, m.services) : [];
    const reach = [...direct, ...inside];
    if (reach.some(v => v.level === 'root')) return true;
    if (reach.some(v => v.result === 'shell')) {
      return W.getVulns(seed, D.KERNEL_LIB, m.kernelVer).filter(ok(m)).some(v => v.level === 'root');
    }
    return false;
  }

  // Contracts come from the society graph: a real person wants something done to
  // someone in their life. The target's machine holds that person's real data.
  genJob() {
    const r = new RNG(`${this.s.seed}:job:${this.s.nextId}`);
    const sim = this.world.sim;
    const level = Math.min(5, 1 + Math.floor(this.s.jobs.done / 3));
    const taken = this.s.jobs.open.concat(this.s.jobs.active);

    // Candidate targets: a person's own machine that we could actually breach.
    const cands = [];
    for (const net of Object.values(this.world.nets)) {
      if (net.player || net.sec > level + 1) continue;
      for (const m of net.machines) {
        if (m.isRouter || !m.personId) continue;
        if (taken.some(j => j.ip === net.ip && j.lan === m.lan)) continue;
        cands.push({ net, m });
      }
    }
    for (const cand of r.shuffle(cands).slice(0, 60)) {
      const { net, m } = cand;
      if (!this.feasible(net, m)) continue;
      const target = sim.people[m.personId];
      // Client is someone who knows the target (or, failing that, anyone).
      const client = target.contacts.length
        ? sim.people[r.pick(target.contacts)]
        : sim.people[r.pick(sim.order)];
      if (client.id === target.id) continue;
      const rel = W.relationLabel(sim, client.id, target.id);
      const type = r.pick(['creds', 'delete', 'steal']);
      const where = net.domain || net.ip;
      const at = `"${m.host}" (${m.lan}) on ${where}`;
      const reward = Math.round((220 + net.sec * 300 + r.int(0, 200) + (type === 'creds' ? 120 : 0)) / 50) * 50;
      const motive = this.motive(rel, target, type);
      const job = {
        id: this.s.nextId++, type, ip: net.ip, lan: m.lan, host: m.host, where,
        client: client.full, clientEmail: client.email, clientId: client.id,
        targetId: target.id, targetName: target.full, rel, reward, sec: net.sec, netType: net.type,
      };
      if (type === 'creds') {
        job.user = target.login;
        job.answer = m.pw[target.login];
        job.title = `${target.full}'s password`;
        job.desc = `${motive} I need the login password for "${target.login}" on ${at}. Crack it off the machine, then: submit ${job.id} <password>`;
      } else {
        const name = r.pick(['evidence', 'invoice', 'audit', 'photos', 'contract', 'memo', 'records']) + '_' + r.hex(4) + r.pick(['.dat', '.txt', '.pdf']);
        const owner = net.sec >= 3 ? 'root' : target.login;
        const path = (owner === 'root' ? '/root/' : `/home/${target.login}/`) + name;
        const token = `#${r.hex(12)}`;
        put(m.fs, path, file(`${r.pick(['CONFIDENTIAL', 'do not share', 'private'])}\nre: ${target.full}\nref ${token}\n${'x'.repeat(r.int(8, 24))}`, owner, false));
        job.path = path; job.token = token;
        if (type === 'delete') {
          job.title = `Delete a file on ${m.host}`;
          job.desc = `${motive} There's a file that needs to disappear: ${path} on ${at}. Delete it; I'll know when it's gone.`;
        } else {
          job.title = `Retrieve a file from ${m.host}`;
          job.desc = `${motive} Get me ${path} from ${at}. "get" it from a shell on the target; I'll pay when it lands in your home folder.`;
        }
      }
      this.s.jobs.open.push(job);
      return job;
    }
    return null;
  }

  motive(rel, target, type) {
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
