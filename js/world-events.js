// M24: stable event references over the existing bounded world history.
// Public reports and private observations are distinct; no hidden facts are published here.
const LIMIT=400, FACT_LIMIT=1024;
const validId=id=>typeof id==='string'&&/^EV-[1-9][0-9]*$/.test(id);
export function initWorldEvents(g){
 const rows=g.s.events??=[];
 const state=g.s.worldEvents??={next:1};
 const facts=state.facts??=[];
 let next=Number.isSafeInteger(state.next)&&state.next>0?state.next:1;
 for(const row of [...rows,...facts])if(validId(row.id))next=Math.max(next,Number(row.id.slice(3))+1);
 const seen=new Set();
 for(const row of [...rows,...facts]){
  if(!validId(row.id)||seen.has(row.id))row.id='EV-'+next++;
  seen.add(row.id);
 }
 state.next=next;
 if(rows.length>LIMIT)rows.splice(0,rows.length-LIMIT);
 if(facts.length>FACT_LIMIT)facts.splice(0,facts.length-FACT_LIMIT);
 return state;
}
export function appendWorldEvent(g,kind,sev,text,pub=false,tags=null,cause=null){
 const state=g.s.worldEvents||initWorldEvents(g);
 const row={id:'EV-'+state.next++,m:g.clock.min,kind,sev,text,pub:pub===true,tags};
 if(validId(cause))row.cause=cause;
 g.s.events.push(row);
 if(g.s.events.length>LIMIT)g.s.events.splice(0,g.s.events.length-LIMIT);
 return row;
}
export function worldEvent(g,id){return validId(id)?(g.s.events||[]).find(e=>e.id===id)||(g.s.worldEvents?.facts||[]).find(e=>e.id===id)||null:null;}
export function publicEvent(g,id){
 const e=worldEvent(g,id);
 return e?.pub===true?{id:e.id,m:e.m,kind:e.kind,sev:e.sev,text:e.text}:null;
}

// M25.4: canonical references are internal handles, not public projections.
// The existing society and ledger own the entities; this never copies their state.
export function resolveWorldIdentity(g,ref){
 if(!ref||typeof ref.id!=='string')return null;
 const sim=g.world?.sim;
 const table=ref.type==='person'?sim?.people:ref.type==='org'?sim?.orgs:ref.type==='household'?sim?.households:ref.type==='account'?g.s.fin?.accounts:null;
 if(ref.type==='player')return ref.id==='player'?g.p:null;
 return table&&Object.hasOwn(table,ref.id)?table[ref.id]:null;
}
// Private, typed transition history shares the event ID allocator but cannot crowd
// newspaper events out of their existing retention window. No consumer polling
// or speculative event bus: domain owners call this after successful mutation.
// A fact is evidence of a transition, not a mutable organizational record.
export function recordEmploymentFact(g,person,org,kind,previous,qualification=null){
 if(!person||!org||resolveWorldIdentity(g,{type:'person',id:person.id})!==person||
    resolveWorldIdentity(g,{type:'org',id:org.id})!==org)return null;
 if(kind==='started'){
  if(previous!==null||person.employer!==org.id||!org.employees.includes(person.id)||typeof person.role!=='string')return null;
 }else if(kind==='ended'){
  if(!previous||previous.org!==org.id||person.employer!==null||org.employees.includes(person.id))return null;
 }else if(kind==='salary'){
  if(!previous||previous.org!==org.id||person.employer!==org.id||!org.employees.includes(person.id)||!Number.isSafeInteger(previous.salary)||previous.salary===person.salary||person.employmentLastSalary===person.salary)return null;
 }else return null;
 const state=g.s.worldEvents||initWorldEvents(g),facts=state.facts??=[];
 const last=person.employmentLastFact;
 if(kind!=='salary'&&last?.kind===kind&&last.org===org.id)return null;
 const prior=Number.isSafeInteger(person.employmentRevision)&&person.employmentRevision>=0?person.employmentRevision:0;
 const revision=prior+1;
 if(!Number.isSafeInteger(revision))return null;
 const key='employment:'+person.id+':'+revision;
 const existing=facts.find(e=>e.key===key);
 if(existing)return null;
 const fact={id:'EV-'+state.next++,m:g.clock.min,kind:'employment.'+kind,pub:false,key,
   subject:{type:'person',id:person.id},organization:{type:'org',id:org.id},
   data:{role:kind==='ended'?previous.role:person.role,salary:kind==='ended'?previous.salary:person.salary,...(kind==='salary'?{previousSalary:previous.salary}:{}),...(kind==='started'&&qualification?{qualification:{...qualification}}:{})},revision};
 person.employmentRevision=revision;
 if(kind!=='salary')person.employmentLastFact={kind,org:org.id};
 person.employmentLastSalary=kind==='ended'?null:person.salary;
 facts.push(fact);
 if(facts.length>FACT_LIMIT)facts.splice(0,facts.length-FACT_LIMIT);
 return employmentFactCopy(fact);
}
function employmentFactCopy(fact){return {...fact,subject:{...fact.subject},organization:{...fact.organization},data:{...fact.data,...(fact.data.qualification?{qualification:{...fact.data.qualification}}:{})}};}
export function employmentFacts(g,personId){
 if(!resolveWorldIdentity(g,{type:'person',id:personId}))return [];
 return (g.s.worldEvents?.facts||[]).filter(e=>e.subject?.type==='person'&&e.subject.id===personId&&['employment.started','employment.ended','employment.salary'].includes(e.kind)).map(employmentFactCopy);
}

