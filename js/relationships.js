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
 initPlayerContacts(g);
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
 decayPlayerContacts(g,day);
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

// Civilian services share an impression of the same person. Relay stays
// alias-only. Channel bookkeeping is just delivery evidence, not identity.
const PLAYER_CHANNELS=['mail','consensus','community','technical','commerce'];
const newImpression=day=>({familiarity:0,trust:0,reputation:0,first:day,last:day,lastDecay:day,received:null,answered:null,contacts:0,replies:0,lastReview:null,channels:{}});
const dateValue=(v,day)=>Number.isFinite(v)?Math.min(day,Math.floor(v)):null;
const latest=(a,b)=>a===null?b:b===null?a:Math.max(a,b);
function normalizeImpression(e,day){
 const row=newImpression(day);
 for(const k of Object.keys(row)){
  if(k==='channels'||!Number.isFinite(e[k]))continue;
  row[k]=['familiarity','trust','reputation'].includes(k)?clamp(Math.round(e[k]),k==='reputation'?-100:0,100):['contacts','replies'].includes(k)?clamp(Math.floor(e[k]),0,65535):dateValue(e[k],day);
 }
 for(const channel of PLAYER_CHANNELS){
  const t=e.channels?.[channel];
  if(t&&typeof t==='object')row.channels[channel]={received:dateValue(t.received,day),answered:dateValue(t.answered,day)};
 }
 return row;
}
function initPlayerContacts(g){
 const old=g.s.relationships.player||{},civilian={},day=dayOf(g);
 if(old.civilian&&typeof old.civilian==='object'){
  for(const [id,e] of Object.entries(old.civilian))if(person(g,id)&&e&&typeof e==='object')civilian[id]=normalizeImpression(e,day);
 }else{
  // One-time migration of the two former independent pools. Combine earned
  // progress with caps; never import Relay contacts, aliases or reputation.
  for(const channel of PLAYER_CHANNELS)for(const [id,e] of Object.entries(old[channel]||{})){
   if(!person(g,id)||!e||typeof e!=='object')continue;
   const row=normalizeImpression(e,day),prev=civilian[id];
   row.channels[channel]={received:row.received,answered:row.answered};
   if(!prev){civilian[id]=row;continue;}
   for(const k of ['familiarity','trust','reputation','contacts','replies'])
    prev[k]=clamp(prev[k]+row[k],k==='reputation'?-100:0,['contacts','replies'].includes(k)?65535:100);
   prev.first=Math.min(prev.first,row.first);
   for(const k of ['last','lastDecay','received','answered'])prev[k]=latest(prev[k],row[k]);
   Object.assign(prev.channels,row.channels);
  }
 }
 g.s.relationships.player={civilian};
}
export function playerImpression(g,id,channel='civilian'){
 const rows=g.s.relationships?.player?.civilian;
 return (channel==='civilian'||PLAYER_CHANNELS.includes(channel))&&rows&&own(rows,id)?rows[id]:null;
}
export function recordPlayerContact(g,id,channel,direction){
 if(!PLAYER_CHANNELS.includes(channel)||!person(g,id)||!['received','answered'].includes(direction)||!g.s.relationships?.player?.civilian)return false;
 const day=dayOf(g),rows=g.s.relationships.player.civilian;
 if(!own(rows,id)){
  if(direction==='answered')return false;
  rows[id]=newImpression(day);
 }
 const e=rows[id],t=e.channels[channel]??={received:null,answered:null};
 if(t[direction]===day)return false;
 if(direction==='answered'&&(t.received===null||day-t.received>7||(t.answered!==null&&t.answered>=t.received)))return false;
 t[direction]=day;e.last=day;e.lastDecay=day;
 // A genuine first event on each channel is valid, but score growth is
 // capped per resident/day across all civilian services, not per account.
 if(e[direction]!==day){
  e[direction]=day;
  if(direction==='received'){e.familiarity=clamp(e.familiarity+2);e.contacts=Math.min(65535,e.contacts+1);}
  else{e.familiarity=clamp(e.familiarity+3);e.trust=clamp(e.trust+2);e.reputation=clamp(e.reputation+1,-100,100);e.replies=Math.min(65535,e.replies+1);}
 }
 return true;
}
// Verified voluntary reports, distinct from ordinary conversation and anonymous work.
export function recordInvestigationImpression(g,id,full){
 const rows=g.s.relationships?.player?.civilian,day=dayOf(g);
 if(!rows||!person(g,id))return false;
 if(!own(rows,id))rows[id]=newImpression(day);
 const e=rows[id];if(e.lastReview===day)return false;
 e.lastReview=day;e.last=day;e.lastDecay=day;
 e.familiarity=clamp(e.familiarity+(full?4:2));e.trust=clamp(e.trust+(full?4:1));e.reputation=clamp(e.reputation+(full?3:1),-100,100);
 return true;
}
function decayPlayerContacts(g,day){
 const rows=g.s.relationships.player?.civilian||{};
 for(const [id,e] of Object.entries(rows)){
  if(!person(g,id)){delete rows[id];continue;}
  const baseDay=Math.max(e.lastDecay,e.last+21),periods=Math.floor((day-baseDay)/7);
  if(periods<=0)continue;
  e.familiarity=clamp(e.familiarity-2*periods);e.trust=clamp(e.trust-periods);e.lastDecay=baseDay+periods*7;
  if(!e.familiarity&&!e.trust&&!e.reputation&&day-e.last>90)delete rows[id];
 }
}
export function replyLikelihood(g,p,channel='mail'){
 const e=playerImpression(g,p.id,channel),s=Number.isFinite(p.persona?.sociability)?p.persona.sociability:.5;
 // Modest upside only; neutral players retain ordinary opportunities.
 return clamp(.4+.5*s+Math.min(.12,((e?.trust||0)+(e?.familiarity||0)*.4+(e?.reputation||0)*.25)/500),.1,.95);
}
export function relationshipTone(g,from,to){
 const a=person(g,from),b=person(g,to),e=relationship(g,from,to);
 if(!a||!b)return 'acquaintance';
 if(household(a,b))return 'household member';
 if(colleague(a,b))return e?.familiarity>=60&&e.trust>=45?'familiar coworker':'coworker';
 if(e?.familiarity>=60&&e.trust>=45)return 'close acquaintance';
 if(e?.familiarity>=35)return 'familiar acquaintance';
 return 'acquaintance';
}

