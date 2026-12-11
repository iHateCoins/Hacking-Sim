// Shared virtual file access for the terminal and graphical explorer.
// A remote window holds the exact session object, not a host/user lookup.
import { getNode, canRead, canWrite, mkdirp, put, file, parentOf, dir, clone, markModified, stampTree, updateContent, nodeMetadata } from './fs.js';
import {applyVirtualPasswordRecord} from './credentials.js';
import {protectedInstitutionRecord,editInstitutionRecord} from './institution-records.js';
const AUTH_RECORD='/etc/passwd';
const protectsAuthentication=path=>path===AUTH_RECORD||AUTH_RECORD.startsWith(path+'/');
export function sessionLive(g,s){
  if(!g||!s||g.s.busted)return false;
  if(s.local)return s.net===g.homeNet&&s.m===g.homeNet.machines[1]&&(s.user===g.p.user||s.user==='root'&&[...g.shells].some(sh=>sh.sessions.includes(s)))&&s.kind==='shell';
  return g.world.nets[s.net.ip]===s.net&&s.net.machines.includes(s.m)&&
    [...g.shells].some(sh=>sh.sessions.includes(s));
}
// Access capability and path checks are authoritative for both interfaces.
export function explorerError(g,s){
  if(!sessionLive(g,s)||!['shell','file'].includes(s.kind))return 'A live filesystem session is required.';
  if(s.m.isRouter)return 'File Explorer is unavailable on routers. Use the terminal.';
  return null;
}
export function sessionCanModify(g,s){return sessionLive(g,s)&&s.kind==='shell';}
export function localFileSession(g){
  return {net:g.homeNet,m:g.homeNet.machines[1],user:g.p.user,kind:'shell',cwd:'/home/'+g.p.user,local:true};
}
function transferAvailable(g,s){
  return sessionLive(g,s)&&!s.local&&(s.net.player||!g.livingOnline||g.livingOnline());
}
export function readSessionNode(g,s,path){
  if(!sessionLive(g,s)||!['shell','file'].includes(s.kind))return null;
  let n=s.m.fs;
  if(!n||!canRead(n,s.user))return null;
  for(const part of path.split('/').filter(Boolean)){
    if(n.t!=='d'||!Object.hasOwn(n.c,part))return null;
    n=n.c[part];
    if(!canRead(n,s.user))return null;
  }
  return n;
}
export function sessionMetadata(g,s,path){const n=readSessionNode(g,s,path);return n?nodeMetadata(n):null;}
export function canModifyNode(g,s,path){
  const n=readSessionNode(g,s,path);
  return !!n&&sessionCanModify(g,s)&&canWrite(n,s.user);
}
export function canEditSessionFile(g,s,path){
  const n=readSessionNode(g,s,path);
  return !!n&&n.t==='f'&&!n.x&&canModifyNode(g,s,path);
}
export function writeSessionFile(g,s,path,expected,content){
  const n=readSessionNode(g,s,path);
  if(!n||n!==expected||!canEditSessionFile(g,s,path))return false;
  if(path===AUTH_RECORD){
    if(s.user!=='root')return false;
    if(n.c===content)return true;
    if(!applyVirtualPasswordRecord(g,s.m,content))return false;
    g.auditEvent?.(s,'password');if(s.net.player)g.defenseRecheck?.();return true;
  }
  if(protectedInstitutionRecord(g,s,path)){
    const before=n.c;if(!editInstitutionRecord(g,s,path,n,content))return false;
    if(n.c!==before)g.auditEvent?.(s,'mutation',path);return true;
  }
  if(n.c!==content){updateContent(n,content,g.clock?.min);g.auditEvent?.(s,'mutation',path);}return true;
}
// Explicit package rebuild only: ordinary text editors still cannot alter executable content.
export function replaceSessionExecutable(g,s,path,expected,text,content,allowRemote=false){
 const n=readSessionNode(g,s,path);
 if(path===AUTH_RECORD||protectedInstitutionRecord(g,s,path)||(!s.local&&!allowRemote)||!n||n!==expected||n.t!=='f'||!n.x||n.c!==text||!canModifyNode(g,s,path))return false;
 if(n.c!==content){updateContent(n,content,g.clock?.min);g.auditEvent?.(s,'mutation',path);}return true;
}
const deny=()=>({err:'Permission denied or session unavailable.'});
const validName=name=>!!name&&!['.','..','__proto__','constructor','prototype'].includes(name)&&!name.includes('/');
function writableParent(g,s,path){
  const [d,name]=parentOf(path),parent=readSessionNode(g,s,d);
  return validName(name)&&parent?.t==='d'&&canModifyNode(g,s,d)?{parent,name}:null;
}
export function createSessionNode(g,s,path,kind,content=''){
  if(!sessionCanModify(g,s)||path===AUTH_RECORD||protectedInstitutionRecord(g,s,path))return deny();
  const dest=writableParent(g,s,path);
  if(!dest)return deny();
  if(Object.hasOwn(dest.parent.c,dest.name))return {err:'Destination already exists.'};
  dest.parent.c[dest.name]=stampTree(kind==='d'?dir(s.user,false):file(content,s.user,false,kind==='executable'),g.clock?.min);
  markModified(dest.parent,g.clock?.min);
  g.auditEvent?.(s,'mutation',path);return {ok:true};
}
export function deleteSessionNode(g,s,path,recursive=false,expected=null,record=true){
  if(path==='/')return {err:'Cannot remove the filesystem root.'};
  if(protectsAuthentication(path))return {err:'Protected authentication record.'};
  if(protectedInstitutionRecord(g,s,path,true))return {err:'Protected institutional record; edit the validated file instead.'};
  const n=readSessionNode(g,s,path);
  if(!n||!canModifyNode(g,s,path)||(expected&&expected!==n))return deny();
  if(n.t==='d'&&!recursive)return {err:'Folder requires recursive deletion.'};
  if(!treeWritable(n,s.user))return deny();
  const [d,name]=parentOf(path),parent=readSessionNode(g,s,d);
  if(!parent||parent.t!=='d'||parent.c[name]!==n)return deny();
  delete parent.c[name];markModified(parent,g.clock?.min);if(record)g.auditEvent?.(s,'mutation',path);return {ok:true};
}
function treeWritable(n,user){
  return canRead(n,user)&&canWrite(n,user)&&(n.t!=='d'||Object.values(n.c).every(child=>treeWritable(child,user)));
}
function treeReadable(n,user){
  return canRead(n,user)&&(n.t!=='d'||Object.values(n.c).every(child=>treeReadable(child,user)));
}
export function copySessionNode(g,s,source,destination,move=false,expected=null,allowOverwrite=true){
  if(!sessionCanModify(g,s)||source==='/')return deny();
  const n=readSessionNode(g,s,source);
  if(!n||(expected&&expected!==n))return deny();
  const destNode=readSessionNode(g,s,destination);
  if(destNode?.t==='d')destination=(destination==='/'?'':destination)+'/'+parentOf(source)[1];
  if(destination===source||destination.startsWith(source+'/'))return {err:'Cannot copy or move a node into itself.'};
  if(move&&protectedInstitutionRecord(g,s,source,true))return {err:'Protected institutional record.'};
  if(move&&protectsAuthentication(source))return {err:'Protected authentication record.'};
  if(destination===AUTH_RECORD||protectedInstitutionRecord(g,s,destination)){
    if(move||!allowOverwrite||n.t!=='f'||n.x)return deny();
    const target=readSessionNode(g,s,destination);
    return target&&writeSessionFile(g,s,destination,target,n.c)?{ok:true}:deny();
  }
  const dest=writableParent(g,s,destination);
  if(!dest)return deny();
  if(Object.hasOwn(dest.parent.c,dest.name)){
    const existing=dest.parent.c[dest.name];
    if(!allowOverwrite)return {err:'Destination already exists.'};
    if(existing.t==='d'||n.t==='d'||!canModifyNode(g,s,destination))return deny();
  }
  if(move){
    const removed=deleteSessionNode(g,s,source,true,n,false);
    if(!removed.ok)return removed;
    dest.parent.c[dest.name]=n;
  }else{
    if(!treeReadable(n,s.user))return deny();
    const copied=stampTree(clone(n),g.clock?.min,true);copied.o=s.user;
    dest.parent.c[dest.name]=copied;
  }
  markModified(dest.parent,g.clock?.min);
  g.auditEvent?.(s,'mutation',destination);return {ok:true};
}
// Transfer work in reference-line seconds; starter link uses the real virtual payload size.
const transferWork=(g,content)=>g.livingWired?.()&&g.livingStarterLine?.()?Math.max(.001,(new TextEncoder().encode(String(content)).length+4096)*8/25e6):1+content.length/400;
export async function downloadSessionFile(g,s,path,progress,destination=null,expected=null){
  if(!transferAvailable(g,s))return {err:'A live connected remote session is required.'};
  const n=readSessionNode(g,s,path);
  if(!n||n.t!=='f'||(expected&&expected!==n))return {err:'File unavailable or permission denied.'};
  const local=localFileSession(g),hm=local.m,dl=destination??local.cwd+'/Downloads',base=parentOf(path)[1];
  const target=destination===null?null:readSessionNode(g,local,dl);
  if(destination!==null&&(target?.t!=='d'||!canModifyNode(g,local,dl)))return {err:'Destination folder unavailable or read-only.'};
  if(destination!==null&&Object.hasOwn(target.c,base))return {err:'Destination already exists.'};
  const epoch=g.connectionEpoch||0;
  const content=n.c,exec=!!n.x,modified=n.modified;
  if(!await progress('transferring',transferWork(g,content),'net'))return {err:'Transfer cancelled.'};
  if(!transferAvailable(g,s)||(g.connectionEpoch||0)!==epoch||readSessionNode(g,s,path)!==n||n.c!==content||!!n.x!==exec||n.modified!==modified)return {err:'Connection or file changed during transfer.'};
  if(destination!==null&&(readSessionNode(g,local,dl)!==target||!canModifyNode(g,local,dl)||Object.hasOwn(target.c,base)))return {err:'Destination changed during transfer.'};
  if(!validName(base))return {err:'Invalid file name.'};
  if(!readSessionNode(g,local,dl)){
    const r=createSessionNode(g,local,dl,'d');if(!r.ok)return {err:'Downloads folder unavailable.'};
  }
  const folder=readSessionNode(g,local,dl);
  if(folder?.t!=='d'||!canModifyNode(g,local,dl))return {err:'Downloads folder unavailable.'};
  let name=base,i=1;
  while(getNode(hm.fs,dl+'/'+name))name=base+'.'+i++;
  put(hm.fs,dl+'/'+name,file(content,g.p.user,false,exec),g.clock?.min);
  g.auditEvent?.(s,'transfer',path);
  g.trafficDownload?.(s,n);
  return {ok:true,message:'Saved to '+(destination===null?'~/Downloads':dl)+'/'+name};
}

