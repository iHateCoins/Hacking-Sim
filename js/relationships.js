// M21: private sparse resident relationships. All actors and events are simulated.
// contacts remains a compatibility projection; no public API exposes these records.
import {DAY} from './clock.js';
import {RNG} from './rng.js';
export const RELATION_CAP=24;
const own=(o,k)=>Object.hasOwn(o,k);
const clamp=(n,lo=0,hi=100)=>Math.max(lo,Math.min(hi,n));
const dayOf=g=>Math.floor(g.clock.min/DAY);
const person=(g,id)=>own(g.world.sim.people,id)?g.world.sim.people[id]:null;
const household=(a,b)=>!!a.household&&a.household===b.household;
const colleague=(a,b)=>!!a.employer&&a.employer===b.employer;
function base(a,b){return household(a,b)?{familiarity:75,trust:65}:colleague(a,b)?{familiarity:42,trust:35}:{familiarity:25,trust:25};}
function make(a,b,day){return {...base(a,b),since:day,lastContact:null,lastGrowth:null,lastDecay:day,interactions:0};}
function normalizeEntry(a,b,e,day){
 const fresh=make(a,b,day),out={};
 for(const k of ['familiarity','trust','since','lastContact','lastGrowth','lastDecay','interactions']){
  const v=e?.[k];out[k]=Number.isFinite(v)?(k==='familiarity'||k==='trust'?clamp(Math.round(v)):k==='interactions'?clamp(Math.floor(v),0,65535):Math.min(day,Math.floor(v))):fresh[k];
 }
 return out;
}
function project(g,p){
 const ids=Object.keys(p.relationships).filter(id=>id!==p.id&&person(g,id));
 p.contacts=ids.filter(id=>household(p,person(g,id))||p.relationships[id].familiarity>=12);
}
export function initRelationships(g){
 const sim=g.world.sim,day=dayOf(g);
 for(const id of sim.order){
  const p=person(g,id);if(!p)continue;
  const old=p.relationships&&typeof p.relationships==='object'&&!Array.isArray(p.relationships)?p.relationships:null;
  const next={};
  const ids=old?Object.keys(old):[...new Set(Array.isArray(p.contacts)?p.contacts:[])];
  for(const qid of ids){
   const q=person(g,qid);if(!q||qid===id)continue;
   if(Object.keys(next).length>=RELATION_CAP&&!household(p,q))continue;
   next[qid]=normalizeEntry(p,q,old?.[qid],day);
  }
  p.relationships=next;
  for(const qid of sim.households?.[p.household]?.members||[]){
   const q=person(g,qid);if(q&&qid!==id&&!own(next,qid))next[qid]=make(p,q,day);
  }
  project(g,p);
 }
 g.s.relationships??={day:day};
}
export function relationship(g,from,to){
 const p=person(g,from);
 return p?.relationships&&own(p.relationships,to)?p.relationships[to]:null;
}
function ensure(g,a,b,day){
 if(!a?.relationships||!b||a.id===b.id)return null;
 if(own(a.relationships,b.id))return a.relationships[b.id];
 if(Object.keys(a.relationships).length>=RELATION_CAP&&!household(a,b))return null;
 const e=make(a,b,day);a.relationships[b.id]=e;project(g,a);return e;
}
// Events are recorded only after successful in-game delivery/publication.
// At most one score gain per directed pair per day, regardless of repeated messages.
// Unsolicited contact alone does not increase trust; reciprocal contact can.
export function recordRelationshipContact(g,from,to,kind='mail'){
 const a=person(g,from),b=person(g,to);
 if(!a?.relationships||!b?.relationships||a===b||!['mail','comment','meeting'].includes(kind))return false;
 const day=dayOf(g),prior=relationship(g,a.id,b.id),reverse=relationship(g,b.id,a.id);
 const e=ensure(g,a,b,day);if(!e)return false;
 const accepted=!!reverse||household(a,b)||colleague(a,b);
 e.lastContact=day;
 if(e.lastGrowth===day)return true;
 e.lastGrowth=day;e.lastDecay=day;e.interactions=Math.min(65535,e.interactions+1);
 e.familiarity=clamp(e.familiarity+(kind==='mail'?3:kind==='meeting'?2:1));
 if(accepted&&prior)e.trust=clamp(e.trust+(kind==='mail'?2:1));
 if(reverse){reverse.lastContact=day;reverse.lastDecay=day;}
 project(g,a);return true;
}
export function relationshipWeight(g,from,to){
 const a=person(g,from),e=relationship(g,from,to);
 return e?1+Math.min(2.5,e.familiarity/40+e.trust/100):a?.contacts?.includes(to)?2:1;
}
// One daily bounded pass, independent RNG; no population-squared scans or tick polling.
export function relationshipStep(g){
 const sim=g.world.sim,day=dayOf(g);
 if(!g.s.relationships)initRelationships(g);
 if(g.s.relationships.day>=day)return;
 g.s.relationships.day=day;
 const r=new RNG('relationships:'+g.s.seed+':'+day);
 for(const id of sim.order){
  const p=person(g,id);if(!p?.relationships)continue;
  for(const [qid,e] of Object.entries(p.relationships)){
   const q=person(g,qid);if(!q||qid===id){delete p.relationships[qid];continue;}
   if(household(p,q)){e.familiarity=Math.max(65,e.familiarity);e.trust=Math.max(45,e.trust);e.lastDecay=day;continue;}
   const recent=e.lastContact??e.since,grace=colleague(p,q)?28:14;
   const periods=Math.floor((day-Math.max(e.lastDecay,recent+grace))/7);
   if(periods>0){
    e.familiarity=clamp(e.familiarity-2*periods);e.trust=clamp(e.trust-periods);e.lastDecay=day;
    if(e.familiarity<8&&!colleague(p,q))delete p.relationships[qid];
   }
  }
  project(g,p);
  // Occasional actual shared-workplace encounters, never invented intimate ties.
  const org=sim.orgs[p.employer],peers=org?.employees||[];
  if(peers.length>1&&r.chance(.06*(.5+(p.persona?.sociability??.5)))){
   const q=person(g,r.pick(peers));if(q&&q!==p&&colleague(p,q)){ensure(g,p,q,day);ensure(g,q,p,day);recordRelationshipContact(g,p.id,q.id,'meeting');recordRelationshipContact(g,q.id,p.id,'meeting');}
  }
 }
}