// Education transitions are emitted only from the resident's current simulated
// enrollment/assessment state. No imported grades or fabricated prior history.
export function recordEducationFact(g,person,org,kind){
 if(!person||!org||org.kind!=='school'||resolveWorldIdentity(g,{type:'person',id:person.id})!==person||resolveWorldIdentity(g,{type:'org',id:org.id})!==org)return null;
 const e=person.education;
 if(!e||e.school!==org.id||e.lastFactKind===kind||!['enrolled','assessed'].includes(kind))return null;
 if(kind==='enrolled'&&(e.attended!==0||e.score!==null))return null;
 const teacher=g.world.sim.people[e.teacher];
 if(!teacher||teacher.id===person.id||teacher.employer!==org.id||teacher.role!=='teacher'||!org.employees.includes(teacher.id))return null;
 if(kind==='assessed'&&(e.attended<5||!Number.isInteger(e.score)||e.score<0||e.score>100))return null;
 const state=g.s.worldEvents||initWorldEvents(g),facts=state.facts??=[];
 const revision=(Number.isSafeInteger(e.revision)?e.revision:0)+1;
 const fact={id:'EV-'+state.next++,m:g.clock.min,kind:'education.'+kind,pub:false,
  key:'education:'+person.id+':'+revision,subject:{type:'person',id:person.id},organization:{type:'org',id:org.id},revision,
  data:{status:kind,score:e.score,attended:e.attended,teacher:teacher.id}};
 e.revision=revision;e.lastFactKind=kind;
 facts.push(fact);if(facts.length>FACT_LIMIT)facts.splice(0,facts.length-FACT_LIMIT);
 return employmentFactCopy(fact);
}

// Internal domain transitions, not a player-facing event publishing API.
export function appendInstitutionFact(g,kind,subject,data,revision){
 if(!['civic.review','credit.opened','credit.adopted','credit.payment','credit.review','credit.lending'].includes(kind)||!Number.isSafeInteger(revision)||revision<1)return null;
 const state=g.s.worldEvents||initWorldEvents(g),facts=state.facts??=[];
 const fact={id:'EV-'+state.next++,m:g.clock.min,kind,pub:false,subject:{...subject},revision,data:JSON.parse(JSON.stringify(data))};
 facts.push(fact);if(facts.length>FACT_LIMIT)facts.splice(0,facts.length-FACT_LIMIT);
 return JSON.parse(JSON.stringify(fact));
}
