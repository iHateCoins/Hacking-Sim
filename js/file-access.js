// Shared virtual file access for the terminal and graphical explorer.
// A remote window holds the exact session object, not a host/user lookup.
import { getNode, canRead, canWrite, mkdirp, put, file, parentOf, dir, clone, markModified, stampTree, updateContent, nodeMetadata } from './fs.js';
export function sessionLive(g,s){
  if(!g||!s||g.s.busted)return false;
  if(s.local)return s.net===g.homeNet&&s.m===g.homeNet.machines[1]&&s.user===g.p.user&&s.kind==='shell';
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
  if(n.c!==content){updateContent(n,content,g.clock?.min);g.auditEvent?.(s,'mutation',path);}return true;
}
const deny=()=>({err:'Permission denied or session unavailable.'});
const validName=name=>!!name&&!['.','..','__proto__','constructor','prototype'].includes(name)&&!name.includes('/');
function writableParent(g,s,path){
  const [d,name]=parentOf(path),parent=readSessionNode(g,s,d);
  return validName(name)&&parent?.t==='d'&&canModifyNode(g,s,d)?{parent,name}:null;
}
export function createSessionNode(g,s,path,kind,content=''){
  if(!sessionCanModify(g,s))return deny();
  const dest=writableParent(g,s,path);
  if(!dest)return deny();
  if(Object.hasOwn(dest.parent.c,dest.name))return {err:'Destination already exists.'};
  dest.parent.c[dest.name]=stampTree(kind==='d'?dir(s.user,false):file(content,s.user,false),g.clock?.min);
  markModified(dest.parent,g.clock?.min);
  g.auditEvent?.(s,'mutation',path);return {ok:true};
}
export function deleteSessionNode(g,s,path,recursive=false,expected=null,record=true){
  if(path==='/')return {err:'Cannot remove the filesystem root.'};
  const n=readSessionNode(g,s,path);
  if(!n||!canModifyNode(g,s,path)||(expected&&expected!==n))return deny();
  if(n.t==='d'&&!recursive)return {err:'Folder requires recursive deletion.'};
  const [d,name]=parentOf(path),parent=readSessionNode(g,s,d);
  if(!parent||parent.t!=='d'||parent.c[name]!==n)return deny();
  delete parent.c[name];markModified(parent,g.clock?.min);if(record)g.auditEvent?.(s,'mutation',path);return {ok:true};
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
export async function downloadSessionFile(g,s,path,progress){
  if(!sessionLive(g,s)||s.local)return {err:'A live remote session is required.'};
  const n=readSessionNode(g,s,path);
  if(!n||n.t!=='f')return {err:'File unavailable or permission denied.'};
  if(!await progress('transferring',1+n.c.length/400,'net'))return {err:'Transfer cancelled.'};
  if(readSessionNode(g,s,path)!==n)return {err:'Connection or file changed during transfer.'};
  const hm=g.homeNet.machines[1],dl='/home/'+g.p.user+'/Downloads',base=parentOf(path)[1];
  if(!getNode(hm.fs,dl))mkdirp(hm.fs,dl,g.p.user,false,g.clock?.min);
  const folder=getNode(hm.fs,dl);
  if(folder?.t!=='d'||!canWrite(folder,g.p.user))return {err:'Downloads folder unavailable.'};
  let name=base,i=1;
  while(getNode(hm.fs,dl+'/'+name))name=base+'.'+i++;
  put(hm.fs,dl+'/'+name,file(n.c,g.p.user,false,!!n.x),g.clock?.min);
  g.auditEvent?.(s,'transfer',path);
  g.trafficDownload?.(s,n);
  return {ok:true,message:'Saved to ~/Downloads/'+name};
}
