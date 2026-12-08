// Civic registry pilot: only actual retained observations become cases.
// The existing rival simulation is anonymous; a report is not a conviction.
import {DAY} from './clock.js';
import {appendInstitutionFact,worldEvent} from './world-events.js';
import {registryAuthority,registryRecord,publishRegistryClaim,removeCivicClaim} from './institution-records.js';
const CAP=128;
const snapshot=f=>({id:f.id,kind:f.kind,minute:f.m,revision:f.revision,data:f.data});
function claim(c){return {status:c.status,finding:c.finding,response:!!c.response};}
function publish(g,c){
 if(!g.s.credit)return;
 return publishRegistryClaim(g,'civic',c.id,c.source,claim(c),{organization:c.org,reportedAt:c.minute,report:c.report});
}
export function civicReport(g,event,observation){
 if(!event?.id||worldEvent(g,event.id)!==event||event.kind!=='incident'||!event.pub||observation?.id!==event.id||observation.observation?.eventId!==event.id||!observation.observation.line)return false;
 const state=registryAuthority(g),cases=state.cases;
 if(Object.hasOwn(cases,event.id))return false;
 const rows=Object.values(cases);
 if(rows.length>=CAP){
  const old=rows.filter(c=>c.status==='closed').sort((a,b)=>a.minute-b.minute)[0];
  if(!old)return false;
  removeCivicClaim(g,old.id);delete cases[old.id];
 }
 const c=cases[event.id]={id:event.id,minute:event.m,org:observation.org,report:event.text,status:'reported',finding:'unattributed',response:null,due:g.clock.min+2*DAY,revision:1,
  source:{id:event.id,kind:event.kind,minute:event.m,revision:1,data:{org:observation.org,observation:observation.observation.line}}};
 publish(g,c);return true;
}
export function civicResponse(g,id,event,observation){
 const c=g.s.civic?.cases?.[id];
 if(!c||c.status!=='reported'||event?.cause!==id||worldEvent(g,event.id)!==event||event.kind!=='admin'||observation?.response?.eventId!==event.id||observation.id!==id)return false;
 c.response={id:event.id,minute:event.m,line:observation.response.line};
 c.status='reviewed';c.due=Math.min(c.due,g.clock.min+DAY);c.revision++;
 c.source={id:event.id,kind:event.kind,minute:event.m,revision:c.revision,data:{report:id,response:c.response.line}};
 publish(g,c);return true;
}
// Real evidence is the authority for closing a case. A file edit is not a
// conviction or proof of identity; no anonymous actor ID is written to a file.
export function civicReviewStep(g){
 const state=g.s.civic;if(!state)return;
 const hour=Math.floor(g.clock.min/60);
 if(hour<=state.lastReviewHour)return;state.lastReviewHour=hour;
 for(const c of Object.values(state.cases)){
  if(c.status==='closed'||g.clock.min<c.due)continue;
  c.status='closed';c.finding='insufficient evidence';c.revision++;
  const f=appendInstitutionFact(g,'civic.review',{type:'incident',id:c.id},{report:c.id,response:c.response?.id||null,finding:c.finding},c.revision);
  c.source=snapshot(f);publish(g,c);
 }
}
// Late registry activation can materialize retained cases without fabricating
// older events or overwriting an already existing edited record.
export function syncCivicRegistry(g){
 if(!g.s.credit)return;
 for(const c of Object.values(g.s.civic?.cases||{})){
  if(!g.s.civic.institutionRecords['civic-registry:civic:'+c.id])publish(g,c);
 }
}
// Explicit authorized reconciliation of a disputed claim with retained case
// evidence. Never runs as a periodic overwrite of player changes.
export function correctCivicClaim(g,id){
 const c=g.s.civic?.cases?.[id],record=registryRecord(g,'civic',id);
 if(!c||!record||!g.s.credit)return false;
 if(Object.keys(claim(c)).every(k=>record.data[k]===claim(c)[k]))return false;
 c.revision++;
 const f=appendInstitutionFact(g,'civic.review',{type:'incident',id:c.id},{report:id,response:c.response?.id||null,finding:c.finding,correctionOf:record.version},c.revision);
 c.source=snapshot(f);return !!publish(g,c);
}
