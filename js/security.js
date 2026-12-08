// Reactive administrators: when a break-in is detected, the target's admin
// responds — rotating credentials, patching software, closing ports, locking
// down and going on alert. Methods are mixed onto Game.prototype.

import { RNG } from './rng.js';
import {replaceVirtualPasswords} from './credentials.js';
import {recordIncidentResponse} from './investigations.js';
import { installServicePackage,serviceOperational } from './software-state.js';
import {availableServiceVersions} from './technology.js';
import { makePassword } from './sim.js';
import * as W from './world.js';
import * as D from './data.js';
import * as C from './clock.js';

export const securityMethods = {

  // ---- reactive administrators ----
  // A detected break-in prompts the admin to respond, after a delay that shrinks
  // with the network's security level (a bank reacts fast; a home barely at all).
  scheduleAdmin(net, m, eventId=null) {
    if (net.player) return;
    if (this.s.admin.some(a => a.ip === net.ip && a.lan === m.lan)) return; // one response pending at a time
    const delay = Math.max(45, 240 - net.sec * 35) + new RNG('admin-delay:'+this.s.seed+':'+net.ip+':'+m.lan+':'+(eventId||Math.floor(this.clock.min))).int(0,59); // in-game minutes
    this.s.admin.push({ ip: net.ip, lan: m.lan, at: this.s.clock.min + delay, ...(eventId?{eventId}:{}) });
  },


  processAdmin() {
    for (const a of this.s.admin.slice()) {
      if (this.s.clock.min < a.at) continue;
      this.s.admin.splice(this.s.admin.indexOf(a), 1);
      const net = this.world.nets[a.ip];
      const m = net && net.machines.find(x => x.lan === a.lan);
      if (net && m) this.adminRespond(net, m, a.eventId);
    }
  },


  adminRespond(net, m, eventId=null) {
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
    const event=this.recordEvent('admin', sec >= 3 ? 1 : 0, `${net.name} tightened security after ${eventId?'an activity alert':'the break-in'} (${did.join(', ')}).`, sec >= 3, net.orgId?{org:net.orgId}:null,eventId);
    if(eventId){const line=this.log(m,'[security] ['+eventId+'] Administrator response · '+did.join(', '));recordIncidentResponse(this,eventId,event,net,m,line);}
    this.revalidateJobs(); // a lockdown may have voided a contract — drop & refill
  },


  // New passwords on a machine. Anything you cracked here stops working; the new
  // ones are registered so they are crackable again, and matching contracts update.
  rotatePasswords(net, m, r, includeRoot) {
    const next={...m.pw},changed=[];
    // An administrative reset follows the network's declared security policy.
    // Ordinary residents creating their own passwords use their personal stance.
    for(const u of m.users){
      if(u==='root'&&!includeRoot)continue;
      const tier=Math.min(8,Math.max(0,(net.sec-1)*2)+r.int(0,1));
      let np=makePassword(r,tier);
      for(let retry=0;retry<3&&np.pw===m.pw[u];retry++)np=makePassword(r,tier);
      if(np.pw===m.pw[u])continue;
      next[u]=np.pw;changed.push(u);
    }
    if(!changed.length||!replaceVirtualPasswords(this,m,next))return false;
    for(const job of this.s.jobs.open.concat(this.s.jobs.active)){
      if(job.type==='creds'&&job.ip===net.ip&&job.lan===m.lan&&changed.includes(job.user))job.answer=next[job.user];
    }
    this.log?.(m,'[system] Administrator rotated virtual account credentials');
    return true;
  },


  // Upgrade a vulnerable service to a newer version — the hole you used is gone.
  patchService(net, m, r) {
    const vuln = m.services.filter(s => {if(!serviceOperational(m,s))return false;const versions=availableServiceVersions(this,s.name),idx=versions.indexOf(s.ver);return idx>=0&&idx<versions.length-1&&(versions.length>D.LIB_VERSIONS.length||W.getVulns(this.s.seed,s.lib,s.ver).length>0);});
    if (!vuln.length) return false;
    const s = r.pick(vuln);
    const versions=availableServiceVersions(this,s.name),idx=versions.indexOf(s.ver);
    const ver = versions[Math.min(versions.length - 1, idx + r.int(2, 4))];
    if(ver===s.ver||!installServicePackage(m,{...s,ver},this.clock.min))return false;
    s.ver=ver;
    return true;
  },


  // Pull a port forward that exposed this machine, forcing a router pivot next time.
  closeForward(net, m) {
    const port = Object.keys(net.fwd).find(p => net.fwd[p] === m.lan);
    if (port === undefined) return false;
    delete net.fwd[port];
    return true;
  }
};
