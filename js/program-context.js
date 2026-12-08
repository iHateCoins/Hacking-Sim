// Explicit, revocable virtual execution context; no native execution or host access.
import {localFileSession,sessionLive} from './file-access.js';
export function describeExecutionSession(s){
 return {host:s.m.host,user:s.user,kind:s.kind,folder:s.cwd,local:!!s.local};
}
export function createExecutionContext(g,origin=null){
 const session=origin?.local&&origin.user!=='root'?localFileSession(g):origin||localFileSession(g);
 let cwd=origin?.cwd||session.cwd;
 const epoch=g.connectionEpoch||0;
 const available=()=>!g.saveDisabled&&session.kind==='shell'&&!session.m.isRouter&&sessionLive(g,session)&&g.devicePowered(session.net,session.m)&&
  (session.local||((g.connectionEpoch||0)===epoch&&(session.net.player||g.livingOnline())));
 return Object.freeze({session,available,get cwd(){return cwd;},setFolder:path=>{cwd=path;},describe:()=>({...describeExecutionSession(session),folder:cwd})});
}
export const createLocalExecutionContext=g=>createExecutionContext(g);
