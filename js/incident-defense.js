// M26 D: fictional incident-backed authorized maintenance, using existing audit jobs.
// Only retained incident facts, a live organization and an eligible public service
// can produce an offer. No generated evidence, hidden actor identity or subsidy.
import {DAY} from './clock.js';
import {getNode} from './fs.js';
import {serviceOperational} from './software-state.js';
import {latestServiceVersion,availableServiceVersions} from './technology.js';
import {offerJob} from './job-state.js';
const AGE=14*DAY, MIN=250, MAX=800;
const findCase=(g,id)=>(g.s.investigations?.incidents||[]).find(c=>c.id===id);
const hasLine=(m,e)=>{
 const n=e&&getNode(m.fs,e.path);
 return n?.t==='f'&&typeof n.c==='string'&&typeof e.line==='string'&&n.c.split('\n').includes(e.line);
};
function resolve(g,c){
 if(!c?.response||!c.truth?.responseRecorded||c.family||c.borrower)return null;
 const org=g.world.sim.orgs[c.org],net=g.world.nets[c.ip],m=net?.machines.find(m=>m.lan===c.lan);
 const client=g.world.sim.people[org?.adminId];
 if(!org||!net||net.player||net.orgId!==org.id||!m||m.isRouter||!client?.email||!org.accOp||!g.acct(org.accOp)||!g.devicePowered(net,net.machines[0])||!g.devicePowered(net,m))return null;
 return {org,net,m,client};
}
function eligible(g,net,m,s){
 return !!s&&net.fwd[s.port]===m.lan&&serviceOperational(m,s)&&availableServiceVersions(g,s.name).includes(s.ver)&&s.ver!==latestServiceVersion(g,s.name)&&g.vulns(s.lib,s.ver).length>0;
}
export function incidentDefenseOffer(g,level,taken){
 if(g.s.busted||g.s.jobs.done<4||taken.some(j=>j.type==='audit'&&j.source==='incident-defense'))return null;
 const cases=(g.s.investigations?.incidents||[]).slice().sort((a,b)=>b.minute-a.minute||a.id.localeCompare(b.id));
 for(const c of cases){
  if(c.defensiveOffer||g.clock.min-c.minute>AGE||g.clock.min<c.response?.minute)continue;
  const q=resolve(g,c);if(!q)continue;
  const {org,net,m,client}=q;
  if(net.sec>level+1||taken.some(j=>j.ip===net.ip)||!hasLine(m,c.observation)||!hasLine(m,c.response))continue;
  const svc=m.services.filter(s=>eligible(g,net,m,s)).sort((a,b)=>a.port-b.port)[0];
  if(!svc)continue;
  const reward=Math.min(MAX,Math.floor(g.acctBalance(org.accOp)*.1/50)*50);
  if(!Number.isSafeInteger(reward)||reward<MIN)continue;
  const now=g.clock.min,j={id:g.s.nextId++,type:'audit',source:'incident-defense',eventId:c.id,responseId:c.response.eventId,
   title:'Incident follow-up: '+org.name,client:client.full,clientId:client.id,clientEmail:client.email,clientOrg:org.id,targetOrg:org.id,targetId:m.personId||null,
   ip:net.ip,lan:m.lan,host:m.host,where:net.domain||net.ip,netType:net.type,sec:net.sec,service:svc.name,port:svc.port,version:svc.ver,
   currency:'fiat',reward,stage:0,posted:now,expires:now+5*DAY,duration:2*DAY,deadline:null,negotiated:false};
  j.desc=incidentDefenseBrief(j);
  g.fundContract(j,client.id,org.id);
  if(j.escrow!==reward||j.escrowSrc!==org.accOp){g.refundContract(j);continue;}
  if(!offerJob(g.s.jobs,j)){g.refundContract(j);continue;}
  c.defensiveOffer={job:j.id,minute:now,status:'offered'};
  return j;
 }
 return null;
}
export function isIncidentDefense(j){return j?.type==='audit'&&j.source==='incident-defense';}
export function incidentDefenseDoable(g,j){
 const c=findCase(g,j.eventId),q=resolve(g,c);
 if(!q||c.defensiveOffer?.job!==j.id||c.defensiveOffer.status!=='offered'||c.response.eventId!==j.responseId)return false;
 const {org,net,m,client}=q,svc=m.services.find(s=>s.port===j.port&&s.name===j.service);
 return org.id===j.clientOrg&&org.id===j.targetOrg&&net.ip===j.ip&&m.lan===j.lan&&client.id===j.clientId&&j.escrowSrc===org.accOp&&j.escrow===j.reward&&g.acctBalance(g.s.fin.escrow)>=j.reward&&svc?.ver===j.version&&eligible(g,net,m,svc);
}
export function incidentDefenseBrief(j){
 const base='Authorized incident follow-up '+j.eventId+' after documented administrator response. The client requests a targeted update, not attribution or intrusion. ';
 return base+(j.stage===0?'Inspect the public service '+j.port+' at '+j.where+' after accepting, then submit its observed version.':'Observation verified. Apply the authorized update with Complete remediation. No remote login required.');
}
export function incidentDefenseObservation(g,j){
 const reports=g.s.programObservations?.reports||[];
 return reports.find(r=>r.kind==='services'&&r.publicTarget===j.ip&&r.minute>=j.acceptedAt&&r.id>(j.observationFloor??0)&&r.rows.some(x=>x.address===j.lan&&x.service===j.service&&x.version===j.version))||null;
}
export function closeIncidentDefense(g,j,status){
 const c=findCase(g,j.eventId);
 if(!c||c.defensiveOffer?.job!==j.id||c.defensiveOffer.status!=='offered')return;
 c.defensiveOffer={...c.defensiveOffer,status,closed:g.clock.min,...(status==='completed'?{amount:j.reward,service:j.service,from:j.version,to:j.remediatedVersion,observation:j.observationId}:{})};
}
