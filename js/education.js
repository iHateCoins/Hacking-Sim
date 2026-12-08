// M25.4 E: a small adult education simulation, not a fabricated transcript.
// The resident owns attendance and assessment truth; the school record is
// an independently editable claim. Seeded behavior, no model-generated facts.
import {DAY} from './clock.js';
import {RNG,hashStr} from './rng.js';
import {recordEducationFact} from './world-events.js';
import {organizationRecordServer} from './organizations.js';
import {publishInstitutionRecord,institutionRecord} from './institution-records.js';
const SESSION_COUNT=5;
function schools(g){
 const sim=g.world.sim;
 return Object.values(sim.orgs).filter(o=>o.kind==='school'&&o.grades).map(org=>{
  const teachers=org.employees.map(id=>sim.people[id]).filter(p=>p?.employer===org.id&&p.role==='teacher');
  const host=organizationRecordServer(g,org);
  return {org,teachers,host};
 }).filter(s=>s.teachers.length&&s.host);
}
function publish(g,p,school,kind){
 const fact=recordEducationFact(g,p,school.org,kind);
 if(fact)publishInstitutionRecord(g,school.org,'education',p.id,fact.id);
}
export function educationStep(g){
 const day=Math.floor(g.clock.min/DAY);
 const state=g.s.education??={lastDay:-1};
 if(day<=state.lastDay)return;
 state.lastDay=day;
 if([0,6].includes((day+2)%7))return;
 const active=schools(g);if(!active.length)return;
 const byId=new Map(active.map(s=>[s.org.id,s])),sim=g.world.sim;
 for(const id of sim.order){
  const p=sim.people[id];if(!p||p.age<19||p.age>24||p.education?.score!=null)continue;
  const r=new RNG('education:'+g.s.seed+':'+id+':'+day);
  let e=p.education,school=byId.get(e?.school);
  const eligible=active.filter(s=>s.teachers.some(t=>t.id!==p.id));
  if(!eligible.length)continue;
  if(school&&!school.teachers.some(t=>t.id!==p.id))school=null;
  if(!school){
   // An unavailable or closed school cannot create a class. Transfer is a
   // fresh enrollment and retains the monotonic subject event revision.
   school=eligible[hashStr(g.s.seed+':student:'+id)%eligible.length];
   const teacher=r.pick(school.teachers.filter(t=>t.id!==p.id));
   e=p.education={school:school.org.id,teacher:teacher.id,startedDay:day,lastDay:day,attended:0,score:null,revision:e?.revision||0};
   publish(g,p,school,'enrolled');continue;
  }
  if(e.lastDay>=day)continue;
  e.lastDay=day;
  const teacher=school.teachers.find(t=>t.id===e.teacher&&t.id!==p.id)||r.pick(school.teachers.filter(t=>t.id!==p.id));
  e.teacher=teacher.id;
  // Part-time attendance is actual simulated activity, not an assumed grade.
  const effort=p.persona?.ambition??.5;
  if(!r.chance(Math.min(.95,.68+effort*.24-(p.employer ? .08 : 0))))continue;
  e.attended++;
  if(e.attended===SESSION_COUNT){
   e.score=Math.max(0,Math.min(100,Math.round(45+effort*35+r.int(-12,20))));
   publish(g,p,school,'assessed');
  }
 }
}
// A future hiring decision may rely on the institution's current claim, not
// hidden assessment truth. Ordinary roles remain available without records.
// Only a narrow entry-level preference, no hard hiring gate or salary override.
const SKILLED=new Set(['analyst','support','technician','clerk']);
export function educationHiringPreference(g,p,org,defaultRole){
 const school=g.world.sim.orgs[p.education?.school];
 if(!school)return {role:defaultRole,qualification:null};
 const record=institutionRecord(g,school,school.id+':education:'+p.id);
 if(!record||record.data.status!=='assessed'||record.data.score<80)return {role:defaultRole,qualification:null};
 const options=Object.keys(org.roles||{}).filter(r=>SKILLED.has(r));
 if(!options.length)return {role:defaultRole,qualification:null};
 const role=options.includes(defaultRole)?defaultRole:options[hashStr(p.id+':'+org.id+':'+record.id)%options.length];
 return {role,qualification:{recordId:record.id,version:record.version,score:record.data.score}};
}
