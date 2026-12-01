// A Shell is one terminal's world: its own stack of connections (the pivot
// chain) and its own trace meter. Several shells run at once, one per terminal
// window, all sharing the same Game (money, heat, jobs, hardware, world).

import { getNode } from './fs.js';
import * as W from './world.js';

const TRACE_RATE = [0, 0, 0, 0.9, 1.6, 2.6]; // % per second by target security

export class Shell {
  constructor(game, id) {
    this.g = game;
    this.id = id;
    this.trace = 0;
    this.onMessage = () => {};
    this.onPromptChange = () => {};
    const home = game.homeNet;
    this.sessions = [{ net: home, m: home.machines[1], user: game.p.user, kind: 'shell', cwd: `/home/${game.p.user}`, local: true }];
  }

  get sess() { return this.sessions[this.sessions.length - 1]; }
  get remote() { return this.sessions.length > 1; }

  prompt() {
    const s = this.sess, h = `/home/${s.user}`;
    const cwd = s.cwd === h ? '~' : s.cwd.startsWith(h + '/') ? '~' + s.cwd.slice(h.length) : s.cwd;
    return { user: s.user, host: s.m.host, cwd, sym: s.user === 'root' ? '#' : '$', kind: s.kind, remote: !s.local };
  }

  // Resolve an address from where this shell currently sits.
  locate(addr) {
    const here = this.sess.net;
    if (W.isLan(addr)) {
      const m = here.machines.find(x => x.lan === addr);
      return m ? { net: here, m } : null;
    }
    const ip = W.resolveHost(this.g.world, addr);
    if (!ip) return null;
    return { net: this.g.world.nets[ip], m: null };
  }

  connect(net, m, user, kind, how) {
    this.g.log(m, `${how}: connection from ${this.g.p.ip} as ${user}`);
    const cwd = user === 'root' ? '/root' : `/home/${user}`;
    this.sessions.push({ net, m, user, kind, cwd: getNode(m.fs, cwd) ? cwd : '/' });
    if (!net.player) this.g.recordEvent('access', 1, `Accessed ${m.host} on ${net.name || net.ip} as ${user}.`); // private until detected
  }

  disconnect() {
    if (!this.remote) return false;
    const s = this.sessions.pop();
    const logN = getNode(s.m.fs, '/var/system.log');
    if (!s.net.player && logN && logN.c.includes(this.g.p.ip) && !this.g.s.reviews.some(r => r.ip === s.net.ip && r.lan === s.m.lan)) {
      // Scheduled in in-game minutes: the admin reviews logs a while after you
      // leave, sooner on better-run networks.
      this.g.s.reviews.push({ ip: s.net.ip, lan: s.m.lan, at: this.g.clock.min + Math.max(20, 75 - s.net.sec * 8) });
    }
    if (!this.remote) this.trace = 0;
    return s;
  }

  disconnectAll() { while (this.remote) this.disconnect(); }

  traceRate() {
    let sec = 0, alert = false;
    const now = this.g.clock.min;
    for (const s of this.sessions) if (!s.local) {
      sec = Math.max(sec, s.net.sec);
      if (s.net.alertUntil && s.net.alertUntil > now) alert = true;
    }
    let r = TRACE_RATE[sec] || 0;
    if (this.g.hasItem('proxy')) r *= 0.5;
    if (alert) r *= 1.7; // a network on alert traces faster
    return r * (1 + this.g.p.heat * 0.06);
  }

  // Advance this shell's trace; if it completes, kick home and add heat.
  tick(dt) {
    const rate = this.traceRate();
    if (rate <= 0) return;
    this.trace += rate * dt;
    if (this.trace >= 100) {
      this.trace = 0;
      const where = this.sessions.filter(s=>!s.net.player).sort((a,b)=>b.net.sec-a.net.sec)[0]?.net;
      this.disconnectAll();
      if(!where)return;
      this.onMessage(`\n!! TRACE COMPLETE. ${where.name} traced your connection. Kicked back home.`, 'err');
      this.g.addHeat(2, 'You were traced.',{kind:'trace',target:where.ip,label:where.name});
      this.onPromptChange();
    }
  }
}
