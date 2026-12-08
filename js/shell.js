// A Shell is one terminal's world: its own stack of connections (the pivot
// chain) and its own trace meter. Several shells run at once, one per terminal
// window, all sharing the same Game (money, heat, jobs, hardware, world).

import { getNode } from './fs.js';
import {sessionLive} from './file-access.js';
import {authenticateVirtualAccount} from './credentials.js';
import * as W from './world.js';
import {recordConnection,recordUser} from './network-discovery.js';
import {virtualReachable,segmentLabel} from './network-segments.js';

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
    if(this.g.livingRestricted?.()||s.local&&!a)return null;
    const net=s.local?a.net:s.net,lan=s.local?a.lan:s.m.lan;
    if(net.segments&&!s.local&&!this.g.devicePowered(net,s.m))return null;
    const rows=virtualReachable(this.g,net,lan,s.user).map(({m,segment,routed})=>({net,m,lan:m.lan,host:m.host,isRouter:m.isRouter,self:m===s.m,segment,routed}));
    if(a?.net===net&&net!==this.g.homeNet){
      const m=this.g.homeNet.machines[1];
      rows.push({net:this.g.homeNet,m,lan:a.lan,host:m.host,isRouter:false,self:s.local,attached:true});
    }
    return {net,lan,publicIp:net.ip,gateway:net.machines[0].lan,segment:segmentLabel(net,lan),rows};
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
    const net=this.g.world.nets[ip];
    if(net.segments&&!this.g.devicePowered(net,net.machines.find(m=>m.isRouter)))return null;
    return { net, m: null };
  }

  // A destination can observe only its immediate simulated connection origin.
  // Earlier incident references are retained solely for case attribution.
  auditRoute(net,m){
    const source=this.sess;
    if(!source||source.local)return [];
    if(source.net===net&&source.m===m)return (source.route||[]).slice();
    return [...(source.route||[]),{ip:source.net.ip,lan:source.m.lan,proof:source.auditProof?{...source.auditProof}:null}];
  }

  connect(net, m, user, kind, how) {
    if(this.g.livingRestricted?.())return;
    const cwd = user === 'root' ? '/root' : `/home/${user}`;
    const session={net,m,user,kind,cwd:getNode(m.fs,cwd)?cwd:'/',monitor:this.g.auditMonitor(net),route:this.auditRoute(net,m)};
    const source=this.sess;this.sessions.push(session);
    recordConnection(this.g,source,session,m.isRouter?this.networkView():null);
    this.g.auditEvent(session,'connection');
    this.g.trafficSession?.(session,'Session opened');
    if (!net.player) this.g.recordEvent('access', 1, `Accessed ${m.host} on ${net.name || net.ip} as ${user}.`); // private until detected
  }

  // Replacing the session object revokes existing windows tied to the old
  // account. Preserve the physical connection depth and monitor state.
  switchUser(user,password){
    const s=this.sess,m=s.m;
    if(s.kind!=='shell'||!sessionLive(this.g,s))return {err:'A live shell is required.'};
    if(this.g.world.nets[s.net.ip]!==s.net||!s.net.machines.includes(m)||!this.g.devicePowered(s.net,m))return {err:'Computer unavailable.'};
    if(!authenticateVirtualAccount(m,user,password)){
      this.g.auditEvent({...s,user},'failed');return {err:'Access denied.'};
    }
    if(user===s.user)return {ok:true};
    const cwd=user==='root'?'/root':'/home/'+user;
    const next={...s,user,cwd:getNode(m.fs,cwd)?cwd:'/'};
    this.sessions[this.sessions.length-1]=next;
    if(!next.local){recordUser(this.g,next);this.g.auditEvent(next,'connection');}else this.g.auditEvent(next,'account');
    this.onPromptChange();return {ok:true};
  }

  exitLocalRoot(){const s=this.sess;if(!s.local||s.user!=='root')return false;this.sessions[0]={...s,user:this.g.p.user,cwd:'/home/'+this.g.p.user};this.g.auditEvent(this.sess,'account');this.onPromptChange();return true;}

  disconnect() {
    if (!this.remote) return false;
    const s = this.sessions.pop();
    this.g.auditEvent?.(s,'disconnect');
    this.g.trafficSession?.(s,'Session closed');
    // Reviews are persisted when evidence occurs, rather than on disconnect.
    if (!this.remote) this.trace = 0;
    return s;
  }

  disconnectAll() { while (this.remote) this.disconnect(); }

  traceCandidate(){
    const now=this.g.clock.min;
    let best=null;
    for(let i=1;i<this.sessions.length;i++){
      const s=this.sessions[i],net=s.net;
      if(net.player||!(s.monitor||net.alertUntil>now&&net.sec>=3))continue;
      // Distinct earlier simulated network domains add tracing work; loops and
      // multiple machines on the same target LAN cannot multiply the benefit.
      const relays=new Set(this.sessions.slice(1,i).filter(x=>!x.net.player&&x.net!==net).map(x=>x.net.ip||x.net));
      let rate=(TRACE_RATE[net.sec]||0)*Math.max(.35,1/(1+.5*relays.size));
      if(this.g.hasItem('proxy'))rate*=.5;
      if(net.alertUntil>now)rate*=1.7;
      rate*=1+this.g.p.heat*.06;
      if(!best||rate>best.rate)best={session:s,rate};
    }
    return best;
  }
  traceRate(){return this.traceCandidate()?.rate||0;}

  // Only a completed live trace identifies the origin. Earlier detections may
  // still lead to a later investigation through the ordinary audit system.
  tick(dt){
    const threat=this.traceCandidate();if(!threat||threat.rate<=0)return;
    this.trace+=threat.rate*dt;
    if(this.trace<100)return;
    this.trace=0;
    const session=threat.session,where=session.net;
    this.g.auditTrace(where,session.m);
    this.disconnectAll();
    this.onMessage('\n!! TRACE COMPLETE. '+where.name+' identified your connection origin. Kicked back home.','err');
    this.g.addHeat(2,'You were traced.',{kind:'trace',target:where.ip,label:where.name});
    this.onPromptChange();
  }
}