// Single existing virtual file, writable existing directory, no replacement.
export async function uploadSessionFile(g,s,source,folder,progress,expected=null){
  if(!transferAvailable(g,s)||!sessionCanModify(g,s))return deny();
  const local=localFileSession(g),n=readSessionNode(g,local,source);
  if(!n||n.t!=='f'||(expected&&expected!==n))return {err:'Local file unavailable.'};
  const name=parentOf(source)[1];
  if(!validName(name))return {err:'Invalid file name.'};
  const target=readSessionNode(g,s,folder);
  if(target?.t!=='d'||!canModifyNode(g,s,folder))return deny();
  if(Object.hasOwn(target.c,name))return {err:'Destination already exists.'};
  const epoch=g.connectionEpoch||0,content=n.c,exec=!!n.x,modified=n.modified;
  if(!await progress('uploading',transferWork(g,content),'net'))return {err:'Transfer cancelled.'};
  if(!transferAvailable(g,s)||(g.connectionEpoch||0)!==epoch||!sessionCanModify(g,s)||readSessionNode(g,local,source)!==n||
     n.c!==content||!!n.x!==exec||n.modified!==modified||
     readSessionNode(g,s,folder)!==target||!canModifyNode(g,s,folder))return {err:'Connection, file or destination changed during transfer.'};
  if(Object.hasOwn(target.c,name))return {err:'Destination already exists.'};
  const path=(folder==='/'?'':folder)+'/'+name;
  if(path===AUTH_RECORD||protectedInstitutionRecord(g,s,path))return {err:'Protected record.'};
  target.c[name]=stampTree(file(content,s.user,false,exec),g.clock?.min);
  markModified(target,g.clock?.min);
  g.auditEvent?.(s,'mutation',path);
  g.trafficUpload?.(s,target.c[name]);
  return {ok:true,message:'Uploaded to '+path};
}

