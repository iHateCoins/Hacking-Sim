// A Shell is one terminal's world: its own stack of connections (the pivot
// chain) and its own trace meter. Several shells run at once, one per terminal
// window, all sharing the same Game (money, heat, jobs, hardware, world).

import { getNode } from './fs.js';
import * as W from './world.js';
import {recordConnection,recordUser} from './network-discovery.js';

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
    const s = this.sess, h = s.user==='root'?'/root':`/home/${s.user}`;
    const cwd = s.cwd === h ? '~' : s.cwd.startsWith(h + '/') ? '~' + s.cwd.slice(h.length) : s.cwd;
    return { user: s.user, host: s.m.host, cwd, sym: s.user === 'root' ? '#' : '$', kind: s.kind, remote: !s.local };
  }

  // Filesystem ownership and network attachment are different contexts.
  networkView(){
    const s=this.sess,a=this.g.livingAttachment();
    if(s.local&&!a)return null;
    const net=s.local?a.net:s.net,lan=s.local?a.lan:s.m.lan;
    const rows=net.machines.filter(m=>this.g.devicePowered(net,m)).map(m=>({net,m,lan:m.lan,host:m.host,isRouter:m.isRouter,self:m===s.m}));
    if(a?.net===net&&net!==this.g.homeNet){
      const m=this.g.homeNet.machines[1];
      rows.push({net:this.g.homeNet,m,lan:a.lan,host:m.host,isRouter:false,self:s.local,attached:true});
    }
    return {net,lan,publicIp:net.ip,gateway:net.machines[0].lan,rows};
  }

  // Resolve an address from the current simulated interface or remote shell.
  locate(addr) {
    const view=this.networkView();
    if(!view)return null;
    if (W.isLan(addr)) {
      const row=view.rows.find(x=>x.lan===addr);
      return row?{net:row.net,m:row.m}:null;
    }
    const ip = W.resolveHost(this.g.world, addr);
    if (!ip) return null;
    return { net: this.g.world.nets[ip], m: null };
  }

  connect(net, m, user, kind, how) {
    const cwd = user === 'root' ? '/root' : `/home/${user}`;
    const session={net,m,user,kind,cwd:getNode(m.fs,cwd)?cwd:'/',monitor:this.g.auditMonitor(net)};
    const source=this.sess;this.sessions.push(session);
    recordConnection(this.g,source,session);
    this.g.auditEvent(session,'connection');
    this.g.trafficSession?.(session,'Session opened');
    if (!net.player) this.g.recordEvent('access', 1, `Accessed ${m.host} on ${net.name || net.ip} as ${user}.`); // private until detected
  }

  // Replacing the session object revokes existing windows tied to the old
  // account. Preserve the physical connection depth and monitor state.
  switchUser(user,password){
    const s=this.sess,m=s.m;
    if(s.local||s.kind!=='shell'||!this.remote||this.g.s.busted)return {err:'A live remote shell is required.'};
    if(this.g.world.nets[s.net.ip]!==s.net||!s.net.machines.includes(m)||!this.g.devicePowered(s.net,m))return {err:'Computer unavailable.'};
    if(!m.users.includes(user)||!Object.hasOwn(m.pw,user)||m.pw[user]!==password){
      this.g.auditEvent(s,'failed');return {err:'Access denied.'};
    }
    if(user===s.user)return {ok:true};
    const cwd=user==='root'?'/root':'/home/'+user;
    const next={...s,user,cwd:getNode(m.fs,cwd)?cwd:'/'};
    this.sessions[this.sessions.length-1]=next;recordUser(this.g,next);
    this.g.auditEvent(next,'connection');
    this.onPromptChange();return {ok:true};
  }

  disconnect() {
    if (!this.remote) return false;
    const s = this.sessions.pop();
    this.g.trafficSession?.(s,'Session closed');
    // Reviews are persisted when evidence occurs, rather than on disconnect.
    if (!this.remote) this.trace = 0;
    return s;
  }

  disconnectAll() { while (this.remote) this.disconnect(); }

  traceRate() {
    let sec = 0, alert = false;
    const now = this.g.clock.min;
    for (const s of this.sessions) if (!s.local && !s.net.player && (s.monitor||s.net.alertUntil>now&&s.net.sec>=3)) {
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
      const session=this.sessions.filter(s=>!s.local&&!s.net.player&&(s.monitor||s.net.alertUntil>this.g.clock.min&&s.net.sec>=3)).sort((a,b)=>b.net.sec-a.net.sec)[0];
      if(session)this.g.auditTrace(session.net,session.m);
      this.disconnectAll();
      const where=session?.net;if(!where)return;
      this.onMessage(`\n!! TRACE COMPLETE. ${where.name} traced your connection. Kicked back home.`, 'err');
      this.g.addHeat(2, 'You were traced.',{kind:'trace',target:where.ip,label:where.name});
      this.onPromptChange();
    }
  }
}
