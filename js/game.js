// Game state: the world, the player, sessions, jobs, mail, heat and trace.
// Commands (commands.js) call into this; the terminal never touches state directly.

import { fakeHash, hashStr } from './rng.js';
import {INTRO_TOOLS,BIN,TEXT_TOOLS,DISK_TOOLS,SHELL_TOOLS,nativePayload} from './netgen.js';
import {registerDeviceCredentials,validGamePassword,deviceCredentials,passwordStrength,PASSWORD_WORK} from './credentials.js';
import { getNode, put, file, mkdirp, parentOf, stampTree, updateContent } from './fs.js';
import * as W from './world.js';
import * as D from './data.js';
import { Shell } from './shell.js';
import * as C from './clock.js';
import { publishEdition } from './news.js';
import {initWorldEvents,appendWorldEvent} from './world-events.js';
import {refreshIncidentReviews} from './investigations.js';
import {processStructuredMail} from './structured-mail.js';
import { securityMethods } from './security.js';
import { economyMethods } from './economy.js';
import { lifecycleMethods } from './lifecycle.js';
import { societyMethods } from './society.js';
import { initRelationships,civilianOpportunity } from './relationships.js';
import { initWorldSoftware,serviceOperational } from './software-state.js';
import {initTechnology,weaknessDisclosed} from './technology.js';
import { publicReferences } from './public-links.js';
import { contractsMethods } from './contracts.js';
import { financeMethods } from './finance.js';
import {civicReviewStep} from './civic-records.js';
import { npcMethods } from './npc.js';
import { initSocial, socialStep } from './social.js';
import { initBusinessPublic, businessPublicStep } from './business-public.js';
import { initWebHosting, hostingStep } from './web-hosting.js';
import { socialShareStep } from './social.js';
import { commerceMethods } from './commerce.js';
import { cryptoMethods } from './crypto.js';
import { undergroundMethods } from './underground.js';
import { defenseMethods } from './defense.js';
import { computeMethods } from './compute.js';
import { factionMethods } from './factions.js';
import { operationMethods } from './operations.js';
import { justiceMethods } from './justice.js';
import { livingMethods, streetStart, TOOL_LETTER } from './living.js';
import { propertyMethods } from './property.js';
import { creditMethods } from './credit.js';
import { rigMethods } from './rig.js';
import { resourceMethods } from './resources.js';
import { ProgramRuntime } from './program-runtime.js';
import { ProgramSchedules } from './program-schedule.js';
import { initNpcEnvironments } from './npc-devices.js';
import { auditMethods } from './audit.js';
import { npcActivityMethods } from './npc-activity.js';
import { trafficMethods } from './traffic.js';
import { softwareMethods } from './software.js';
import { writeProfile, readProfile, listProfiles, removeProfile, addProfile } from './storage.js';
import { encodeBackup, decodeBackup } from './profile-backup.js';

const SAVE_KEY = 'greyline.save.v1';
const SLOT_PREFIX = 'greyline.slot.';
const validSlot = key => key === SAVE_KEY || (typeof key === 'string' && /^greyline\.slot\.[a-z0-9-]+$/.test(key));
const SAVE_VER = 5; // Current alpha schema; legacy records remain untouched
const HEAT_MAX = 10;
const HEAT_DECAY_MIN = 300; // in-game minutes per heat point shed


// Passwords that aren't tied to a person (the player's own box).
const EXTRA_PW = { [fakeHash('toor')]: { pw: 'toor', s: 0 } };

