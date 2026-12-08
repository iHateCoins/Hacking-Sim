// Personal infrastructure and defensive controls for the fictional Prestige OS LAN.
// All devices, services, passwords and observations are simulated game state.
import { RNG } from './rng.js';
import {replaceVirtualPasswords} from './credentials.js';
import * as D from './data.js';
import { baseFS } from './netgen.js';
import { installServicePackage,serviceHealth,serviceOperational,stagedService,removeStagedService,serviceMode,setServiceMode } from './software-state.js';
import { readLocalRelease } from './software-repository.js';
import {latestServiceVersion,availableServiceVersions} from './technology.js';
import { getNode, put, file, clone, stampTree, updateContent, markModified } from './fs.js';
import { DAY } from './clock.js';
import { reqMet } from './world.js';
import { UNDERGROUND, targetPreference } from './underground.js';
import {planRivalObjective,finishRivalObjective} from './rival-objectives.js';

export const DEFENSE = {
  maxServers: 4, eventCap: 40, backupBytes: 64000,
  reconSeconds: 120, intrusionSeconds: 120, incidentCap: 30, exposedTargetWeight: 6,
  serverTypes: {
    mini: { name:'Home server', price:1200, capacity:1 },
    workstation: { name:'Compute server', price:3800, capacity:3 },
    rack: { name:'Rack compute node',price:7200,capacity:6,watts:1000 }
  }
};
const latest = () => D.LIB_VERSIONS.at(-1);
export const defenseMethods = {
  initDefense() {
    if(this.s.defense){
      const d=this.s.defense;
      d.autoContain ??= false; d.operation ??= null; d.incidents ??= [];
      d.nextTargetDay ??= Math.floor(this.s.clock.min/DAY)+UNDERGROUND.graceDays;
      d.stats ??= {attempts:0,blocked:0,compromises:0};
      d.quarantine ??= {};
      d.policies ??= {}; d.observations ??= []; d.observationSeq ??= 1;
      this.syncHomeFirewall();
      return;
    }
    const now=this.s.clock.min;
    const s=this.s.defense={firewall:true,monitor:true,autoPatch:false,isolated:false,devices:{},rules:{},events:[],seq:1,credentialSeq:0,backup:null,lastPatchDay:Math.floor(now/DAY),installedDay:Math.floor(now/DAY),autoContain:false,operation:null,incidents:[],quarantine:{},nextTargetDay:Math.floor(now/DAY)+UNDERGROUND.graceDays,stats:{attempts:0,blocked:0,compromises:0},policies:{},observations:[],observationSeq:1};
    for(const m of this.homeNet.machines){
      s.devices[m.lan]={kind:m.isRouter?'router':m.lan===this.homeNet.machines[1].lan?'desktop':'mini',added:now,weak:m.users.some(u=>m.pw[u]==='toor')};
      // Preserve existing service definitions but start with no public rules.
    }
    this.syncHomeFirewall();
    this.defenseLog('info','Network Security installed. Unsolicited inbound traffic is blocked by default.');
    this.mail('Prestige OS Security','Your personal network','Open Network & Security from the desktop. Your firewall and monitoring are enabled. You can audit, patch, rotate credentials, create a local backup and add private servers. No additional purchase is required for basic protection.');
  },
  defenseLog(level,message){
    const d=this.s.defense;
    d.events.unshift({id:d.seq++,t:this.s.clock.min,level,message,read:level==='info'});
    if(d.events.length>DEFENSE.eventCap)d.events.length=DEFENSE.eventCap;
    if(level!=='info')this.recordEvent('security',1,message,false);
  },
  // Owned-network observations are recorded only at actual detection or
  // discovered damage. No actor/alias, secret or unseen stage is projected.
  defenseObserve(op,stage,outcome=null){
    const d=this.s.defense;if(!op||(!op.detected&&outcome!=='compromised'))return;
    const rows=d.observations??=[];
    if(rows.some(e=>e.operation===op.id&&e.stage===stage))return;
    const m=this.homeDevice(op.lan);
    rows.unshift({id:d.observationSeq=(d.observationSeq||0)+1,operation:op.id,minute:this.clock.min,lan:op.lan,host:m?.host||op.lan,port:op.port,stage,outcome});
    if(rows.length>120)rows.length=120;
  },
  defenseIncidentView(){
    return (this.s.defense.observations||[]).map(e=>({...e}));
  },
  defensePolicy(lan,value){
    const d=this.s.defense,m=this.homeDevice(lan);
    if(!m||m.isRouter||!['inherit','observe','contain'].includes(value))return {err:'Unknown owned device or policy.'};
    const policies=d.policies??={};
    if(value==='inherit')delete policies[lan];else policies[lan]=value;
    this.defenseLog('info',m.host+': response policy '+value+'.');
    this.defenseRecheck();return {ok:true};
  },
  defenseAutoContain(lan){
    const d=this.s.defense,policy=d.policies?.[lan]||'inherit';
    return !!d.monitor&&(policy==='contain'||policy==='inherit'&&d.autoContain);
  },
  defenseUnread(){return this.s.defense.events.filter(e=>!e.read).length;},
  defenseRead(){for(const e of this.s.defense.events)e.read=true;},
  homeDevice(lan){return this.homeNet.machines.find(m=>m.lan===lan)||null;},
  syncHomeFirewall(){
    const d=this.s.defense,net=this.homeNet;
    // No external inbound access unless a specific public rule is configured.
    // Disabling the firewall exposes every active service (one per port).
    const forward={};
    if(!d.isolated&&this.livingWired()){
      for(const [port,lan] of Object.entries(d.rules)){
        const m=this.homeDevice(lan);
        if(m?.active&&m.services.some(s=>s.port===Number(port)))forward[port]=lan;
      }
      if(!d.firewall)for(const m of net.machines)if(m.active&&!m.isRouter)for(const s of m.services)if(!forward[s.port])forward[s.port]=m.lan;
    }
    net.fwd=forward;
  },
  defenseSet(key,value){
    const d=this.s.defense;
    if(!['firewall','monitor','autoPatch','isolated','autoContain'].includes(key)||typeof value!=='boolean')return {err:'Unknown setting.'};
    if(d[key]===value)return {ok:true};
    d[key]=value;
    if(key==='autoPatch'&&value)this.defensePatch();
    this.syncHomeFirewall();
    this.defenseLog('info',({firewall:'Firewall',monitor:'Monitoring',autoPatch:'Automatic updates',isolated:'Inbound isolation',autoContain:'Automatic containment'})[key]+(value?' enabled.':' disabled.'));
    this.defenseRecheck();
    return {ok:true};
  },
  defenseService(lan,name,enabled){
    const m=this.homeDevice(lan),spec=D.SERVICES[name];
    if(!m||m.isRouter||!Object.prototype.hasOwnProperty.call(D.SERVICES,name)||typeof enabled!=='boolean')return {err:'Unknown device or service.'};
    const existing=m.services.find(s=>s.name===name);
    const quarantine=this.s.defense.quarantine[lan+':'+spec.port];
    if(enabled&&quarantine)return {err:quarantine.method==='credentials'?'Rotate this device’s credentials before restarting the quarantined service.':'Patch all devices before restarting the quarantined service.'};
    if(enabled&&!existing){
      const staged=stagedService(m,name),svc=staged||{name,port:spec.port,lib:spec.lib,ver:latestServiceVersion(this,name)};
      if(staged&&serviceHealth(m,staged).state==='Unavailable')return {err:'Installed package is invalid. Repair it from the archive first.'};
      if(!staged&&!installServicePackage(m,svc,this.clock.min))return {err:'Package installation failed: check the virtual filesystem.'};
      m.services.push(svc);
    }else if(enabled&&existing&&serviceHealth(m,existing).state==='Unavailable')return {err:'Package is not operational. Repair the installed package first.'};
    else if(!enabled&&existing){
      m.services=m.services.filter(s=>s!==existing);
      if(this.s.defense.rules[spec.port]===lan)delete this.s.defense.rules[spec.port];
    }
    this.syncHomeFirewall();
    if(enabled!==!!existing)this.log?.(m,'[system] Service '+name+(enabled?' started':' stopped'));
    this.defenseLog('info',m.host+': '+name+(enabled?' started.':' stopped.'));
    this.defenseRecheck();
    return {ok:true};
  },
  defenseConfigureService(lan,name,mode){
    const m=this.homeDevice(lan),svc=m?.services.find(s=>s.name===name)|| (m?stagedService(m,name):null);
    if(this.s.busted||!m||m.isRouter||!svc||!['ready','maintenance'].includes(mode))return {err:'Choose an installed service on owned infrastructure.'};
    if(mode==='ready'&&this.s.defense.quarantine[lan+':'+svc.port])return {err:'Resolve the security quarantine first.'};
    const oldMode=serviceMode(m,name);
    if(!setServiceMode(m,name,mode,this.clock.min))return {err:'Settings file could not be saved.'};
    if(oldMode!==mode)this.log?.(m,'[system] Service '+name+' configured · '+mode);
    this.defenseLog('info',m.host+': '+name+' settings updated.');
    this.defenseRecheck();
    return {ok:true,message:mode==='maintenance'?'Maintenance mode enabled.':'Normal operation selected.'};
  },
  defenseInstallArchive(lan,path){
    const m=this.homeDevice(lan),r=readLocalRelease(this,path);
    if(this.s.busted||!m||m.isRouter||!r)return {err:'Choose a valid downloaded release and an owned computer.'};
    if(m.services.some(s=>s.name===r.name))return {err:'Stop the installed service before replacing its package.'};
    if(this.s.defense.quarantine[lan+':'+r.spec.port])return {err:'Resolve the security quarantine first.'};
    if(!installServicePackage(m,r.spec,this.clock.min))return {err:'Package installation blocked by a filesystem conflict.'};
    this.log?.(m,'[system] Package installed · '+r.name+' '+r.version+' (stopped)');
    this.defenseLog('info',m.host+': '+r.name+' '+r.version+' installed (stopped).');
    return {ok:true,message:'Installed '+r.name+' '+r.version+'; service remains stopped.'};
  },
  defenseRemoveArchive(lan,name){
    const m=this.homeDevice(lan);
    if(this.s.busted||!m||m.isRouter||!removeStagedService(m,name))return {err:'Stop the service and select a valid installed package.'};
    this.log?.(m,'[system] Package removed · '+name);
    this.defenseLog('info',m.host+': '+name+' package removed.');
    return {ok:true,message:'Stopped package removed.'};
  },
  defenseRepairService(lan,name){
    const m=this.homeDevice(lan),svc=m?.services.find(s=>s.name===name);
    if(this.s.busted||!m||m.isRouter||!svc)return {err:'Choose an installed service on owned infrastructure.'};
    if(this.s.defense.quarantine[lan+':'+svc.port])return {err:'Resolve the security quarantine first.'};
    if(!installServicePackage(m,svc,this.clock.min))return {err:'Repair blocked by a conflicting virtual filesystem entry.'};
    this.log?.(m,'[system] Package repaired · '+name);
    this.defenseLog('info',m.host+': '+name+' package repaired.');
    this.defenseRecheck();
    return {ok:true,message:'Package repaired. Public network rules unchanged.'};
  },
  defenseRule(lan,port,enabled){
    const m=this.homeDevice(lan),d=this.s.defense;
    port=Number(port);
    if(!m||!Number.isInteger(port)||!m.services.some(s=>s.port===port)||typeof enabled!=='boolean')return {err:'Start the service first.'};
    if(enabled&&d.rules[port]&&d.rules[port]!==lan)return {err:'That public port is already assigned to another device.'};
    if(enabled)d.rules[port]=lan;
    else if(d.rules[port]===lan)delete d.rules[port];
    this.syncHomeFirewall();
    this.defenseLog('info','Public rule '+port+(enabled?' opened for '+m.host+'.':' removed.'));
    this.defenseRecheck();
    return {ok:true};
  },
  defensePatch(){
    let count=0;
    for(const m of this.homeNet.machines){
      // Stopped packages are installed software too; explicit patching updates
      // them without starting a service or changing public forwarding.
      if(!m.isRouter)for(const name of Object.keys(D.SERVICES)){
        if(m.services.some(s=>s.name===name))continue;
        const staged=stagedService(m,name);
        const version=latestServiceVersion(this,name);
        if(staged&&staged.ver!==version&&installServicePackage(m,{...staged,ver:version},this.clock.min))count++;
      }
      const libs=m.services.map(s=>({lib:s.lib,obj:s,key:'ver'}));
      libs.push({lib:m.isRouter?D.ROUTER_LIB:D.KERNEL_LIB,obj:m,key:m.isRouter?'routerVer':'kernelVer'});
      for(const l of libs){const version=l.key==='ver'?latestServiceVersion(this,l.obj.name):latest();if(l.obj[l.key]===version)continue;
        if(l.key==='ver'){
          if(!installServicePackage(m,{...l.obj,ver:version},this.clock.min))continue;
          l.obj.ver=version;
        }else{l.obj[l.key]=version;put(m.fs,'/lib/'+l.lib,file('library '+l.lib+'\nversion '+version),this.clock.min);}
        count++;
      }
    }
    for(const [key,q] of Object.entries(this.s.defense.quarantine))if(q.method==='software')delete this.s.defense.quarantine[key];
    this.s.defense.lastPatchDay=Math.floor(this.s.clock.min/DAY);
    this.defenseLog('info',count?count+' local libraries updated.':'All local libraries are current.');
    this.defenseRecheck();
    return {ok:true,count};
  },
  defenseRotate(lan){
    const m=this.homeDevice(lan),d=this.s.defense;
    if(!m)return {err:'Unknown device.'};
    const r=new RNG('defense-credential:'+this.s.seed+':'+lan+':'+(++d.credentialSeq));
    const next=Object.fromEntries(m.users.map(user=>[user,'grey-'+r.hex(16)]));
    if(!replaceVirtualPasswords(this,m,next))return {err:'Virtual authentication record unavailable or invalid.'};
    this.log?.(m,'[system] Device credentials rotated');
    d.devices[lan].weak=false;
    for(const [key,q] of Object.entries(d.quarantine))if(q.lan===lan&&q.method==='credentials')delete d.quarantine[key];
    this.defenseLog('info','Local credentials rotated for '+m.host+'.');
    this.defenseRecheck();
    return {ok:true};
  },
  infrastructureSlots(){const l=this.s.living;return l.owned?.servers??Math.min(DEFENSE.maxServers,({street:0,garage:0,studio:0,apartment:2,house:4,legacy:4})[l.housing]??0);},
  infrastructureRackSlots(){return (this.s.living.owned?.racks||0)*8;},
  infrastructureRackUsed(){return Object.values(this.s.defense.devices).filter(x=>x.kind==='rack').length;},
  infrastructureBuyRack(){const o=this.s.living.owned;if(!o||!this.livingFullInternet()||this.s.busted)return {err:'Property ownership and connectivity required.'};if(this.infrastructureRackSlots()>=o.servers)return {err:'No rack floor space available.'};if(!this.spend(1800,'Server rack installation'))return {err:'Insufficient funds.'};o.racks=(o.racks||0)+1;this.s.living.revision++;return {ok:true,message:'Eight-slot server rack installed.'};},
  infrastructureSellRack(){const o=this.s.living.owned;if(!o?.racks||this.s.busted||!this.livingFullInternet()||this.infrastructureRackUsed()>(o.racks-1)*8)return {err:'Empty a rack before selling it.'};if(!this.earn(810,'Used server rack buyback'))return {err:'Buyback unavailable.'};o.racks--;this.s.living.revision++;return {ok:true,message:'Rack sold.'};},
  infrastructureCanAdd(kind,watts){const l=this.s.living,limits=this.livingRentalLimits?.()||l.owned;
    if(!this.livingWired()||this.homeNet.machines.length-2>=this.infrastructureSlots())return false;
    if(kind==='rack'&&(!l.owned||this.infrastructureRackUsed()>=this.infrastructureRackSlots()))return false;
    if(kind==='workstation'&&limits?.largeServers===false)return false;
    return !limits||this.livingEquipmentWatts()+watts<=limits.power;
  },
  infrastructureMachine(kind){
    const d=this.s.defense,net=this.homeNet;let i=3;while(this.homeDevice(net.lanBase+'.'+i))i++;
    const lan=net.lanBase+'.'+i,ssh=D.SERVICES.ssh,m={lan,isRouter:false,host:(kind==='custom'?'prestige-desktop-':'prestige-server-')+(i-2),users:['root',this.p.user],pw:{root:'toor',[this.p.user]:'toor'},services:[{name:'ssh',port:ssh.port,lib:ssh.lib,ver:latestServiceVersion(this,'ssh')}],routerVer:null,kernelVer:latest(),active:true,personId:null,role:kind==='custom'?'personal-desktop':'personal-server'};
    m.fs=stampTree(baseFS(m),this.clock.min);net.machines.push(m);d.devices[lan]={kind,added:this.s.clock.min,weak:true};this.defenseRotate(lan);this.syncHomeFirewall();if(this.s.compute)this.computeReconcile();return m;
  },
  defenseBuyServer(kind){
    const spec=Object.hasOwn(DEFENSE.serverTypes,kind)?DEFENSE.serverTypes[kind]:null;
    if(!spec||this.s.busted)return {err:'Unknown or unavailable server.'};
    if(!this.infrastructureCanAdd(kind,spec.watts??(kind==='workstation'?650:250)))return {err:'Insufficient property space, power, rack capacity or wired connectivity.'};
    if(!this.spend(spec.price,'Personal infrastructure: '+spec.name))return {err:'Insufficient checking funds.'};
    const m=this.infrastructureMachine(kind);this.defenseLog('info',spec.name+' installed at '+m.lan+' (private LAN only).');return {ok:true,lan:m.lan};
  },
  infrastructurePower(lan,on){
    const m=this.homeDevice(lan);if(!m||this.homeNet.machines.indexOf(m)<2||typeof on!=='boolean')return {err:'Choose an additional computer.'};
    const wasPowered=m.active!==false;
    m.manualOff=!on;m.active=on&&this.livingWired()&&!this.s.living.utility?.suspended;
    if(wasPowered!==m.active)this.log?.(m,'[system] Device '+(m.active?'powered on':'powered off'));
    if(!m.active){this.computeStop(lan,true);for(const sh of this.shells||[])if(sh.sessions.some(s=>s.m===m)){sh.disconnectAll();sh.onPromptChange?.();}}
    this.syncHomeFirewall();this.defenseRecheck();this.s.living.revision++;return {ok:true,message:m.active?'Device powered on.':on?'Device will start when services return.':'Device powered off.'};
  },
  infrastructureRemove(lan){
    const m=this.homeDevice(lan),d=this.s.defense,net=this.homeNet;if(!m||net.machines.indexOf(m)<2)return {err:'Choose an additional device.'};
    for(const sh of this.shells||[])if(sh.sessions.some(s=>s.m===m)){sh.disconnectAll();sh.onPromptChange?.();}
    if(this.s.compute?.devices[lan]?.run)this.computeStop(lan,true);
    if(this.s.compute){delete this.s.compute.devices[lan];this.s.compute.revision++;}
    delete d.devices[lan];for(const [port,addr] of Object.entries(d.rules))if(addr===lan)delete d.rules[port];
    for(const [key,q] of Object.entries(d.quarantine))if(q.lan===lan)delete d.quarantine[key];
    if(this.s.defense.policies)delete this.s.defense.policies[lan];
    net.machines.splice(net.machines.indexOf(m),1);this.syncHomeFirewall();this.defenseRecheck();return {ok:true};
  },
  defenseRemoveServer(lan,sell=true){
    const kind=this.s.defense.devices[lan]?.kind;if(kind==='custom')return this.rigExtraRemove(lan,sell);
    const spec=DEFENSE.serverTypes[kind];if(!spec||!this.homeDevice(lan))return {err:'Choose an owned server.'};
    if(sell&&(this.s.busted||!this.livingOnline()))return {err:'Connect to sell equipment.'};
    const condition=this.s.compute?.devices[lan]?.condition??10000,amount=sell?Math.floor(spec.price*.45*condition/10000):0;
    if(amount&&!this.earn(amount,'Used server buyback'))return {err:'Buyback unavailable.'};
    const result=this.infrastructureRemove(lan);if(result.ok)this.defenseLog('info',sell?'Server sold for $'+amount+'.':'Server removed.');return {...result,amount};
  },
  defenseAudit(){
    const d=this.s.defense,net=this.homeNet;
    const exposed=Object.entries(net.fwd).map(([port,lan])=>{
      const m=this.homeDevice(lan),svc=m?.services.find(s=>s.port===Number(port));
      if(!m||!svc||!this.devicePowered(net,m)||!serviceOperational(m,svc)||!this.devicePowered(net,net.machines[0]))return null;
      const vulns=this.vulns(svc.lib,svc.ver).length;
      return {port:Number(port),lan,host:m.host,name:svc.name,version:svc.ver,vulns,weak:m.users.some(u=>m.pw[u]==='toor')||!!d.devices[lan]?.weak};
    }).filter(Boolean);
    const stale=net.machines.reduce((n,m)=>n+m.services.filter(s=>s.ver!==latestServiceVersion(this,s.name)).length+((m.isRouter?m.routerVer:m.kernelVer)!==latest()?1:0),0);
    const weak=net.machines.filter(m=>m.users.some(u=>m.pw[u]==='toor')||d.devices[m.lan]?.weak).length;
    return {exposed,stale,weak,safe:exposed.length===0,monitor:d.monitor,backup:!!d.backup};
  },
  defenseExercise(){
    const d=this.s.defense,a=this.defenseAudit();
    // A harmless local exercise, not a live rival attack or a random loss.
    if(a.safe){this.defenseLog(d.monitor?'notice':'info','Security exercise: inbound probe blocked.');return {ok:true,message:'Blocked — no externally reachable services.'};}
    const weak=a.exposed.some(x=>x.weak||x.vulns>0);
    const msg=weak?'Exercise: exposed service has a weakness. Close the public rule or harden the device.':'Exercise: public service reachable; no known weakness found.';
    this.defenseLog(d.monitor?'notice':'info',msg);
    return {ok:true,message:msg};
  },
  defenseBackup(){
    const home=this.homeNet.machines[1],path='/home/'+this.p.user,n=getNode(home.fs,path);
    if(!n||n.t!=='d')return {err:'Home folder missing.'};
    const raw=JSON.stringify(n);
    if(raw.length>DEFENSE.backupBytes)return {err:'Home folder exceeds the local backup limit.'};
    this.s.defense.backup={t:this.s.clock.min,node:JSON.parse(raw),size:raw.length};
    this.defenseLog('info','Private home-folder backup created.');return {ok:true};
  },
  defenseRestore(){
    const b=this.s.defense.backup,home=this.homeNet.machines[1],path='/home/'+this.p.user;
    if(!b)return {err:'No backup available.'};
    let n=getNode(home.fs,path),count=0;
    if(!n){put(home.fs,path,clone(b.node),this.clock.min);count=1;}
    else if(n.t!=='d')return {err:'Home path is not a directory.'};
    else{
      // Restore missing data only. Never overwrite current files or roll back
      // wallets, finances, progression, credentials or world state.
      const merge=(dst,old)=>{for(const [k,v] of Object.entries(old.c)){
        if(['__proto__','constructor','prototype'].includes(k))continue;
        if(!Object.prototype.hasOwnProperty.call(dst.c,k)){dst.c[k]=clone(v);markModified(dst,this.clock.min);count++;}
        else if(dst.c[k].t==='d'&&v.t==='d')merge(dst.c[k],v);
      }};
      merge(n,b.node);
    }
    this.defenseLog('info','Backup restore: '+count+' missing entries recovered.');return {ok:true,count};
  },
  // Rival operations are abstract game events, never real network activity.
  // A known, reachable fictional weakness is required at every stage.
  defenseWeaknesses(h){
    const out=[];
    for(const x of this.defenseAudit().exposed){
      const m=this.homeDevice(x.lan),svc=m?.services.find(s=>s.port===x.port);
      if(!m||!svc)continue;
      if(svc.name==='ssh'&&x.weak)out.push({lan:x.lan,port:x.port,method:'credentials',version:svc.ver});
      // Rivals know older simulated releases only; current versions block
      // these known methods outright, regardless of rival tier.
      if((svc.ver!==latestServiceVersion(this,svc.name)||svc.ver==='3.1.0')&&availableServiceVersions(this,svc.name).includes(svc.ver)&&this.vulns(svc.lib,svc.ver).some(v=>v.level!=='guest'&&v.reqs.every(q=>reqMet(q,this.homeNet,m))))out.push({lan:x.lan,port:x.port,method:'software',version:svc.ver});
    }
    return out;
  },
  defenseTargetScore(h,day){
    const d=this.s.defense,u=this.s.underground;
    if(!UNDERGROUND.playerAttacks||!d||this.s.busted||d.operation||day<d.nextTargetDay||day<d.installedDay+UNDERGROUND.graceDays||day<u.createdDay+UNDERGROUND.graceDays||day<h.nextOperationDay)return 0;
    const gaps=this.defenseWeaknesses(h);
    if(!gaps.length)return 0;
    const capability=this.playerCapability(),pref=targetPreference(this.hackerCapability(h),capability);
    // Vulnerable player devices are salient but still compete with dozens
    // of alternate targets. Wealth cannot override capability preference.
    const value=0.7+Math.min(0.6,Math.max(0,this.p.money+this.p.savings)/50000);
    return pref*value*(0.7+0.3*h.risk)*DEFENSE.exposedTargetWeight*this.factionPlayerWeight(h);
  },
  defenseStartOperation(h,day,r){
    if(!this.defenseTargetScore(h,day))return false;
    const d=this.s.defense,weak=r.pick(this.defenseWeaknesses(h));
    const objective=planRivalObjective(this,h,{net:this.homeNet},day,'active');
    d.operation={id:d.seq++,actor:h.id,...(objective?{objectiveId:objective.id}:{}),day,stage:'recon',remaining:DEFENSE.reconSeconds,detected:!!d.monitor,...weak};
    d.stats.attempts++;
    if(d.monitor)this.trafficRecord?.({lan:weak.lan,app:'Network Security',peer:'Unknown peer',direction:'in',kind:'Observed inbound activity'});
    d.nextTargetDay=day+r.int(...UNDERGROUND.playerCooldown);
    h.nextOperationDay=day+r.int(...UNDERGROUND.actorCooldown);h.lastOperationDay=day;h.attempts++;
    if(d.monitor)this.defenseObserve(d.operation,'recon');
    if(d.monitor)this.defenseAlert('notice','Unusual inbound activity at '+this.homeDevice(weak.lan).host+'. Open Network & Security to investigate.');
    this.defenseRecheck();
    return true;
  },
  defenseAlert(level,message){
    this.defenseLog(level,message);
    this.mail('Prestige OS Security',level==='critical'?'Security incident':'Network security alert',message);
    this.onMessage('SECURITY: '+message,level==='critical'?'err':'warn');
  },
  defenseStillWeak(op){
    const h=this.s.underground.actors[op.actor];
    return !!h&&this.defenseWeaknesses(h).some(x=>x.lan===op.lan&&x.port===op.port&&x.method===op.method&&x.version===op.version);
  },
  defenseFinish(outcome,detail){
    const d=this.s.defense,op=d.operation;if(!op)return;
    const h=this.s.underground.actors[op.actor],day=Math.floor(this.s.clock.min/DAY);
    const r=new RNG('contain-cooldown:'+this.s.seed+':'+op.id);
    this.defenseObserve(op,'resolved',outcome);
    d.operation=null;
    if(h?.objective?.id===op.objectiveId)finishRivalObjective(h,day,outcome);
    d.nextTargetDay=Math.max(d.nextTargetDay,day+r.int(...UNDERGROUND.playerCooldown));
    if(outcome==='compromised'){d.stats.compromises++;if(h){h.successes++;h.reputation=Math.min(100,h.reputation+1);}}
    else d.stats.blocked++;
    d.incidents.unshift({id:op.id,t:this.s.clock.min,day:op.day,outcome,detail,detected:op.detected||outcome==='compromised'});
    if(d.incidents.length>DEFENSE.incidentCap)d.incidents.length=DEFENSE.incidentCap;
    const u=this.s.underground;
    u.operations.unshift({day:op.day,actor:op.actor,target:this.p.ip,targetAlias:u.player.alias||null,success:outcome==='compromised',noticed:op.detected||outcome==='compromised'});
    if(u.operations.length>UNDERGROUND.operationCap)u.operations.length=UNDERGROUND.operationCap;
    this.factionIncident(outcome,op);
    if(outcome==='compromised')this.defenseAlert('critical',detail);
    else if(op.detected||d.monitor)this.defenseAlert('notice','Inbound operation stopped. '+detail);
  },
  defenseRecheck(){
    const d=this.s.defense,op=d?.operation;if(!op)return;
    if(!this.defenseStillWeak(op)){this.defenseFinish('blocked','The original weakness is no longer reachable.');return;}
    if(d.monitor&&!op.detected){op.detected=true;this.defenseObserve(op,op.stage);this.trafficRecord?.({lan:op.lan,app:'Network Security',peer:'Unknown peer',direction:'in',kind:'Observed inbound activity'});this.defenseAlert('notice','Monitoring detected suspicious inbound activity.');}
    if(this.defenseAutoContain(op.lan)&&op.detected){
      // Isolate only the affected service; leave other forwards and local
      // sessions working. Stop the service if firewall is disabled as well.
      const m=this.homeDevice(op.lan),svc=m.services.find(s=>s.port===op.port);
      if(d.rules[op.port]===op.lan)delete d.rules[op.port];
      if(!d.firewall)m.services=m.services.filter(s=>s!==svc);
      this.syncHomeFirewall();
      this.defenseFinish('blocked','Automatic containment closed the affected public service.');
    }
  },
  defenseContain(){
    const d=this.s.defense;
    if(!d.operation||!d.operation.detected)return {err:'No detected operation to contain.'};
    d.isolated=true;this.syncHomeFirewall();this.defenseRecheck();
    return {ok:true,message:'Inbound access isolated; operation stopped.'};
  },
  defenseResolve(){
    const d=this.s.defense,op=d.operation;if(!op)return;
    if(!this.defenseStillWeak(op)){this.defenseFinish('blocked','The affected service is no longer vulnerable.');return;}
    const h=this.s.underground.actors[op.actor],m=this.homeDevice(op.lan);
    const r=new RNG('intrusion-outcome:'+this.s.seed+':'+op.id);
    const gap=this.hackerCapability(h)-this.playerCapability();
    // A weaker rival can succeed only through the identified weakness.
    const chance=Math.max(.12,Math.min(.65,.35+gap*.035+(op.method==='credentials'?.12:0)));
    if(!r.chance(chance)){this.defenseFinish('failed','The rival abandoned the attempt without compromise.');return;}
    // Bounded, recoverable consequences tied to the compromised device.
    // No arbitrary bank/wallet debit, no permanent hardware loss.
    const service=m.services.find(s=>s.port===op.port);
    const result=service.name.toUpperCase()+' on '+m.host+' was disrupted and quarantined. '+(op.method==='credentials'?'Rotate device credentials':'Patch local libraries')+' before restarting it privately.';
    d.quarantine[op.lan+':'+op.port]={lan:op.lan,port:op.port,method:op.method};
    m.services=m.services.filter(s=>s!==service);
    if(d.rules[op.port]===op.lan)delete d.rules[op.port];
    this.syncHomeFirewall();
    d.devices[m.lan].lastIncident=this.s.clock.min;
    this.computeInterrupt(op.lan);
    this.defenseFinish('compromised',result);
  },
  defenseTick(dt){
    const d=this.s.defense;if(!d?.operation||this.s.busted)return;
    this.defenseRecheck();
    const op=d.operation;if(!op)return;
    // Real active-play seconds, independent of simulation acceleration.
    // Cap suspended-tab catchup so a player gets a genuine response window.
    op.remaining-=Math.max(0,Math.min(1,dt));
    if(op.remaining>0)return;
    if(op.stage==='recon'){
      op.stage='intrusion';op.remaining=DEFENSE.intrusionSeconds;
      if(d.monitor){op.detected=true;this.defenseObserve(op,'intrusion');this.defenseAlert('notice','Attempted intrusion at '+this.homeDevice(op.lan).host+'. Contain the service or correct its weakness.');}
      this.defenseRecheck();
    }else this.defenseResolve();
  },
  defenseStep(){
    const d=this.s.defense,day=Math.floor(this.s.clock.min/DAY);
    if(d.autoPatch&&day>d.lastPatchDay)this.defensePatch();
  }
};
