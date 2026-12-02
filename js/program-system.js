// Narrow, local-only GreyOS program adapter. No host, real network or remote session access.
import {normalize,parentOf} from './fs.js';
import {localFileSession,sessionLive,readSessionNode,sessionMetadata,createSessionNode,writeSessionFile,copySessionNode,canModifyNode} from './file-access.js';
import {SYSTEM_INSTRUCTIONS} from './program-library.js';
const ok=value=>({ok:true,value,error:null});
const err=error=>({ok:false,value:null,error});
const position=n=>Number.isSafeInteger(n)&&n>=1;
const safePath=p=>typeof p==='string'&&p.length>0&&p.length<=512&&!/[\x00-\x1f]/.test(p);
export function makeProgramSystem(g,{timed=false}={}){
 const s=localFileSession(g); // one fresh independent working folder per run
 const resolve=p=>normalize(p,s.cwd,'/home/'+s.user);
 return Object.freeze({execute(id,args){
  if(g.saveDisabled||!sessionLive(g,s)||!g.devicePowered(s.net,s.m))return err('Local computer unavailable.');
  if(!Object.hasOwn(SYSTEM_INSTRUCTIONS,id)||!Array.isArray(args)||args.length!==SYSTEM_INSTRUCTIONS[id].args.length)return err('Unknown system instruction or incorrect arguments.');
  if(id==='cwd')return ok(s.cwd);
  if(id==='resources'){
   const q=g.resourceSnapshot(s.m.lan,false);if(!q)return err('Resource information unavailable.');
   return ok({host:q.hardware.host,cpu:q.cpu,gpu:q.gpu,ramUsed:q.ram,ramTotal:q.hardware.ram,condition:Math.round(q.hardware.condition*100),networkUsed:q.net,networkCapacity:q.netCapacity,storage:q.storage});
  }
  if(id==='connection'){
   const a=g.livingAttachment();return ok({online:!!a,name:a?.name||null,link:a?.link||'offline',publicIp:a?.publicIp||null,lan:a?.lan||null,gateway:a?.gateway||null});
  }
  if(id==='devices')return ok({items:g.homeNet.machines.map(m=>({address:m.lan,host:m.host,type:m.isRouter?'router':m===s.m?'primary':'server',active:g.devicePowered(s.net,m)}))});
  if(id==='installed'){
   if(!position(args[0]))return err('First item must be a positive integer.');
   const all=g.softwareInventory().map(x=>({name:x.name,kind:x.kind,active:x.active??null})),offset=args[0]-1,items=all.slice(offset,offset+24);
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
  if(id==='clock'){const t=g.timeText();return ok({minute:g.clock.min,date:t.date,time:t.time});}
  const [raw,value]=args;if(!safePath(raw))return err('Expected a virtual path (1–512 characters).');
  const path=resolve(raw);
  if(path.length>512)return err('Resolved path is too long.');
  const n=readSessionNode(g,s,path);
  if(id==='exists')return ok(!!n);
  if(id==='copy'||id==='move'){
   if(n?.t!=='f'||typeof n.c!=='string'||n.c.length>128512)return err('Readable local file required (maximum 128512 characters).');
   if(!safePath(value))return err('Expected a virtual destination path.');
   const target=resolve(value),dest=readSessionNode(g,s,target)?.t==='d'?(target==='/'?'':target)+'/'+parentOf(path)[1]:target;
   if(dest.length>512)return err('Resolved destination path is too long.');
   const [parent,name]=parentOf(dest),folder=readSessionNode(g,s,parent);
   if(folder?.t!=='d'||!canModifyNode(g,s,parent)||Object.hasOwn(folder.c,name)||!name||['__proto__','constructor','prototype'].includes(name)||path===dest)return err('Destination unavailable or already exists.');
   if(id==='move'&&!canModifyNode(g,s,path))return err('Source is not writable.');
   const content=n.c,modified=n.modified,exec=!!n.x;
   const complete=()=>{
    if(g.saveDisabled||!sessionLive(g,s)||!g.devicePowered(s.net,s.m)||readSessionNode(g,s,path)!==n||n.c!==content||n.modified!==modified||!!n.x!==exec||readSessionNode(g,s,parent)!==folder||Object.hasOwn(folder.c,name))return err('Source or destination changed during operation.');
    const r=copySessionNode(g,s,path,dest,id==='move',n,false);return r.ok?ok(dest):err(r.err);
   };
   // CPU work units, not a host timer. The scheduled runtime commits only after the work finishes.
   return timed?{pending:true,workSeconds:Math.min(4,.25+content.length/40000),complete}:complete();
  }
  if(id==='append'){
   if(n?.t!=='f'||n.x||typeof n.c!=='string'||typeof value!=='string'||value.length>4096||n.c.length+value.length>128000)return err('Editable text file and bounded text required.');
   return writeSessionFile(g,s,path,n,n.c+value)?ok(path):err('Existing text file unavailable or permission denied.');
  }
  if(id==='cd'){if(n?.t!=='d')return err('Folder unavailable or permission denied.');s.cwd=path;return ok(path);}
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
