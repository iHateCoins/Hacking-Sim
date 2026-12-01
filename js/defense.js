// Personal infrastructure and defensive controls for the fictional GreyOS LAN.
// All devices, services, passwords and observations are simulated game state.
import { RNG, fakeHash } from './rng.js';
import * as D from './data.js';
import { baseFS } from './netgen.js';
import { getNode, put, file, clone } from './fs.js';
import { DAY } from './clock.js';

export const DEFENSE = {
  maxServers: 4, eventCap: 40, backupBytes: 64000,
  serverTypes: {
    mini: { name:'Home server', price:1200, capacity:1 },
    workstation: { name:'Compute server', price:3800, capacity:3 }
  }
};
const latest = () => D.LIB_VERSIONS.at(-1);
export const defenseMethods = {
  initDefense() {
    if(this.s.defense)return;
    const now=this.s.clock.min;
    const s=this.s.defense={firewall:true,monitor:true,autoPatch:false,isolated:false,devices:{},rules:{},events:[],seq:1,credentialSeq:0,backup:null,lastPatchDay:Math.floor(now/DAY),installedDay:Math.floor(now/DAY)};
    for(const m of this.homeNet.machines){
      s.devices[m.lan]={kind:m.isRouter?'router':m.lan===this.homeNet.machines[1].lan?'desktop':'mini',added:now,weak:m.users.some(u=>m.pw[u]==='toor')};
      // Preserve existing service definitions but start with no public rules.
    }
    this.syncHomeFirewall();
    this.defenseLog('info','Network Security installed. Unsolicited inbound traffic is blocked by default.');
    this.mail('GreyOS Security','Your personal network','Open Network & Security from the desktop. Your firewall and monitoring are enabled. You can audit, patch, rotate fictional credentials, create a local backup and add private servers. No additional purchase is required for basic protection.');
  },
  defenseLog(level,message){
    const d=this.s.defense;
    d.events.unshift({id:d.seq++,t:this.s.clock.min,level,message,read:level==='info'});
    if(d.events.length>DEFENSE.eventCap)d.events.length=DEFENSE.eventCap;
    if(level!=='info')this.recordEvent('security',1,message,false);
  },
  defenseUnread(){return this.s.defense.events.filter(e=>!e.read).length;},
  defenseRead(){for(const e of this.s.defense.events)e.read=true;},
  homeDevice(lan){return this.homeNet.machines.find(m=>m.lan===lan)||null;},
  syncHomeFirewall(){
    const d=this.s.defense,net=this.homeNet;
    // No external inbound access unless a specific public rule is configured.
    // Disabling the firewall exposes every active service (one per port).
    const forward={};
    if(!d.isolated){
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
    if(!['firewall','monitor','autoPatch','isolated'].includes(key)||typeof value!=='boolean')return {err:'Unknown setting.'};
    if(d[key]===value)return {ok:true};
    d[key]=value;
    if(key==='autoPatch'&&value)this.defensePatch();
    this.syncHomeFirewall();
    this.defenseLog('info',({firewall:'Firewall',monitor:'Monitoring',autoPatch:'Automatic updates',isolated:'Inbound isolation'})[key]+(value?' enabled.':' disabled.'));
    return {ok:true};
  },
  defenseService(lan,name,enabled){
    const m=this.homeDevice(lan),spec=D.SERVICES[name];
    if(!m||m.isRouter||!Object.prototype.hasOwnProperty.call(D.SERVICES,name)||typeof enabled!=='boolean')return {err:'Unknown device or service.'};
    const existing=m.services.find(s=>s.name===name);
    if(enabled&&!existing){
      const svc={name,port:spec.port,lib:spec.lib,ver:latest()};
      m.services.push(svc);put(m.fs,'/lib/'+svc.lib,file('library '+svc.lib+'\nversion '+svc.ver));
    }else if(!enabled&&existing){
      m.services=m.services.filter(s=>s!==existing);
      if(this.s.defense.rules[spec.port]===lan)delete this.s.defense.rules[spec.port];
    }
    this.syncHomeFirewall();
    this.defenseLog('info',m.host+': '+name+(enabled?' started.':' stopped.'));
    return {ok:true};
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
    return {ok:true};
  },
  defensePatch(){
    let count=0;
    for(const m of this.homeNet.machines){
      const libs=m.services.map(s=>({lib:s.lib,obj:s,key:'ver'}));
      libs.push({lib:m.isRouter?D.ROUTER_LIB:D.KERNEL_LIB,obj:m,key:m.isRouter?'routerVer':'kernelVer'});
      for(const l of libs)if(l.obj[l.key]!==latest()){
        l.obj[l.key]=latest();put(m.fs,'/lib/'+l.lib,file('library '+l.lib+'\nversion '+latest()));count++;
      }
    }
    this.s.defense.lastPatchDay=Math.floor(this.s.clock.min/DAY);
    this.defenseLog('info',count?count+' local libraries updated.':'All local libraries are current.');
    return {ok:true,count};
  },
  defenseRotate(lan){
    const m=this.homeDevice(lan),d=this.s.defense;
    if(!m)return {err:'Unknown device.'};
    const r=new RNG('defense-credential:'+this.s.seed+':'+lan+':'+(++d.credentialSeq));
    for(const user of m.users){
      const pw='grey-'+r.hex(16);
      m.pw[user]=pw;this.world.sim.pw[fakeHash(pw)]={pw,s:8};
    }
    const n=getNode(m.fs,'/etc/passwd');if(n)n.c=m.users.map(u=>u+':'+fakeHash(m.pw[u])).join('\n');
    d.devices[lan].weak=false;
    this.defenseLog('info','Local credentials rotated for '+m.host+'.');
    return {ok:true};
  },
  defenseBuyServer(kind){
    const spec=Object.prototype.hasOwnProperty.call(DEFENSE.serverTypes,kind)?DEFENSE.serverTypes[kind]:null,d=this.s.defense,net=this.homeNet;
    if(!spec)return {err:'Unknown server.'};
    if(net.machines.length-2>=DEFENSE.maxServers)return {err:'Personal network device limit reached.'};
    if(this.p.money<spec.price)return {err:'Insufficient checking funds.'};
    let i=3;while(this.homeDevice(net.lanBase+'.'+i))i++;
    const lan=net.lanBase+'.'+i,ssh=D.SERVICES.ssh,m={lan,isRouter:false,host:'grey-server-'+(i-2),users:['root',this.p.user],pw:{root:'toor',[this.p.user]:'toor'},services:[{name:'ssh',port:ssh.port,lib:ssh.lib,ver:latest()}],routerVer:null,kernelVer:latest(),active:true,personId:null,role:'personal-server'};
    m.fs=baseFS(m);
    this.spend(spec.price,'Personal infrastructure: '+spec.name);
    net.machines.push(m);d.devices[lan]={kind,added:this.s.clock.min,weak:true};
    this.defenseRotate(lan);this.syncHomeFirewall();
    this.defenseLog('info',spec.name+' installed at '+lan+' (private LAN only).');
    return {ok:true,lan};
  },
  defenseAudit(){
    const d=this.s.defense,net=this.homeNet;
    const exposed=Object.entries(net.fwd).map(([port,lan])=>{
      const m=this.homeDevice(lan),svc=m?.services.find(s=>s.port===Number(port));
      if(!m||!svc)return null;
      const vulns=this.vulns(svc.lib,svc.ver).length;
      return {port:Number(port),lan,host:m.host,name:svc.name,version:svc.ver,vulns,weak:m.users.some(u=>m.pw[u]==='toor')||!!d.devices[lan]?.weak};
    }).filter(Boolean);
    const stale=net.machines.reduce((n,m)=>n+m.services.filter(s=>s.ver!==latest()).length+((m.isRouter?m.routerVer:m.kernelVer)!==latest()?1:0),0);
    const weak=net.machines.filter(m=>m.users.some(u=>m.pw[u]==='toor')||d.devices[m.lan]?.weak).length;
    return {exposed,stale,weak,safe:exposed.length===0,monitor:d.monitor,backup:!!d.backup};
  },
  defenseExercise(){
    const d=this.s.defense,a=this.defenseAudit();
    // A harmless local exercise, not a live rival attack or a random loss.
    if(a.safe){this.defenseLog(d.monitor?'notice':'info','Security exercise: inbound probe blocked.');return {ok:true,message:'Blocked — no externally reachable services.'};}
    const weak=a.exposed.some(x=>x.weak||x.vulns>0);
    const msg=weak?'Exercise: exposed service has a simulated weakness. Close the public rule or harden the device.':'Exercise: public service reachable; no known weakness found.';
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
    if(!n){put(home.fs,path,clone(b.node));count=1;}
    else if(n.t!=='d')return {err:'Home path is not a directory.'};
    else{
      // Restore missing data only. Never overwrite current files or roll back
      // wallets, finances, progression, credentials or world state.
      const merge=(dst,old)=>{for(const [k,v] of Object.entries(old.c)){
        if(['__proto__','constructor','prototype'].includes(k))continue;
        if(!Object.prototype.hasOwnProperty.call(dst.c,k)){dst.c[k]=clone(v);count++;}
        else if(dst.c[k].t==='d'&&v.t==='d')merge(dst.c[k],v);
      }};
      merge(n,b.node);
    }
    this.defenseLog('info','Backup restore: '+count+' missing entries recovered.');return {ok:true,count};
  },
  defenseStep(){
    const d=this.s.defense,day=Math.floor(this.s.clock.min/DAY);
    if(d.autoPatch&&day>d.lastPatchDay)this.defensePatch();
  }
};
