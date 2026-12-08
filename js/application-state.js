// Fictional resident application descriptors. These are data, never native code.
// Enrollment is per package so later career changes cannot silently repair a fault.
import {getNode,put,file} from './fs.js';
const names=['Files','Notepad','Browser','Mail','Office Suite','Ledger Desk','MAD Studio','Media Studio','Personal Budget','Business Summary','Work Planner','Personal Planner','Service Console'];
const pathFor=name=>'/opt/prestigeos/apps/'+name.toLowerCase().replaceAll(' ','-')+'.gap';
const descriptors=new Map(names.map(name=>[name,JSON.stringify({format:'greyline.application',schema:1,name})]));
const textFor=name=>descriptors.get(name);
export function repairApplication(m,name,minute=null){
 if(!names.includes(name)||!m.fs||!m.environment?.packages?.includes(name))return false;
 let n=m.fs;
 for(const part of ['opt','prestigeos','apps']){
  if(n.t!=='d')return false;
  if(!Object.hasOwn(n.c,part)){n=null;break;}
  n=n.c[part];
 }
 if(n&&n.t!=='d')return false;
 const path=pathFor(name),old=getNode(m.fs,path);
 if(old&&old.t!=='f')return false;
 put(m.fs,path,file(textFor(name),'root',true),minute);return true;
}
export function enrollApplications(m,minute=null){
 if(!m.fs||!m.environment)return;
 const tracked=m.environment.appDescriptors??=[];
 for(const name of m.environment.packages||[]){
  if(!names.includes(name)||tracked.includes(name))continue;
  if(!getNode(m.fs,pathFor(name)))repairApplication(m,name,minute);
  tracked.push(name);
 }
}
export function applicationAvailable(m,name){
 if(!m.environment?.appDescriptors?.includes(name))return true;
 const n=getNode(m.fs,pathFor(name));
 return n?.t==='f'&&n.c===textFor(name);
}
export function applicationFaults(m){
 return (m.environment?.packages||[]).filter(name=>!applicationAvailable(m,name));
}
