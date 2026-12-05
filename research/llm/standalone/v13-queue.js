// V13 shadow scheduler: game clock and decisions never depend on inference.
// Queue stores source identities, not model prompts or full resident records.
import {residentCase,publicCommentCase,observedWritingEvent} from './v12.js';
const DAY=1440;
const HIGH=new Set(['lostJob','foundJob','changedJob','raise']);
const caps={pending:32,seen:2048,audit:160};
const age={email:3*DAY,journal:3*DAY,planner:2*DAY,post:2*DAY,comment:DAY};
const channel={email:'Private email',journal:'Private journal',planner:'Personal planner note',post:'Public Consensus post',comment:'Public Consensus comment'};
const external=/\b(?:LinkedIn|Todoist|Trello|Facebook|Instagram|Twitter|TikTok|WhatsApp|Discord|Slack|Microsoft Teams|Google Docs|Gmail|Reddit|YouTube|ChatGPT)\b/i;
export function immersionFlags(text){return external.test(String(text))?['external product reference']:[];}
function keyFor(r){return JSON.stringify([r.kind,r.residentId,r.recipientId??null,r.postId??null,r.event??null,r.sourceMinute]);}
function rank(a,b){return b.priority-a.priority||a.created-b.created||a.id-b.id;}
export function collectRequests(city,from){
 const g=city.g,sim=g.world.sim,now=g.clock.min,out=[];
 const add=r=>out.push({...r,created:now,expires:r.sourceMinute+age[r.kind],key:keyFor(r)});
 const adults=id=>sim.people[id]?.age>=18;
 for(const id of sim.order){
  if(!adults(id))continue;
  const p=sim.people[id],e=observedWritingEvent(city,id);
  if(!e||e.minute<=from||e.minute>now)continue;
  const base={residentId:id,sourceMinute:e.minute,event:e};
  add({...base,kind:'journal',priority:HIGH.has(e.kind)?2:1});
  if(e.kind==='lostJob')add({...base,kind:'planner',priority:3});
  const recipientId=(p.contacts||[]).find(q=>q!==id&&adults(q));
  if(recipientId&&HIGH.has(e.kind))add({...base,kind:'email',priority:3,recipientId});
 }
 for(const p of g.s.social?.posts||[]){
  if(adults(p.author)&&p.minute>from&&p.minute<=now)add({kind:'post',priority:1,residentId:p.author,postId:p.id,sourceMinute:p.minute});
  if(!adults(p.author))continue;
  for(const c of p.comments||[])if(adults(c.author)&&c.author!==p.author&&c.minute>from&&c.minute<=now)add({kind:'comment',priority:2,residentId:c.author,recipientId:p.author,postId:p.id,sourceMinute:c.minute});
 }
 return out;
}
export function resolveRequest(city,r){
 try{
  if(r.event&&JSON.stringify(observedWritingEvent(city,r.residentId))!==JSON.stringify(r.event))return null;
  if(r.kind==='comment'){const c=publicCommentCase(city,r.postId,r.residentId,r.sourceMinute);return c.simulationEvidence.source.recipientId===r.recipientId?c:null;}
  const c=residentCase(city,r.residentId,channel[r.kind],r.recipientId,r.postId??null);
  const s=c.simulationEvidence.source;
  if(r.postId!=null&&(s.postId!==r.postId||s.postMinute!==r.sourceMinute))return null;
  if(r.recipientId&&s.recipientId!==r.recipientId)return null;
  return c;
 }catch{return null;}
}
const fingerprint=c=>JSON.stringify([c.identity,c.contextPacket,c.quotedMessage,c.quotedSpeaker,c.simulationEvidence.source]);
export function proceduralFallback(c){
 if(!c)return '';
 const s=c.simulationEvidence.source,p=c.contextPacket;
 if(s.kind==='public-post')return s.originalPost||s.publicTopic||'';
 if(s.kind==='public-comment')return s.originalComment||'';
 const event=s.event?.description||'';
 const goal=p.context.find(x=>x.startsWith('Author’s current goal: '))?.slice('Author’s current goal: '.length);
 if(s.kind==='planner')return goal?'Reminder: '+goal.replace(/\.$/,'')+'.':event||'Review my priorities.';
 if(s.kind==='email')return 'Hi '+p.recipient.split(/\s+/)[0]+',\n\n'+(event?event+' ':'')+'Hope things are going well.\n\n'+p.writer.split(/\s+/)[0];
 return [event,goal?'My current goal: '+goal.replace(/\.$/,'')+'.':''].filter(Boolean).join(' ')||'Thinking about what to do next.';
}
export class InferenceQueue{
 constructor({capacity=32,duty=.25,resolve=resolveRequest}={}){
  if(!Number.isInteger(capacity)||capacity<1||capacity>caps.pending||!Number.isFinite(duty)||duty<=0||duty>1)throw Error('Invalid queue settings');
  this.capacity=capacity;this.duty=duty;this.resolve=resolve;this.pending=[];this.active=null;this.seen=new Map();this.audit=[];this.seq=0;this.nextAt=0;
  this.stats={offered:0,queued:0,duplicates:0,generated:0,simulated:0,fallback:0,omitted:0,expired:0,overflow:0,stale:0,rejected:0,errors:0,attempted:0,busyMs:0,peakPending:0};
 }
 record(city,r,reason,c=null,result=null){
  const text=reason==='generated'?result.text:reason==='simulated'?'':proceduralFallback(c);
  const disposition=reason==='generated'||reason==='simulated'?reason:text?'fallback':'omitted';
  this.stats[disposition]++;
  if(!['generated','simulated'].includes(reason)&&Object.hasOwn(this.stats,reason))this.stats[reason]++;
  this.audit.push({id:r.id,key:r.key,kind:r.kind,priority:r.priority,residentId:r.residentId,sourceMinute:r.sourceMinute,created:r.created,expires:r.expires,finishedMinute:city.g.clock.min,reason,disposition,text,flags:result?.flags||[],generationMs:result?.generateMs??null});
  if(this.audit.length>caps.audit)this.audit.shift();
  return this.audit.at(-1);
 }
 sweep(city){
  const now=city.g.clock.min;
  for(const [key,until] of this.seen)if(until<now)this.seen.delete(key);
  const keep=[];
  for(const r of this.pending)if(r.expires<=now)this.record(city,r,'expired',this.resolve(city,r));else keep.push(r);
  this.pending=keep;
 }
 offer(city,requests){
  this.sweep(city);
  for(const raw of requests){
   this.stats.offered++;
   if(this.seen.has(raw.key)){this.stats.duplicates++;continue;}
   if(this.seen.size>=caps.seen){
    this.record(city,{...raw,id:++this.seq},'overflow',this.resolve(city,raw));continue;
   }
   this.seen.set(raw.key,raw.expires+7*DAY);
   const r={...raw,id:++this.seq};
   if(r.expires<=city.g.clock.min){this.record(city,r,'expired',this.resolve(city,r));continue;}
   this.pending.push(r);this.pending.sort(rank);
   if(this.pending.length>this.capacity){const loser=this.pending.pop();this.record(city,loser,'overflow',this.resolve(city,loser));if(loser===r)continue;}
   this.stats.queued++;this.stats.peakPending=Math.max(this.stats.peakPending,this.pending.length);
  }
 }
 claim(city,now,{allowed=true}={}){
  this.sweep(city);
  if(this.active||!allowed||now<this.nextAt)return null;
  while(this.pending.length){
   const r=this.pending.shift(),c=this.resolve(city,r);
   if(!c){this.record(city,r,'stale');continue;}
   this.stats.attempted++;
   this.active={r,c,started:now,signature:fingerprint(c)};
   return this.active;
  }
  return null;
 }
 finish(city,id,result,now){
  if(!this.active||this.active.r.id!==id)throw Error('No matching active request');
  const {r,started,signature}=this.active;this.active=null;
  const elapsed=Math.max(0,now-started);
  this.stats.busyMs+=elapsed;this.nextAt=now+elapsed*(1/this.duty-1);
  const c=this.resolve(city,r);
  if(!c||fingerprint(c)!==signature)return this.record(city,r,'stale',c,result);
  if(city.g.clock.min>=r.expires)return this.record(city,r,'expired',c,result);
  if(result?.error)return this.record(city,r,'errors',c,result);
  if(result?.simulated===true)return this.record(city,r,'simulated',c,result);
  const flags=[...(result?.flags||[]),...immersionFlags(result?.text)];
  if(!result?.text?.trim()||flags.length)return this.record(city,r,'rejected',c,{...result,flags});
  return this.record(city,r,'generated',c,result);
 }
 snapshot(now=0){return {capacity:this.capacity,duty:this.duty,pending:this.pending.length,active:this.active?.r.id??null,cooldownMs:Math.max(0,this.nextAt-now),stats:{...this.stats},audit:this.audit.slice(),pendingRequests:this.pending.map(r=>({...r}))};}
}

// Virtual-time throughput projection; no model call and no waiting.
// Advance the same simulation in daily slices, using measured representative costs.
export function projectDay(queue,city,dayIndex){
 const end=(dayIndex+1)*1440000;
 let time=Math.max(dayIndex*1440000,queue.nextAt);
 while(queue.pending.length&&time<end){
  const cost=queue.pending[0].kind==='comment'?16100:10300;
  if(time+Math.max(cost,16100)>end)break;
  const job=queue.claim(city,time);
  if(!job)break;
  const elapsed=job.r.kind==='comment'?16100:10300;
  queue.finish(city,job.r.id,{simulated:true,generateMs:elapsed},time+elapsed);
  time=queue.nextAt;
 }
}
