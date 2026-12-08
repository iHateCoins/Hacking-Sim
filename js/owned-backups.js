// M26 C: bounded snapshots of owned virtual home files, never world state.
// No host storage or network; all data remains inside the game save.
import {getNode,dir,file,stampTree,markModified} from './fs.js';
export const BACKUP_LIMITS={perSnapshot:64000,total:512000,versions:12,perDevice:4};
const own=(o,k)=>Object.hasOwn(o,k);
const validName=k=>typeof k==='string'&&k.length>0&&k.length<=255&&!['.','..','__proto__','constructor','prototype'].includes(k)&&!/[\/\x00-\x1f]/.test(k);
function clean(node,user,depth=0,budget={count:0,chars:0}){
 if(!node||node.o!==user)return null;
 if(depth>40||++budget.count>2048)throw Error('Backup tree exceeds limits.');
 if(node.t==='f'&&typeof node.c==='string'){
  budget.chars+=node.c.length;if(budget.chars>BACKUP_LIMITS.perSnapshot)throw Error('Backup exceeds local allowance.');
  return file(node.c,user,false,!!node.x);
 }
 if(node.t!=='d'||!node.c||typeof node.c!=='object')return null;
 const out=dir(user,false);
 for(const [k,v] of Object.entries(node.c)){
  if(!validName(k))continue;
  const child=clean(v,user,depth+1,budget);if(child)out.c[k]=child;
 }
 return out;
}
function store(g){
 const d=g.s.defense;
 return d.archive??={seq:0,deviceSeq:0,versions:[],automatic:false,lastDay:-1};
}
function identity(g,m){
 const a=store(g);
 return m.backupIdentity??='backup-device-'+(++a.deviceSeq);
}
function home(g,lan){
 const m=lan===''||lan==null?g.homeNet.machines[1]:g.homeDevice(lan);
 return m&&!m.isRouter&&g.devicePowered(g.homeNet,m)&&(m===g.homeNet.machines[1]||g.livingAttachment?.()?.net===g.homeNet)?m:null;
}
function prune(a){
 const seen={};let size=0;
 a.versions=a.versions.filter(v=>{
  const count=seen[v.source]||0;
  if(count>=BACKUP_LIMITS.perDevice||size+v.size>BACKUP_LIMITS.total)return false;
  seen[v.source]=count+1;size+=v.size;return true;
 }).slice(0,BACKUP_LIMITS.versions);
}
export function initBackupArchive(g){
 const d=g.s.defense,a=store(g);
 if(d.backup&&!a.legacyAdopted){
  a.legacyAdopted=true;
  try{
   const node=clean(d.backup.node,g.p.user),raw=JSON.stringify(node);
   if(node?.t==='d'&&raw.length<=BACKUP_LIMITS.perSnapshot)a.versions.unshift({id:++a.seq,source:'legacy',host:'Previous workstation',minute:d.backup.t,size:raw.length,node});
  }catch{}
  prune(a);
 }
 return a;
}
export function createOwnedBackup(g,lan=''){
 if(g.s.busted)return {err:'Profile unavailable.'};
 const m=home(g,lan);if(!m)return {err:'Choose a powered owned computer.'};
 const a=initBackupArchive(g),path='/home/'+g.p.user;
 let node,raw;
 try{node=clean(getNode(m.fs,path),g.p.user);raw=JSON.stringify(node);}catch(e){return {err:e.message};}
 if(node?.t!=='d')return {err:'Owned home folder unavailable.'};
 if(raw.length>BACKUP_LIMITS.perSnapshot)return {err:'Home folder exceeds the local backup limit.'};
 const source=identity(g,m),prev=a.versions.find(v=>v.source===source);
 let v=prev;
 if(!prev||JSON.stringify(prev.node)!==raw){
  v={id:++a.seq,source,host:m.host,minute:g.clock.min,size:raw.length,node};
  a.versions.unshift(v);prune(a);
 }
 // Compatibility metadata for the original primary-only backup adapter.
 // Kept separate from the archive so old saves and existing tools still work.
 if(m===g.homeNet.machines[1]){
  g.s.defense.backup={t:v.minute,node:v.node,size:v.size};a.legacyAdopted=true;
 }
 g.defenseLog('info',m.host+(v===prev?': backup unchanged.':': private home backup created.'));
 return {ok:true,id:v.id,minute:v.minute,size:v.size,unchanged:v===prev};
}
export function backupVersions(g){
 return initBackupArchive(g).versions.map(({node,...v})=>({...v}));
}
function relativeParts(path){
 if(typeof path!=='string'||path.length>512)return null;
 if(path==='')return [];
 if(path.startsWith('/')||path.endsWith('/'))return null;
 const parts=path.split('/');return parts.every(validName)?parts:null;
}
function childAt(node,parts){
 for(const name of parts){if(node?.t!=='d'||!own(node.c,name))return null;node=node.c[name];}
 return node;
}
export function backupFiles(g,id){
 const v=initBackupArchive(g).versions.find(v=>v.id===id);
 if(!v)return [];
 const rows=[];
 const walk=(n,path)=>{if(path)rows.push({path,type:n.t==='d'?'folder':'file'});if(n.t==='d')for(const [k,c] of Object.entries(n.c))walk(c,path?path+'/'+k:k);};
 walk(v.node,'');return rows;
}
// Explicit recovery never replaces any current file, credential, or system
// package. Cross-device restores go into a separate stable recovery folder.
export function recoverOwnedBackup(g,id,lan='',selection='',separate=false){
 if(g.s.busted)return {err:'Profile unavailable.'};
 const a=initBackupArchive(g),v=a.versions.find(v=>v.id===id),m=home(g,lan),parts=relativeParts(selection);
 if(!v||!m||!parts)return {err:'Choose an existing backup, owned destination and relative home path.'};
 const source=childAt(v.node,parts);
 if(!source)return {err:'Selected backup entry not found.'};
 const user=g.p.user,base=getNode(m.fs,'/home');
 if(!validName(user)||base?.t!=='d')return {err:'Owned destination home folder unavailable.'};
 if(!own(base.c,user)){base.c[user]=stampTree(dir(user,false),g.clock.min);markModified(base,g.clock.min);}
 const dst=base.c[user];
 if(dst?.t!=='d'||dst.o!==user)return {err:'Owned destination home folder unavailable.'};
 const same=v.source===m.backupIdentity||v.source==='legacy'&&m===g.homeNet.machines[1];
 const folder='Recovered backup '+v.id;
 let count=0,skipped=0;
 const add=(parent,key,n)=>{
  if(parent?.t!=='d'||parent.o!==user||!validName(key))return false;
  if(!own(parent.c,key)){parent.c[key]=stampTree(JSON.parse(JSON.stringify(n)),g.clock.min,true);markModified(parent,g.clock.min);count++;return true;}
  return false;
 };
 const merge=(to,from)=>{
  for(const [k,n] of Object.entries(from.c)){
   if(add(to,k,n))continue;
   const old=own(to.c,k)?to.c[k]:null;
   if(old?.t==='d'&&old.o===user&&n.t==='d')merge(old,n);else skipped++;
  }
 };
 let root=dst;
 if(!same||separate){
  if(!own(dst.c,folder))add(dst,folder,dir(user,false));
  root=dst.c[folder];
  if(root?.t!=='d'||root.o!==user)return {err:'Recovery folder is occupied.'};
 }
 if(parts.length){
  for(const name of parts.slice(0,-1)){
   if(!own(root.c,name))add(root,name,dir(user,false));
   root=root.c[name];
   if(root?.t!=='d'||root.o!==user)return {err:'Destination parent conflicts; use separate recovery.'};
  }
  const name=parts.at(-1);
  if(!add(root,name,source)){
   const existing=root.c[name];
   if(existing?.t==='d'&&existing.o===user&&source.t==='d')merge(existing,source);else skipped++;
  }
 }else merge(root,source);
 g.defenseLog('info',m.host+': backup recovery added '+count+' entries; '+skipped+' existing entries preserved.');
 return {ok:true,count,skipped,message:count+' entries recovered; '+skipped+' existing entries preserved.'+(!same||separate?' See '+folder+'.':'')};
}
export function restoreLatestBackup(g){
 const a=initBackupArchive(g),m=home(g,'');
 if(!m)return {err:'Workstation unavailable.'};
 const v=a.versions.find(v=>v.source===m.backupIdentity||v.source==='legacy');
 return v?recoverOwnedBackup(g,v.id):{err:'No backup for this workstation. Select a version to recover separately.'};
}
export function configureBackupAutomation(g,enabled){
 if(typeof enabled!=='boolean'||g.s.busted)return {err:'Invalid backup setting.'};
 const a=initBackupArchive(g);a.automatic=enabled;
 g.defenseLog('info','Daily primary backup '+(enabled?'enabled.':'disabled.'));
 return {ok:true};
}
export function backupDailyStep(g,day){
 const a=initBackupArchive(g);
 if(!a.automatic||day<=a.lastDay||!home(g,''))return;
 a.lastDay=day;const r=createOwnedBackup(g);
 if(!r.ok)g.defenseLog('info','Daily backup skipped: '+r.err);
}
