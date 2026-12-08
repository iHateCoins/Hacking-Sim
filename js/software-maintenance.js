// Maintenance of Bad Connection's virtual objects only; no host API or shell.
import {sessionLive,readSessionNode} from './file-access.js';
import {parseRelease} from './software-repository.js';
import {serviceHealth,stagedService,installServicePackage,setServiceMode,serviceMode} from './software-state.js';
import {SERVICES} from './data.js';
import {availableServiceVersions} from './technology.js';
export function sessionServiceRows(g,s){
 if(!sessionLive(g,s)||s.kind!=='shell'||s.m.isRouter)return [];
 return Object.keys(SERVICES).flatMap(name=>{
  const running=s.m.services.find(x=>x.name===name),pkg=running||stagedService(s.m,name);
  if(!pkg)return [];
  return [{name,version:pkg.ver,...(running?serviceHealth(s.m,pkg):{state:'Stopped',reason:'Installed package'})}];
 });
}
export function maintainVirtualService(g,s,action,name,archivePath=null){
 if(!sessionLive(g,s)||s.kind!=='shell'||s.m.isRouter||!Object.hasOwn(SERVICES,name))return {err:'Service session unavailable.'};
 const m=s.m,owned=s.net===g.homeNet;
 if(!g.devicePowered(s.net,m))return {err:'Computer unavailable.'};
 if(!owned&&(s.user!=='root'||!g.livingOnline()||![...g.shells].some(sh=>sh.sess===s)))return {err:'A live administrative session is required.'};
 const running=m.services.find(x=>x.name===name),pkg=running||stagedService(m,name),oldMode=serviceMode(m,name);
 if(!pkg)return {err:'No installed package.'};
 if(owned){
  if(action==='repair')return g.defenseRepairService(m.lan,name);
  if(action==='maintenance'||action==='ready')return g.defenseConfigureService(m.lan,name,action);
  if(action==='start'||action==='stop')return g.defenseService(m.lan,name,action==='start');
  return {err:'Unknown maintenance action.'};
 }
 if(action==='repair'){
  const node=readSessionNode(g,s,archivePath||''),archive=node?.t==='f'&&!node.x?parseRelease(node.c):null;
  if(!archive||archive.name!==name||archive.version!==pkg.ver||!availableServiceVersions(g,name).includes(archive.version))return {err:'Select a valid matching virtual package archive on this computer.'};
  if(!installServicePackage(m,pkg,g.clock.min))return {err:'Package recovery blocked by filesystem conflict.'};
 }else if(action==='maintenance'||action==='ready'){
  if(!setServiceMode(m,name,action,g.clock.min))return {err:'Settings unavailable.'};
 }else if(action==='stop'){
  if(running)m.services=m.services.filter(x=>x!==running);
 }else if(action==='start'){
  if(!running){
   if(serviceHealth(m,pkg).state!=='Running')return {err:'Package or settings not ready.'};
   m.services.push(pkg);
  }
 }else return {err:'Unknown maintenance action.'};
 // Service operations are recorded independently of incident attribution.
 if(!((action==='start'&&running)||(action==='stop'&&!running)||(['maintenance','ready'].includes(action)&&oldMode===action)))g.log?.(m,'[system] Service '+name+' · '+action);
 // The existing virtual audit and job systems remain authoritative.
 g.auditEvent?.(s,'mutation','/opt/prestigeos/services/'+name+'.gsp');
 g.revalidateJobs?.();
 return {ok:true,message:'Virtual service '+name+' updated. Routing rules unchanged.'};
}