export class Game {
  constructor(state) {
    this.s = state;
    this.saveKey = SAVE_KEY; // legacy slot remains intact
    this.saveDisabled = false;
    this.shells = new Set(); // runtime: one Shell per open terminal
    this.onMessage = () => {};
    this.timeScale = 1; // in-game minutes per real second; raised in developer mode
    if (!state.player.hw) state.player.hw = { cpu: 0, ram: 0, gpu: 0, net: 0 }; // migrate old saves
    if (!state.player.bookmarks) state.player.bookmarks = [];
    if (!state.clock) {
      state.clock = { min: C.START_MIN }; state.events = []; state.news = [];
      state.econ = { day: Math.floor(C.START_MIN / C.DAY), paperIdx: C.paperIndex(C.START_MIN), avgBalance: 0 };
    }
    initWorldEvents(this);
    if (!state.admin) state.admin = []; // pending administrator responses
    this.initFinance();  // build/repair the financial subsystem (idempotent)
    this.initNpc();      // personalities, circumstances and the email system
    this.initCommerce(); // products, prices, reputation and market metrics
    this.initCrypto();   // HushCoin market, wallets and the exchange
    this.consolidateBanks(); // migrate excess banks in older saves
    initRelationships(this); // private sparse relationship state, migrated from existing contacts
    this.initUnderground(); // migrate existing profiles without resetting them
    this.initDefense(); // local defensive tools
    this.initCompute(); // personal computing, opt-in workloads
    this.initFactions(); // persistent resident-backed collectives
    this.initOperations();
    this.initJustice();
    // One-time schema adaptation for pre-executable profiles, not a repair on reload.
    if(!state.nativeCommandSchema){
      if(!state.living?.toolInstallLesson)for(const net of Object.values(state.world.nets))for(const m of net.machines){
        const bin=getNode(m.fs,'/bin');if(bin?.t!=='d')continue;
        for(const name of BIN){const n=bin.c[name];if(n?.x&&n.c==='ELF 64-bit executable')n.c=nativePayload(name);
          else if(!n&&['linklab','stat','head','tail','grep','find','hostname','id','uname','ps','upload','wipelog'].includes(name))put(m.fs,'/bin/'+name,file(nativePayload(name),'root',true,true),state.clock.min);}
      }
      state.nativeCommandSchema=1;
    }
    // One-time addition on existing disks. Never replace a custom file or repair a deletion.
    if(!(state.textToolsInstalled>=3)){
      const missing=[...SHELL_TOOLS];
      if(!(state.textToolsInstalled>=2))missing.push(...DISK_TOOLS);
      if(!state.textToolsInstalled)missing.push(...TEXT_TOOLS);
      for(const net of Object.values(state.world.nets))for(const m of net.machines){
        const bin=getNode(m.fs,'/bin');
        if(bin?.t==='d')for(const name of missing)if(!Object.hasOwn(bin.c,name))
          put(m.fs,'/bin/'+name,file(nativePayload(name),'root',true,true),state.clock.min);
      }
      state.textToolsInstalled=3;
    }
    // Correct only the stock historical installer letter, never player/NPC-authored correspondence.
    for(const m of state.mail||[])if(m.subject==='56k? Seriously?'&&m.from==='Unknown'&&m.attachments?.length===3&&m.body?.startsWith('Glad you found somewhere to work. That connection is slow. Save the three attached Prestige executables')&&m.body.endsWith('You can still work on the included line. — Unknown'))m.body=TOOL_LETTER;
    this.initLiving();
    if(state.credit)this.initCredit();
    this.initRig();
    this.initResources();
    this.programs=new ProgramRuntime(this);
    this.programSchedules=new ProgramSchedules(this);
    this.initTraffic();
    initNpcEnvironments(this.world,this.s.seed);
    this.initAudit();
    this.syncHomeFirewall();
    initSocial(this);
    initBusinessPublic(this);
    initWebHosting(this);
    initTechnology(this);initWorldSoftware(this.world,this.clock.min);
    for(const m of [...this.homeNet.machines,...Object.values(this.s.rig?.inactive||{})])if(m){m.host=String(m.host).replace(/^grey-laptop$|^prestige-laptop$/,'old-laptop').replace(/^greybox$|^prestige-desktop$/,this.p.user+'-desktop').replace(/^grey-(desktop|server)-/,'prestige-$1-');if(m.fs?.c?.opt?.c?.greyos&&!m.fs.c.opt.c.prestigeos){m.fs.c.opt.c.prestigeos=m.fs.c.opt.c.greyos;delete m.fs.c.opt.c.greyos;}}
    this.homeNet.machines[1].host=this.s.rig.active==='desktop'?this.p.user+'-desktop':'old-laptop';
    for(const [kind,m] of Object.entries(this.s.rig.inactive||{}))if(m&&['desktop','laptop'].includes(kind))m.host=kind==='desktop'?this.p.user+'-desktop':'old-laptop';
    for(const msg of this.p.mail||[])if(msg.from==='Greymail')msg.from='Prestige Mail';
    socialStep(this);
    businessPublicStep(this);
    hostingStep(this,true);
    socialShareStep(this);
  }