// In-game Explorer copy descriptor. Never accepts host files, URLs or external clipboard payloads.
export function explorerCopySource(g,s,path){
  const node=readSessionNode(g,s,path);
  if(!node||path==='/'||explorerError(g,s))return null;
  return {game:g,session:s,path,node};
}
export async function explorerCopyTo(g,source,target,folder,{download,upload}={}){
  if(!source||source.game!==g||explorerError(g,source.session)||explorerError(g,target)||readSessionNode(g,source.session,source.path)!==source.node)return {err:'Copied item or session is no longer available.'};
  if(readSessionNode(g,target,folder)?.t!=='d'||!canModifyNode(g,target,folder))return {err:'Destination folder is read-only or unavailable.'};
  const s=source.session,p=source.path,n=source.node;
  if(s.m===target.m&&s.user===target.user&&s.kind===target.kind){
    if(!sessionCanModify(g,s))return deny();
    const path=(folder==='/'?'':folder)+'/'+parentOf(p)[1];
    if(Object.hasOwn(readSessionNode(g,target,folder).c,parentOf(p)[1]))return {err:'Destination already exists.'};
    const r=copySessionNode(g,s,p,path,false,n,false);
    return r.ok?{ok:true,message:'Copied to '+path}:r;
  }
  if(n.t!=='f')return {err:'Cross-computer copying currently supports individual files.'};
  if(!s.local&&target.local&&download)return download(s,p,folder,n);
  if(s.local&&!target.local&&upload)return upload(target,p,folder,n);
  return {err:'Use a local folder as the intermediate destination between remote computers.'};
}

