// Reactive administrators: when a break-in is detected, the target's admin
// responds — rotating credentials, patching software, closing ports, locking
// down and going on alert. Methods are mixed onto Game.prototype.

import { RNG, fakeHash } from './rng.js';
import {recordIncidentResponse} from './investigations.js';
import { getNode, updateContent } from './fs.js';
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
    if(pwNode)updateContent(pwNode,m.users.map(u=>`${u}:${fakeHash(m.pw[u])}`).join('\n'),this.clock.min);
    return changed;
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