  static newGame(user = 'ghost', seed = String(Date.now() % 1e9), rootPassword=null) {
    const world = W.generateWorld(seed);
    const home = W.setupPlayer(world, user);
    for(const name of INTRO_TOOLS)delete home.machine.fs.c.bin.c[name];
    for(const net of Object.values(world.nets))for(const m of net.machines)stampTree(m.fs,C.START_MIN);
    const state = {
      v: SAVE_VER, seed, world,
      player: { user, ip: home.ip, money: 0, savings: 0, heat: 0, items: [], db: {}, hw: { cpu: 0, ram: 0, gpu: 0, net: 0 }, bookmarks: [], bank: null, bankPw: null, accChk: null, accSav: null, email: null, emailPw: null, mail: [], sent: [] },
      living: {...streetStart(),m25Start:true,toolInstallLesson:true},
      mail: [], jobs: { open: [], active: [], done: 0 }, nextId: 1,
      reviews: [], lastHeatDecay: C.START_MIN, busted: false,
      clock: { min: C.START_MIN },
      events: [], news: [], admin: [],
      econ: { day: Math.floor(C.START_MIN / C.DAY), paperIdx: C.paperIndex(C.START_MIN), avgBalance: 0 },
    };
    const g = new Game(state);
    if(rootPassword!==null){if(!validGamePassword(rootPassword)||user==='root')throw Error('Invalid fictional credentials');home.machine.pw=deviceCredentials(g,'laptop',rootPassword);registerDeviceCredentials(g,home.machine);}
    // Date the existing setup letters only on first boot. Leave delivery IDs,
    // unread state, ledger and clock untouched.
    const priorMail = new Map([
      ['Your online banking', -12*C.DAY+578],
      ['Your webmail is live', -9*C.DAY+852],
      ['Your HushX account', -3*C.DAY+1163],
      ['Your personal network', -C.DAY+1011],
    ]);
    for(const m of state.mail){
      if(!priorMail.has(m.subject))continue;
      const f=C.fmt(priorMail.get(m.subject));
      m.t=f.date+' '+f.time;
    }
    // Old laptop, first boot only. Keep the player's identity and past open.
    const docs='/home/'+user+'/Documents';
    mkdirp(home.machine.fs,docs,user,false,-5*C.DAY+1090);
    put(home.machine.fs,docs+'/packing.txt',file([
      'Leave the key on the counter. Pull the door shut hard.',
      '', 'In the bag', '  laptop', '  power cord (check the outlet behind the chair)',
      '  envelope with the deposit slip', '', 'Everything else can wait.'
    ].join('\n'),user,false),-5*C.DAY+1090);
    put(home.machine.fs,docs+'/budget.txt',file([
      'What I need up front', '', 'Garage  $10 a day', 'Garage  $40 for four days',
      'Electricity  billed separately', 'Internet  included', '',
      'Ask about the outlet before I sign. Battery lasted eleven minutes today.'
    ].join('\n'),user,false),-C.DAY+1264);
    g.p.recentWebsites=['rentals.prestige','citydirectory.net','webseek.net'];
    g.mail('Prestige Rentals','Re: Is there power overnight?',[
      'Yes, the outlets stay on overnight. Electricity is metered separately.',
      'The wired connection is included. Bring your own cable if you have one.',
      '', 'We cannot hold a garage without the first four days of rent.',
      '', '> Can I leave the laptop plugged in overnight? The battery is about done.'
    ].join('\n'));
    const reply=C.fmt(-C.DAY+1235);
    Object.assign(state.mail[0],{read:true,t:reply.date+' '+reply.time});
    g.initBenefactor();
    if(!state.news.length)g.publishPaper(state.econ.paperIdx);
    put(home.machine.fs,'/home/'+user+'/README.txt',file('Prestige OS offline. Connect to coffee shop Wi-Fi from the wireless tray, then visit rentals.prestige to rent a garage. Read Mail for instructions. Your root password is available in Security; use su root <password> and exit to return to your account.',user,false),g.clock.min);
    for (let i = 0; i < 4; i++) g.genJob();
    return g;
  }

