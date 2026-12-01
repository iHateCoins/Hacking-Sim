// Shared virtual file access for the terminal and graphical explorer.
// A remote window holds the exact session object, not a host/user lookup.
import { getNode, canRead, canWrite, mkdirp, put, file, parentOf } from './fs.js';
export function sessionLive(g,s){
  if(!g||!s||g.s.busted)return false;
  if(s.local)return s.net===g.homeNet&&s.m===g.homeNet.machines[1]&&s.user===g.p.user&&s.kind==='shell';
  return g.world.nets[s.net.ip]===s.net&&s.net.machines.includes(s.m)&&
    [...g.shells].some(sh=>sh.sessions.includes(s));
}
export function readSessionNode(g,s,path){
  if(!sessionLive(g,s))return null;
  const n=getNode(s.m.fs,path);
  return n&&canRead(n,s.user)?n:null;
}
export function writeSessionFile(g,s,path,expected,content){
  const n=readSessionNode(g,s,path);
  if(!n||n!==expected||n.t!=='f'||n.x||s.kind!=='shell'||!canWrite(n,s.user))return false;
  n.c=content;return true;
}
export async function downloadSessionFile(g,s,path,progress){
  if(!sessionLive(g,s)||s.local)return {err:'A live remote session is required.'};
  const n=readSessionNode(g,s,path);
  if(!n||n.t!=='f')return {err:'File unavailable or permission denied.'};
  if(!await progress('transferring',1+n.c.length/400,'net'))return {err:'Transfer cancelled.'};
  if(readSessionNode(g,s,path)!==n)return {err:'Connection or file changed during transfer.'};
  const hm=g.homeNet.machines[1],dl='/home/'+g.p.user+'/Downloads',base=parentOf(path)[1];
  if(!getNode(hm.fs,dl))mkdirp(hm.fs,dl,g.p.user,false);
  const folder=getNode(hm.fs,dl);
  if(folder?.t!=='d'||!canWrite(folder,g.p.user))return {err:'Downloads folder unavailable.'};
  let name=base,i=1;
  while(getNode(hm.fs,dl+'/'+name))name=base+'.'+i++;
  put(hm.fs,dl+'/'+name,file(n.c,g.p.user,false,!!n.x));
  g.log(s.m,'file transfer: '+path+' sent to '+g.p.ip);
  return {ok:true,message:'Saved to ~/Downloads/'+name};
}
