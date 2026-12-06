// Autonomous organization-local service maintenance during actual admin work sessions.
import { DAY } from './clock.js';
import { RNG,hashStr } from './rng.js';
import { hostingStatus } from './hosting-status.js';
import { serviceHealth,serviceMode,installServicePackage } from './software-state.js';
export function npcAdminRoutine(g,net,desk,snap,minute){
 if(net.player||desk.role!=='staff'||desk.powered===false||!snap.active||Math.floor(minute/60)!==Math.floor(g.clock.min/60))return false;
 const sim=g.world.sim,org=sim.orgs[net.orgId],p=sim.people[desk.personId];
 if(!org||!p||org.adminId!==p.id||p.employer!==org.id||!org.employees.includes(p.id)||!desk.users.includes(p.login))return false;
 const day=Math.floor(minute/DAY);
 if(org.serviceReview?.day===day)return false;
 const host=hostingStatus(g,org.domain);
 const servers=net.machines.filter(m=>m.role==='server'&&!m.isRouter);
 const powered=servers.filter(m=>m.powered!==false);
 const jobs=[...(g.s.jobs?.open||[]),...(g.s.jobs?.active||[])];
 const pending=(g.s.admin||[]).some(a=>a.ip===net.ip);
 let patched=null,repaired=null;
 const faults=powered.flatMap(m=>(m.services||[]).filter(s=>m.softwareSchema===1&&serviceHealth(m,s).state==='Unavailable'&&serviceMode(m,s.name)!=='maintenance').map(s=>({m,s})));
 // Diagnosis and repair happen on different actual workdays; a visit is
 // represented as an organization-local maintenance event, not a remote login.
 const ticket=org.softwareRepair;
 if(ticket){
  const fault=faults.find(x=>x.m.lan===ticket.lan&&x.s.name===ticket.name&&x.s.ver===ticket.version);
  if(!fault)delete org.softwareRepair;
  else if(day>ticket.day&&!pending&&!(net.alertUntil>minute)&&!jobs.some(j=>j.ip===net.ip&&(j.lan===fault.m.lan||j.type==='audit'))){
   if(installServicePackage(fault.m,fault.s,minute)){
    repaired=fault.m.lan;delete org.softwareRepair;
    g.npcRoutineRecord(net,fault.m,'On-site software maintenance completed',g.npcEventId(minute,net.ip+':'+fault.m.lan+':repair'),minute);
   }
  }
 }
 if(!org.softwareRepair&&!repaired&&faults.length){
  const {m,s}=faults[0];org.softwareRepair={lan:m.lan,name:s.name,version:s.ver,day};
  g.npcRoutineRecord(net,desk,'Software fault diagnosed; maintenance visit requested',g.npcEventId(minute,net.ip+':'+m.lan+':diagnosis'),minute);
 }
 // One staggered weekly maintenance opportunity, only on unpinned, powered servers.
 // Never restore routes, files, or power automatically; incident response retains priority.
 if(!repaired&&net.sec>=2&&!pending&&!(net.alertUntil>minute)&&day%7===hashStr(g.s.seed+':maintenance:'+org.id)%7){
  const eligible=powered.filter(m=>m.services?.length&&!jobs.some(j=>j.ip===net.ip&&(j.lan===m.lan||j.type==='audit')));
  const rng=new RNG(g.s.seed+':maintenance:'+org.id+':'+day);
  if(eligible.length){
   const target=rng.pick(eligible);
   const before=target.services.map(s=>s.ver).join('|');
   if(g.patchService?.(net,target,rng)&&before!==target.services.map(s=>s.ver).join('|')){
    patched=target.lan;
    g.revalidateJobs?.();
    const id=g.npcEventId(minute,net.ip+':'+target.lan+':maintenance');
    g.npcRoutineRecord(net,target,'Scheduled service maintenance completed',id,minute);
   }
  }
 }
 org.serviceReview={day,minute,admin:p.id,website:host.managed?(host.ok?'available':'unavailable'):'unmanaged',servers:servers.length,powered:powered.length,patched,repaired,softwareFaults:faults.length-(repaired?1:0)};
 const id=g.npcEventId(minute,net.ip+':'+desk.lan+':service-review');
 g.npcRoutineRecord(net,desk,'Service review · website '+org.serviceReview.website+' · '+powered.length+'/'+servers.length+' servers powered'+(patched?' · maintenance completed':'')+(repaired?' · software repaired':'')+(org.softwareRepair?' · repair requested':''),id,minute);
 return true;
}