  // Profile operations resolve only when the IndexedDB transaction completes.
  static async listSaves(){
    return (await listProfiles()).filter(x=>validSlot(x.key)).map(x=>({...x,valid:x.version===SAVE_VER&&typeof x.user==='string'})).sort((a,b)=>b.savedAt-a.savedAt||a.key.localeCompare(b.key));
  }
  static newSlotKey(){
    return SLOT_PREFIX+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12));
  }
  static async load(key=SAVE_KEY){
    if(!validSlot(key))return null;
    try{
      const st=await readProfile(key);if(!st||st.v!==SAVE_VER)return null;
      const g=new Game(st);g.saveKey=key;return g;
    }catch{return null;}
  }
  static async exportBackup(key){
    if(!validSlot(key))throw Error('Invalid profile.');
    const state=await readProfile(key);
    if(!state)throw Error('Saved profile not found.');
    return encodeBackup(JSON.stringify(state),SAVE_VER);
  }
  static async importBackup(text){
    const st=decodeBackup(text,SAVE_VER),raw=JSON.stringify(st);
    const meta={version:SAVE_VER,user:st.player.user,savedAt:Number.isFinite(st.savedAt)?st.savedAt:Date.now(),town:String(st.world.sim.town||''),date:C.fmt(st.clock.min).date,done:st.jobs.done,reviews:st.investigations?.books?.reviews||0,busted:!!st.busted};
    // Probe the same constructor used by load; persist the original snapshot, not the migrated probe.
    let probe;
    try{probe=new Game(st);if(!probe.homeNet||probe.p.user!==meta.user)throw Error('Invalid home');}
    catch{throw Error('Backup could not be loaded by this game version.');}
    const key=Game.newSlotKey();
    await addProfile(key,raw,meta);
    return key;
  }
  save(){
    if(this.saveDisabled||!validSlot(this.saveKey))return Promise.resolve(false);
    const key=this.saveKey;
    // Coalesce calls while a write is in flight, keeping the latest state
    // and no more than one additional pending snapshot in memory.
    this.saveRequested=true;
    if(this.saveQueue)return this.saveQueue;
    const drain=async()=>{
      let ok=false;
      while(this.saveRequested&&!this.saveDisabled){
        this.saveRequested=false;
        const measuring=Array.isArray(this.saveDiagnostics);
        const start=measuring?performance.now():0;
        let metrics=null;
        const previousSavedAt=this.s.savedAt;
        try{
          this.cloudSync?.(true);
          const now=Date.now();this.s.savedAt=now;
          const meta={version:SAVE_VER,user:this.p.user,savedAt:now,town:this.world.sim.town,date:C.fmt(this.s.clock.min).date,done:this.s.jobs.done,reviews:this.s.investigations?.books?.reviews||0,busted:!!this.s.busted};
          metrics=await writeProfile(key,this.s,meta);ok=true;
        }catch(error){this.s.savedAt=previousSavedAt;this.lastSaveError=String(error?.message||error);ok=false;}
        finally{
          // Opt-in diagnostics for worker serialization, clone and commit.
          // Diagnostics live on the runtime instance, never inside the saved world.
          if(measuring){
            this.saveDiagnostics.push({
              ok,...metrics,totalMs:performance.now()-start
            });
            if(this.saveDiagnostics.length>256)this.saveDiagnostics.splice(0,this.saveDiagnostics.length-256);
          }
        }
      }
      return ok;
    };
    this.saveQueue=drain().finally(()=>{this.saveQueue=null;});
    return this.saveQueue;
  }
  static async wipe(key=SAVE_KEY){
    if(!validSlot(key))return false;
    try{await removeProfile(key);return true;}catch{return false;}
  }
  async wipeSave(){
    this.saveDisabled=true;this.saveRequested=false;
    await this.saveQueue;
    if(!await Game.wipe(this.saveKey)){this.saveDisabled=false;return false;}
    return true;
  }

  // ---- accessors ----
  get world() { return this.s.world; }
  get p() { return this.s.player; }
  get homeNet() { return this.s.world.nets[this.s.player.ip]; }
  hasItem(id) { return this.p.items.includes(id); }

  // ---- hardware ----
  spec(part) { return D.HARDWARE[part].tiers[this.p.hw[part]]; }
  cpuMult() { return this.spec('cpu').mult * this.rigFactor('cpu') * this.computeDesktopPenalty('cpu'); }
  gpuMult() { return this.spec('gpu').mult * this.rigFactor('gpu') * this.computeDesktopPenalty('gpu'); }
  netMult() { return this.livingWired()&&this.livingStarterLine?.()?0.056/25:this.livingWired()?(this.s.living?.owned?this.internetPlan()?.mult||1:this.spec('net').mult):this.s.living?.link==='shared'?0.75:this.s.living?.link==='borrowed'?0.45*this.livingWirelessFactor():0.45; }
  maxTerminals() { return Math.max(1,Math.floor(this.spec('ram').terms*this.rigFactor('ram'))); }
  upgrade(part) { return {err:part==='net'?'Choose a wired subscription in Living & Network.':'Purchase and assemble individual components in Hardware.'}; }

  // ---- shells (terminals) ----
  makeShell(id) { const s = new Shell(this, id); this.shells.add(s); return s; }
  dropShell(s) { this.shells.delete(s); }

  // Legacy NPC 'active' was a user-activity flag, not a power switch.
  // NPC devices are powered unless explicitly switched off in the simulation.
  devicePowered(net,m){return !!m&&(net.player?m.active!==false:m.powered!==false);}

  isActive(net, m) {
    if(!this.devicePowered(net,m))return false;
    if (net.player) return true;
    if(m.isRouter||m.role==='server')return true;
    return this.npcSnapshot(net,m).active;
  }

  // Which machine answers on a port of a network, given where we stand.
  machineForPort(net, port, lanTarget) {
    const m=lanTarget||net.machines.find(m=>m.lan===net.fwd[port]);
    return this.devicePowered(net,m)&&m.services.some(s=>s.port===port&&serviceOperational(m,s))?m:null;
  }

  // ---- logs, sessions, trace ----
  stamp() {
    const f = C.fmt(this.s.clock.min);
    return `${f.date} ${f.time}`;
  }

  log(m,text,minute=this.s.clock.min) {
    if(!m?.fs)return;
    const parent=getNode(m.fs,'/var'),n=getNode(m.fs,'/var/system.log');
    if(parent&&parent.t!=='d'||n&&n.t!=='f')return;
    const stamp=C.fmt(minute);
    const line='['+stamp.date+' '+stamp.time+'] '+String(text).replace(/[\r\n]/g,' ');
    const lines=(n?.c?n.c.split('\n'):[]).concat(line);
    const bounded=lines.slice(-120);
    let content=bounded.join('\n');
    // UTF-8 needs at most three bytes per UTF-16 code unit. Typical short
    // logs never approach the limit, so avoid encoding them at all.
    if(content.length*3>32768){
      const encoder=new TextEncoder();
      if(encoder.encode(content).byteLength>32768){
        let size=0,first=bounded.length;
        while(first>0){const bytes=encoder.encode(bounded[first-1]).byteLength+(first<bounded.length?1:0);if(size+bytes>32768)break;size+=bytes;first--;}
        content=bounded.slice(first).join('\n');
      }
    }
    if(n)updateContent(n,content,Math.max(n.modified??minute,minute));else put(m.fs,'/var/system.log',file(content,'root',true),minute);
    return line;
  }

  addHeat(n, why, evidence=null) {
    if(this.s.busted||!evidence||!['trace','log','fraud'].includes(evidence.kind)||!Number.isFinite(n)||n<=0)return;
    this.p.heat = Math.min(HEAT_MAX, this.p.heat + n);
    this.s.lastHeatDecay=this.clock.min;
    if(evidence)this.justiceEvidence(evidence);
    if (this.p.heat >= HEAT_MAX) {
      for (const sh of this.shells) sh.disconnectAll();
    }
    this.onMessage(`!! ${why}`+(this.showExactHeat?` Heat +${n} (${this.p.heat}/${HEAT_MAX})`:'')+(this.p.heat>=HEAT_MAX?' Remote sessions closed.':''), 'err');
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
    if (this.s.busted) {this.programs.stopAll('Profile ended.');return;}
    this.defenseTick(dt); // active-play response windows, not accelerated world time
    for (const sh of this.shells) sh.tick(dt); // trace: real-time, unscaled
    const now = this.s.clock.min;
    this.auditReview();
    this.trafficSample();
    if (now - this.s.lastHeatDecay > HEAT_DECAY_MIN) {
      this.s.lastHeatDecay = now;
      if (this.p.heat > 0) this.p.heat--;
    }
    this.justiceTick();
    this.programs.tick(dt);
    this.programSchedules.tick();
    this.checkJobs();
    this.undergroundInvite();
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
      this.defenseStep();
    }
    const pIdx = C.paperIndex(c.min);
    if (pIdx > this.s.econ.paperIdx) {
      this.publishPaper(pIdx);
      this.s.econ.paperIdx = pIdx;
    }
    socialStep(this);
    businessPublicStep(this);
    hostingStep(this);
    socialShareStep(this);
    civilianOpportunity(this,()=>publicReferences(this));
    this.npcActivityStep();
    this._processReplies(); // deliver scheduled email replies as they come due
    processStructuredMail(this);
    this.processAdmin();
    civicReviewStep(this);
    this.operationExpire();
    refreshIncidentReviews(this);
    // Daily safety net also repairs unpinned desks in older v4 worlds.
    if(this.lastDeskDay!==dayNow){this.lastDeskDay=dayNow;this.reconcileReleasedDesks();}
    this.livingTick();
    this.rigTick();
    this.computeAdvance();
    this.mentorTick();
  }

  recordEvent(kind, sev, text, pub = false, tags = null, cause = null) {
    return appendWorldEvent(this,kind,sev,text,pub,tags,cause);
  }

  // The newspaper lives in news.js; the game just triggers it at each 5am.
  publishPaper(idx) { return publishEdition(this, idx); }
  unreadNews() { return this.s.news.filter(e => !e.read).length; }

  // ---- exploits ----
  vulns(lib, ver) { return weaknessDisclosed(this,lib,ver)?W.getVulns(this.s.seed, lib, ver):[]; }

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
    // Fictional difficulty tiers, not real password-cracking estimates.
    // Easy starter hashes stay quick; strong ones give hardware upgrades value.
    const tier=passwordStrength(reg.pw);
    let work = PASSWORD_WORK[tier];
    if (this.hasItem('decipher2')) work /= 4; // legacy tool from older saves
    if (this.hasItem('crackrig')) work /= 3;
    return { pw: reg.pw, t: Math.max(0.4, work / this.gpuMult()), work };
  }

  // ---- mail ----
  mail(from, subject, body, attachments=[]) {
    this.s.mail.unshift({ id: this.s.nextId++, from, subject, body, read: false, t: this.stamp(),...(attachments.length?{attachments:attachments.map(a=>({...a}))}:{}) });
    if (this.s.mail.length > 40) this.s.mail.length = 40;
  }
  unread() { return this.s.mail.filter(m => !m.read).length; }
  // Combined unread across the system inbox and the player's personal mailbox.
  // Keeps the terminal welcome, the status bar and the Mail badge in agreement.
  unreadInbox() { return this.unread() + (this.p.mail || []).filter(m => !m.read).length; }
}


