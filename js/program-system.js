// Bounded Prestige OS adapter: local operations, owned-device views and existing-session metadata only. No host APIs.
import {normalize,parentOf} from './fs.js';
import {sessionLive,readSessionNode,sessionMetadata,createSessionNode,writeSessionFile,copySessionNode,canModifyNode} from './file-access.js';
import {createExecutionContext} from './program-context.js';
import {SYSTEM_INSTRUCTIONS} from './program-library.js';
import {observationView} from './program-observations.js';
const ok=value=>({ok:true,value,error:null});
const err=error=>({ok:false,value:null,error});
const position=n=>Number.isSafeInteger(n)&&n>=1;
const safePath=p=>typeof p==='string'&&p.length>0&&p.length<=512&&!/[\x00-\x1f]/.test(p);
const REMOTE_OPERATIONS=new Set(['identity','cwd','cd','ls','stat','cat','mkdir','create','write','exists','append','copy','move','resources','installed','clock','numericStats']);
export function makeProgramSystem(g,{timed=false,context=createExecutionContext(g)}={}){
 const s=context.session;
 const resolve=p=>normalize(p,context.cwd,s.user==='root'?'/root':'/home/'+s.user);
 const handles=new Map(),issued=new WeakMap();let seq=0;
 const live=remote=>!!remote&&!remote.local&&!remote.m.isRouter&&g.livingOnline()&&sessionLive(g,remote)&&g.devicePowered(remote.net,remote.m)&&[...g.shells].some(sh=>sh.sess===remote);
 const handle=remote=>{if(!issued.has(remote)){const key='session-'+ ++seq;issued.set(remote,key);handles.set(key,remote);}return issued.get(remote);};
 const describe=remote=>({handle:handle(remote),host:remote.m.host,user:remote.user,kind:remote.kind,folder:remote.cwd,owned:remote.net===g.homeNet});
 const page=(all,first,size=24)=>{const offset=first-1,items=all.slice(offset,offset+size);return {items,total:all.length,next:offset+items.length<all.length?offset+items.length+1:null};};
 return Object.freeze({execute(id,args){
  if(!context.available())return err(s.local?'Local computer unavailable.':'Execution session unavailable.');
  if(!Object.hasOwn(SYSTEM_INSTRUCTIONS,id)||!Array.isArray(args)||args.length!==SYSTEM_INSTRUCTIONS[id].args.length)return err('Unknown system instruction or incorrect arguments.');
  if(!s.local&&!REMOTE_OPERATIONS.has(id))return err('Instruction unavailable in this execution context.');
  if(id==='identity')return ok(context.describe());
  if(id==='cwd')return ok(context.describe().folder);
  if(id==='resources'){
   const q=s.local?g.resourceSnapshot(s.m.lan,false):g.remoteResourceSnapshot(s);if(!q)return err('Resource information unavailable.');
   return ok({host:q.hardware.host,cpu:q.cpu,gpu:q.gpu,ramUsed:q.ram,ramTotal:q.hardware.ram,condition:Math.round(q.hardware.condition*100),networkUsed:q.net??null,networkCapacity:q.netCapacity??null,storage:q.storage??null});
  }
  if(id==='connection'){
   const a=g.livingAttachment();return ok({online:!!a,name:a?.name||null,link:a?.link||'offline',publicIp:a?.publicIp||null,lan:a?.lan||null,gateway:a?.gateway||null});
  }
  if(id==='devices')return ok({items:g.homeNet.machines.map(m=>({address:m.lan,host:m.host,type:m.isRouter?'router':m===s.m?'primary':'server',active:g.devicePowered(s.net,m)}))});
  if(id==='installed'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   const all=g.softwareInventory(s.net,s.m).map(x=>({name:x.name,kind:x.kind,active:x.active??null})),offset=args[0]-1,items=all.slice(offset,offset+24);
   return ok({items,total:all.length,next:offset+items.length<all.length?offset+items.length+1:null});
  }
  if(id==='securityStatus'){const d=g.s.defense;return ok({firewall:!!d.firewall,monitor:!!d.monitor,autoPatch:!!d.autoPatch,isolated:!!d.isolated,autoContain:!!d.autoContain,unread:g.defenseUnread()});}
  if(['deviceResources','processes','computeStatus'].includes(id)){
   const address=args[0];if(typeof address!=='string'||address.length>64)return err('Expected an owned device address.');
   const m=address===''?s.m:g.homeDevice(address);
   if(!m||m.isRouter)return err('Owned computer unavailable.');
   if(id==='computeStatus'){
    const d=g.s.compute.devices[m.lan];if(!d)return err('Compute status unavailable.');
    return ok({active:!!d.run,mode:d.run?.mode??null,capacity:d.run?.capacity??0,condition:Math.round(d.condition/100),cycles:d.cycles,repeat:!!d.repeat});
   }
   const q=g.resourceSnapshot(m.lan,false);if(!q)return err('Resource information unavailable.');
   if(id==='deviceResources')return ok({host:q.hardware.host,active:q.hardware.active,cpu:q.cpu,gpu:q.gpu,ramUsed:q.ram,ramTotal:q.hardware.ram,condition:Math.round(q.hardware.condition*100),storage:q.storage});
   if(!position(args[1]))return err('First item must be a positive integer.');
   const offset=args[1]-1,items=q.rows.slice(offset,offset+24).map(r=>({name:r.name,ram:r.ram,cpu:r.cpuPct,gpu:r.gpuPct,mbps:r.mbps}));
   return ok({items,total:q.rows.length,next:offset+items.length<q.rows.length?offset+items.length+1:null});
  }
  if(['networkReports','networkReportRows'].includes(id))return observationView(g,id,args);
  if(id==='sessionList'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   for(const [key,remote] of handles)if(!live(remote)){handles.delete(key);issued.delete(remote);}
   const active=[...g.shells].map(sh=>sh.sess).filter(live),selected=page(active,args[0]);
   return ok({...selected,items:selected.items.map(describe)});
  }
  if(['sessionInfo','sessionFolder','sessionStat'].includes(id)){
   const remote=typeof args[0]==='string'?handles.get(args[0]):null;
   if(!live(remote))return err('Session unavailable. List live sessions again.');
   if(id==='sessionInfo')return ok(describe(remote));
   if(!safePath(args[1]))return err('Expected a virtual path.');
   const path=normalize(args[1],remote.cwd,remote.user==='root'?'/root':'/home/'+remote.user);
   if(path.length>512)return err('Resolved path too long.');
   if(id==='sessionStat'){const meta=sessionMetadata(g,remote,path);return meta?ok({path,...meta}):err('Path unavailable or permission denied.');}
   if(!position(args[2]))return err('First item must be a positive integer.');
   const folder=readSessionNode(g,remote,path);if(folder?.t!=='d')return err('Folder unavailable or permission denied.');
   const names=Object.keys(folder.c).sort().filter(k=>readSessionNode(g,remote,(path==='/'?'':path)+'/'+k));
   const selected=page(names,args[2]);
   const items=selected.items.map(name=>({name,path:(path==='/'?'':path)+'/'+name,type:folder.c[name].t==='d'?'folder':'file'}));
   if(items.some(x=>x.path.length>512))return err('Folder contains a path too long to return.');
   return ok({...selected,items,path});
  }
  if(['trafficSummary','trafficEvents'].includes(id)){
   const q=g.trafficView();if(!q)return err('NetScope license required.');
   if(id==='trafficSummary')return ok({capacity:q.capacity,allocated:q.allocated,received:q.received,sent:q.sent});
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(q.events.map(e=>({minute:e.minute,device:e.lan,app:e.app,peer:e.peer,direction:e.direction,bytes:e.bytes,kind:e.kind})),args[0],12));
  }
  if(id==='mailHeaders'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.s.mail.map(m=>({id:m.id,from:String(m.from).slice(0,256),subject:String(m.subject).slice(0,512),time:String(m.t).slice(0,128),read:!!m.read})),args[0],12));
  }
  if(id==='securityAlerts'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.s.defense.events.filter(e=>e.level!=='info').map(e=>({id:e.id,minute:e.t,level:e.level,message:String(e.message).slice(0,1024),read:!!e.read})),args[0],12));
  }
  if(id==='numericStats'){
   const nums=args[0];
   if(!Array.isArray(nums)||!nums.length||nums.length>128||!nums.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e100))return err('Expected 1–128 finite numbers with magnitude at most 1e100.');
   const values=nums.slice();
   const complete=()=>{
    const count=values.length,sum=values.reduce((a,b)=>a+b,0),mean=sum/count;
    return ok({count,sum,mean,min:Math.min(...values),max:Math.max(...values),standardDeviation:Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/count)});
   };
   return timed?{pending:true,workKind:'gpu',workSeconds:.3+values.length/64,complete}:complete();
  }
  if(id==='ownedServices'){
   const address=args[0];
   if(typeof address!=='string'||address.length>64)return err('Expected an owned device address.');
   const m=address===''?s.m:g.homeDevice(address),a=g.livingAttachment(),epoch=g.connectionEpoch||0;
   if(!m||m.isRouter||a?.net!==g.homeNet||!g.devicePowered(g.homeNet,m))return err('Connected, powered owned computer required.');
   const valid=()=>!g.saveDisabled&&sessionLive(g,s)&&g.devicePowered(s.net,s.m)&&g.homeDevice(m.lan)===m&&g.devicePowered(g.homeNet,m)&&g.livingAttachment()?.net===a.net&&(g.connectionEpoch||0)===epoch;
   const complete=()=>{
    if(!valid())return err('Owned device or connection changed during request.');
    const items=m.services.slice(0,24).map(x=>({service:x.name,active:true,version:x.ver}));
    return ok({host:m.host,address:m.lan,items});
   };
   return timed?{pending:true,workKind:'net',workSeconds:1,valid,complete}:complete();
  }
  if(id==='protectionAudit'){
   const a=g.defenseAudit();return ok({exposedCount:a.exposed.length,stale:a.stale,weak:a.weak,safe:a.safe,monitor:a.monitor,backup:a.backup});
  }
  if(id==='enableProtection'){
   const key=args[0];if(!['firewall','monitor','isolated','autoContain'].includes(key))return err('Choose firewall, monitor, isolated or autoContain.');
   const r=g.defenseSet(key,true);return r.ok?ok({setting:key,enabled:true}):err(r.err||'Protection unavailable.');
  }
  if(id==='patchOwned'){
   const complete=()=>{
    if(g.saveDisabled||!sessionLive(g,s)||!g.devicePowered(s.net,s.m))return err('Local computer unavailable.');
    const r=g.defensePatch();return r.ok?ok({updated:r.count}):err(r.err||'Maintenance failed.');
   };
   return timed?{pending:true,workKind:'cpu',workSeconds:.75+.25*g.homeNet.machines.length,complete}:complete();
  }
  if(id==='computeQuote'||id==='computeFinishCycle'){
   const address=args[0];if(typeof address!=='string'||address.length>64)return err('Expected an owned device address.');
   const m=address===''?s.m:g.homeDevice(address);if(!m||m.isRouter||!g.devicePowered(g.homeNet,m))return err('Owned computer unavailable.');
   if(id==='computeQuote'){
    if(!['mining','distributed','research'].includes(args[1]))return err('Unknown compute workload.');
    const q=g.computeQuote(m.lan,args[1]);return q?ok({capacity:q.capacity,power:q.power,cost:q.cost,efficiency:q.efficiency,difficulty:q.difficulty,nul:q.nul,fiat:q.fiat,research:q.research}):err('Compute estimate unavailable.');
   }
   const r=g.computeStop(m.lan,false);return r.ok?ok({address:m.lan,repeat:false}):err(r.err||'No active workload.');
  }
  if(id==='computeHistory'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.s.compute.history.map(e=>({minute:e.t,device:String(e.lan).slice(0,128),text:String(e.text).slice(0,1024),kind:e.kind})),args[0],12));
  }
  if(id==='trafficSamples'){
   const q=g.trafficView();if(!q)return err('NetScope license required.');
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(q.samples.map(e=>({minute:e.minute,allocated:e.allocated,capacity:e.capacity})).reverse(),args[0],24));
  }
  if(id==='programRuns'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.programs.list().map(j=>({id:j.id,name:j.label,status:j.status,steps:j.steps,ram:j.ram,peakRam:j.peakRam,revision:j.packageRevision??null})),args[0],24));
  }
  if(id==='scheduleList'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.programSchedules.rows.map(r=>({id:r.id,path:r.path,mode:r.mode,enabled:r.enabled,next:r.next,interval:r.interval,last:r.last,runs:r.runs})),args[0],12));
  }
  if(id==='protectionDetails'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.defenseAudit().exposed.map(x=>({address:x.lan,host:x.host,service:x.name,port:x.port,version:x.version,knownIssues:x.vulns,weak:!!x.weak})),args[0],24));
  }
  if(id==='backupVersions'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   return ok(page(g.defenseBackupList(),args[0],12));
  }
  if(id==='backupCreate'||id==='backupDevice'){
   const address=id==='backupDevice'?args[0]:'';
   if(typeof address!=='string'||address.length>64)return err('Expected an owned device address.');
   const m=address===''?g.homeNet.machines[1]:g.homeDevice(address);
   if(!m||m.isRouter||!g.devicePowered(g.homeNet,m)||m!==s.m&&g.livingAttachment()?.net!==g.homeNet)return err('Powered owned computer on your private network required.');
   const epoch=g.connectionEpoch||0;
   const complete=()=>{
    if(g.saveDisabled||!sessionLive(g,s)||!g.devicePowered(s.net,s.m))return err('Local computer unavailable.');
    if(g.homeDevice(m.lan)!==m||!g.devicePowered(g.homeNet,m)||(m!==s.m&&(g.livingAttachment()?.net!==g.homeNet||(g.connectionEpoch||0)!==epoch)))return err('Backup device or connection changed.');
    const r=g.defenseBackup(m.lan);if(!r.ok)return err(r.err||'Backup unavailable.');
    return ok(id==='backupCreate'?{minute:r.minute,size:r.size}:{id:r.id,minute:r.minute,size:r.size,unchanged:r.unchanged});
   };
   return timed?{pending:true,workKind:'cpu',workSeconds:1,complete}:complete();
  }
  if(id==='backupStatus'){
   const b=g.s.defense.backup;return ok({available:!!b,minute:b?.t??null,size:b?.size??0});
  }
  if(id==='financeAccounts'||id==='financeHistory'){
   const own=g.playerAccounts().map(id=>g.acct(id)).filter(a=>a?.owner?.type==='player');
   if(id==='financeAccounts')return ok({items:own.map(a=>({type:a.type,balance:g.acctBalance(a.id)}))});
   if(!['checking','savings'].includes(args[0])||!position(args[1]))return err('Choose checking or savings and a positive starting position.');
   const account=own.find(a=>a.type===args[0]);if(!account)return err('Own account unavailable.');
   const all=account.history.slice().reverse().map(e=>({minute:e.t??e.minute??null,amount:e.amt??null,note:String(e.memo??e.desc??e.reason??'').slice(0,512)}));return ok(page(all,args[1],24));
  }
  if(id==='clock'){const t=g.timeText();return ok({minute:g.clock.min,date:t.date,time:t.time});}
  const [raw,value]=args;if(!safePath(raw))return err('Expected a virtual path (1–512 characters).');
  const path=resolve(raw);
  if(path.length>512)return err('Resolved path is too long.');
  const n=readSessionNode(g,s,path);
  if(id==='exists')return ok(!!n);
  if(id==='copy'||id==='move'){
   if(n?.t!=='f'||typeof n.c!=='string'||n.c.length>132096)return err('Readable local file required (maximum 132096 characters).');
   if(!safePath(value))return err('Expected a virtual destination path.');
   const target=resolve(value),dest=readSessionNode(g,s,target)?.t==='d'?(target==='/'?'':target)+'/'+parentOf(path)[1]:target;
   if(dest.length>512)return err('Resolved destination path is too long.');
   const [parent,name]=parentOf(dest),folder=readSessionNode(g,s,parent);
   if(folder?.t!=='d'||!canModifyNode(g,s,parent)||Object.hasOwn(folder.c,name)||!name||['__proto__','constructor','prototype'].includes(name)||path===dest)return err('Destination unavailable or already exists.');
   if(id==='move'&&!canModifyNode(g,s,path))return err('Source is not writable.');
   const content=n.c,modified=n.modified,exec=!!n.x;
   const complete=()=>{
    if(!context.available()||readSessionNode(g,s,path)!==n||n.c!==content||n.modified!==modified||!!n.x!==exec||readSessionNode(g,s,parent)!==folder||Object.hasOwn(folder.c,name))return err('Source or destination changed during operation.');
    const r=copySessionNode(g,s,path,dest,id==='move',n,false);return r.ok?ok(dest):err(r.err);
   };
   // CPU work units, not a host timer. The scheduled runtime commits only after the work finishes.
   return timed?{pending:true,workSeconds:Math.min(4,.25+content.length/40000),complete}:complete();
  }
  if(id==='append'){
   if(n?.t!=='f'||n.x||typeof n.c!=='string'||typeof value!=='string'||value.length>4096||n.c.length+value.length>128000)return err('Editable text file and bounded text required.');
   return writeSessionFile(g,s,path,n,n.c+value)?ok(path):err('Existing text file unavailable or permission denied.');
  }
  if(id==='cd'){if(n?.t!=='d')return err('Folder unavailable or permission denied.');context.setFolder(path);return ok(path);}
  if(id==='ls'){
   if(n?.t!=='d')return err('Folder unavailable or permission denied.');
   if(!position(value))return err('First item must be a positive integer.');
   const names=Object.keys(n.c).sort().filter(k=>readSessionNode(g,s,(path==='/'?'':path)+'/'+k));
   const offset=value-1;
   const items=names.slice(offset,offset+24).map(name=>({name,path:(path==='/'?'':path)+'/'+name,type:n.c[name].t==='d'?'folder':'file'}));
   if(items.some(x=>x.path.length>512))return err('Folder contains a path too long to return.');
   return ok({items,total:names.length,next:offset+items.length<names.length?offset+items.length+1:null,path});
  }
  if(id==='stat'){const m=sessionMetadata(g,s,path);return m?ok({path,...m}):err('File unavailable or permission denied.');}
  if(id==='cat'){
   if(n?.t!=='f'||n.x||typeof n.c!=='string')return err('Text file unavailable or permission denied.');
   if(!position(value))return err('First character must be a positive integer.');
   const start=value-1,text=n.c.slice(start,start+2048);
   return ok({path,text,total:n.c.length,next:start+text.length<n.c.length?start+text.length+1:null});
  }
  if(id==='mkdir'||id==='create'){
   if(id==='create'&&(typeof value!=='string'||value.length>4096))return err('Text must contain at most 4096 characters.');
   const r=createSessionNode(g,s,path,id==='mkdir'?'d':'f',id==='create'?value:'');
   return r.ok?ok(path):err(r.err);
  }
  if(id==='write'){
   if(typeof value!=='string'||value.length>4096)return err('Text must contain at most 4096 characters.');
   if(!n||!writeSessionFile(g,s,path,n,value))return err('Existing text file unavailable or permission denied.');
   return ok(path);
  }
  return err('Instruction unavailable.');
 }});
}