// Keep the bin on the disk, outside the browsable tree and synced home folder.
export function hasRecycleBin(g,s){
  return !!s?.local && sessionCanModify(g,s) && s.user===g.p.user;
}
export function recycleEntries(g,s){
  return hasRecycleBin(g,s) ? s.m.fs.recycleBin || [] : [];
}
export function recycleItem(g,s,path,expected){
  if(!hasRecycleBin(g,s)||!expected||readSessionNode(g,s,path)!==expected)return deny();
  if(!writableParent(g,s,path))return {err:'The original folder is read-only.'};
  const bin=recycleEntries(g,s);
  const entry={path,node:expected,at:g.clock.min};
  if(bin.length>=40||new TextEncoder().encode(JSON.stringify([...bin,entry])).length>1048576)
    return {err:'Recycle Bin limit reached (40 items or 1 MiB). Nothing was deleted.'};
  const r=deleteSessionNode(g,s,path,true,expected);
  if(!r.ok)return r;
  bin.unshift(entry);
  s.m.fs.recycleBin=bin;
  return {ok:true,message:'Moved to Recycle Bin.'};
}
export function restoreItem(g,s,entry){
  const bin=recycleEntries(g,s),index=bin.indexOf(entry);
  if(index<0)return deny();
  const {path,node}=entry;
  if(protectsAuthentication(path)||protectedInstitutionRecord(g,s,path,true)||!treeWritable(node,s.user))return deny();
  const dest=writableParent(g,s,path);
  if(!dest)return {err:'Original folder missing or read-only. Restore the folder first or check permissions.'};
  if(Object.hasOwn(dest.parent.c,dest.name))return {err:'An item already exists there. Rename it first.'};
  dest.parent.c[dest.name]=node;
  markModified(dest.parent,g.clock.min);
  bin.splice(index,1);
  g.auditEvent?.(s,'mutation',path);
  return {ok:true,message:'Restored '+path};
}
export function discardItems(g,s,entries){
  const bin=recycleEntries(g,s);
  if(!entries.length||!entries.every(entry=>bin.includes(entry)))return deny();
  s.m.fs.recycleBin=bin.filter(entry=>!entries.includes(entry));
  return {ok:true,message:'Permanently deleted '+entries.length+' item(s).'};
}

export function canMoveDrop(g,source,target){
  const from=source?.session;
  return source?.game===g && sessionCanModify(g,from) && sessionCanModify(g,target)
    && from.m===target.m && from.user===target.user && canModifyNode(g,from,source.path)
    && readSessionNode(g,from,source.path)===source.node;
}
export function moveDrop(g,source,target,folder){
  if(!canMoveDrop(g,source,target)||readSessionNode(g,target,folder)?.t!=='d'||!canModifyNode(g,target,folder))return deny();
  const r=copySessionNode(g,source.session,source.path,folder,true,source.node,false);
  return r.ok?{ok:true,message:'Moved to '+folder}:r;
}