// Mixins must never silently replace each other or native Game methods.
// Keeping ownership explicit prevents seemingly unrelated systems changing behavior.
export function installGameMethods(target, groups) {
  const owners = new Map(Reflect.ownKeys(target).map(key => [key, 'Game']));
  for (const [owner, methods] of groups) {
    for (const key of Reflect.ownKeys(methods)) {
      if (owners.has(key)) throw Error('Duplicate Game method '+String(key)+' in '+owner+' (already owned by '+owners.get(key)+')');
      owners.set(key, owner);
    }
    Object.defineProperties(target, Object.getOwnPropertyDescriptors(methods));
  }
  return owners;
}
installGameMethods(Game.prototype, [
  ['security',securityMethods], ['economy',economyMethods], ['lifecycle',lifecycleMethods],
  ['society',societyMethods], ['contracts',contractsMethods], ['finance',financeMethods],
  ['npc',npcMethods], ['commerce',commerceMethods], ['crypto',cryptoMethods],
  ['underground',undergroundMethods], ['defense',defenseMethods], ['compute',computeMethods],
  ['factions',factionMethods], ['operations',operationMethods], ['justice',justiceMethods],
  ['living',livingMethods], ['property',propertyMethods], ['credit',creditMethods], ['rig',rigMethods], ['resources',resourceMethods],
  ['audit',auditMethods], ['npc-activity',npcActivityMethods], ['traffic',trafficMethods],
  ['software',softwareMethods],
]);

export { parentOf };