// Modest social need from neglected established contacts; it changes choices,
// not the availability of economic or technical actions.
export function relationshipNeed(g,p){
 const day=dayOf(g);let need=0;
 for(const id of p.contacts||[]){
  const e=relationship(g,p.id,id);if(!e||e.familiarity<25)continue;
  const gap=day-(e.lastContact??e.since);
  need=Math.max(need,Math.min(1,Math.max(0,gap-3)/21)*(e.familiarity/100));
 }
 return need;
}
export function contactPriority(g,from,to){
 const e=relationship(g,from,to),day=dayOf(g);
 const gap=e?day-(e.lastContact??e.since):0;
 return relationshipWeight(g,from,to)*(1+Math.min(.5,Math.max(0,gap-3)/28));
}

// Optional, private introductions to existing public material. No invented
// stock, rewards, secrets, jobs or identity links. Called once per day by Game.
export function civilianOpportunity(g,getReferences){
 if(!g.s.relationships||g.s.busted)return false;
 const day=dayOf(g),rows=g.s.relationships.player?.civilian||{};
 const s=g.s.relationships.opportunities??={checked:null,last:null,recent:[]};
 if(s.checked===day)return false;s.checked=day;
 if(s.last!==null&&day-s.last<7)return false;
 const eligible=new Set(Object.keys(rows).filter(id=>person(g,id)?.email&&rows[id].trust>=12&&rows[id].familiarity>=25&&day-rows[id].last<=30));
 if(!eligible.size)return false;
 const candidates=getReferences().filter(x=>eligible.has(x.author)&&typeof x.url==='string'&&typeof x.title==='string'&&x.minute<=g.clock.min&&x.minute>=g.clock.min-14*DAY&&!s.recent.includes(x.url));
 if(!candidates.length)return false;
 candidates.sort((a,b)=>rows[b.author].trust-rows[a.author].trust||b.minute-a.minute||a.url.localeCompare(b.url));
 const item=candidates[0],p=person(g,item.author);
 if(!g.sendEmail(p.email,g.p.email,'Thought you might find this useful','Hi, I thought you might be interested in this public '+item.kind+': '+item.title+'.\n\n'+item.url+'\n\nNo obligation to respond.').ok)return false;
 s.last=day;s.recent.unshift(item.url);s.recent=s.recent.slice(0,24);return true;
}
