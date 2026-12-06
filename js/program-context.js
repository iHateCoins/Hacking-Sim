// Shared virtual session descriptors. No host state, credentials or world references are returned.
import {localFileSession,sessionLive} from './file-access.js';
export function describeExecutionSession(s){
 return {host:s.m.host,user:s.user,kind:s.kind,folder:s.cwd,local:!!s.local};
}
// M23 A: programs still execute locally; remote launch requires later resource integration.
export function createLocalExecutionContext(g){
 const session=localFileSession(g);
 return Object.freeze({session,describe:()=>describeExecutionSession(session),available:()=>!g.saveDisabled&&sessionLive(g,session)&&g.devicePowered(session.net,session.m)});
}
