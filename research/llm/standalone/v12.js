// V12 research harness: an isolated in-memory city using the production simulation.
// Only selected writing facts leave the harness; never serialize the world or resident records.
import {simulationPacket,residentVoice} from './v11.js';
const DAY=1440, own=(o,k)=>Object.hasOwn(o,k);
const eventText=Object.freeze({lostJob:'I lost my job.',foundJob:'I found a job.',changedJob:'I changed jobs.',raise:'I got a pay raise.',financialStrain:'Money has been tight.',financialRecovery:'Financial pressure has eased.'});
const achievementText=Object.freeze({save:'I reached my savings goal.',payoff:'I finished paying off my loans.',employment:'I found employment.',promotion:'I reached my salary target.',contact:'I caught up with my contacts.',upgradeCondition:'My computer is more reliable.',upgradeRam:'I reached my computer memory goal.'});
const safe=(v,n=200)=>String(v??'').replace(/<\|[^|\n]{1,80}\|>/g,'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
function relation(sim,a,b){
 if(a.household&&a.household===b.household)return 'household member';
 if(a.employer&&a.employer===b.employer)return 'coworker';
 return 'contact';
}
function observation(e){
 if(own(eventText,e.kind))return eventText[e.kind];
 if(e.kind==='achievement'&&own(achievementText,e.detail))return achievementText[e.detail];
 return null;
}
function recent(p,minute){
 return (p.experience?.events||[]).filter(e=>Number.isFinite(e.minute)&&e.minute<=minute&&e.minute>=minute-30*DAY&&observation(e)).sort((a,b)=>b.minute-a.minute);
}
function completeSentenceQuote(s,max=700){
 const v=safe(s,4000);if(v.length<=max)return v;
 const part=v.slice(0,max),end=Math.max(part.lastIndexOf('. '),part.lastIndexOf('! '),part.lastIndexOf('? '));
 return end>Math.floor(max/3)?part.slice(0,end+1):part.slice(0,part.lastIndexOf(' ')>0?part.lastIndexOf(' '):max)+'…';
}
export function createResearchCity(Game,seed){
 const key=safe(seed,48);if(!key)throw Error('Enter a seed.');
 const g=Game.newGame('research-observer',key);
 // No save, no player UI, no automatic clock loop.
 g.saveDisabled=true;
 return {g,seed:key,days:0};
}
export function advanceResearchCity(city,days){
 if(!Number.isInteger(days)||days<1||days>14||city.days+days>90)throw Error('Advance 1–14 days, up to 90 days per city.');
 for(let i=0;i<days;i++){city.g.advanceClock(DAY);city.days++;}
 return citySummary(city);
}
export function citySummary(city){
 const g=city.g,sim=g.world.sim,minute=g.clock.min;
 const residents=sim.order.map(id=>sim.people[id]).filter(p=>p&&p.age>=18);
 return {seed:city.seed,day:Math.floor(minute/DAY),advancedDays:city.days,minute,town:sim.town,population:sim.order.length,organizations:Object.keys(sim.orgs).length,adults:residents.length,withEvents:residents.filter(p=>recent(p,minute).length).length,publicPosts:(g.s.social?.posts||[]).length};
}
export function residentChoices(city){
 const g=city.g,sim=g.world.sim,minute=g.clock.min;
 return sim.order.map(id=>sim.people[id]).filter(p=>p&&p.age>=18).map(p=>({id:p.id,name:p.full,events:recent(p,minute).length,contacts:(p.contacts||[]).filter(id=>sim.people[id]?.age>=18).length})).sort((a,b)=>b.events-a.events||a.id.localeCompare(b.id));
}
function resident(city,id){
 const p=city.g.world.sim.people[id];if(!p||p.age<18)throw Error('Select an adult resident.');return p;
}
function contact(city,p,id){
 const sim=city.g.world.sim;
 const ids=(p.contacts||[]).filter(i=>i!==p.id&&sim.people[i]?.age>=18);
 const q=sim.people[id||ids[0]];if(!q||!ids.includes(q.id))throw Error('No eligible related contact.');return q;
}
export function contactChoices(city,id){
 const p=resident(city,id),sim=city.g.world.sim;
 return (p.contacts||[]).filter(i=>i!==p.id&&sim.people[i]?.age>=18).map(i=>({id:i,name:sim.people[i].full,relationship:relation(sim,p,sim.people[i])}));
}
function recentFacts(city,p){
 const g=city.g,sim=g.world.sim,minute=g.clock.min,org=sim.orgs[p.employer];
 const e=recent(p,minute)[0];
 const context=[];
 if(e)context.push('Recent experience (day '+Math.floor(e.minute/DAY)+'): '+observation(e));
 if(org)context.push('Current job: '+safe(p.role||'employee',60).replaceAll('_',' ')+' at '+safe(org.name,80)+'.');
 else context.push('Current employment: not currently employed.');
 return {context,event:e?{kind:e.kind,minute:e.minute,day:Math.floor(e.minute/DAY),description:observation(e)}:null};
}
function makeCase(city,p,packet,source,quotedMessage='',quotedSpeaker=''){
 const contextPacket={...packet,opening:''};
 const quote=completeSentenceQuote(quotedMessage);
 const summary=citySummary(city);
 return {scenario:'v12-'+source.kind,identity:p.full,channel:packet.channel,personality:packet.voice,facts:packet.context.join('\n')||'No additional circumstances supplied.',intent:packet.purpose,contextPacket,quotedMessage:quote,quotedSpeaker:safe(quotedSpeaker,64),promptMode:'simulation-v12',prefixCache:false,sentenceStop:false,outputLimit:'256',testLabel:p.full+' / '+packet.channel,simulationEvidence:{seed:summary.seed,day:summary.day,minute:summary.minute,residentId:p.id,source,...(quote?{quotedMessage:quote,quotedSpeaker:safe(quotedSpeaker,64)}:{})}};
}
export function residentCase(city,id,channel,contactId){
 const g=city.g,sim=g.world.sim,p=resident(city,id),minute=g.clock.min;
 if(channel==='Private journal'||channel==='Personal planner note'){
  const packet=simulationPacket(p,{channel,minute});
  const f=recentFacts(city,p);
  // Prioritize one actual observation and current employment; no balances or guessed family roles.
  const goal=packet.context.find(x=>x.startsWith('Goal: '));
  packet.context=[...f.context,...(goal?[goal]:[])];
  packet.purpose=channel==='Private journal'?'Reflect on your own recent life.':'Write a personal reminder about your current priority.';
  return makeCase(city,p,packet,{kind:channel==='Private journal'?'journal':'planner',event:f.event});
 }
 if(channel==='Private email'){
  const q=contact(city,p,contactId),relationship=relation(sim,p,q);
  const event=recent(p,minute)[0];
  // A selected private check-in can disclose the writer's own broad recent experience.
  // No exact balances, private correspondence or another resident's circumstances.
  const packet={channel,writer:p.full,recipient:q.full,relationship,voice:residentVoice(p),context:['I know '+q.full+' as a '+relationship+'.',...(event?[observation(event)]:[])],purpose:event?'Share a little personal news and check in with '+q.full+'.':'Check in with '+q.full+'.'};
  return makeCase(city,p,packet,{kind:'email',recipientId:q.id,relationship,event:event?{kind:event.kind,minute:event.minute,description:observation(event)}:null});
 }
 if(channel==='Public Consensus post'){
  const post=(g.s.social?.posts||[]).find(x=>x.author===p.id&&typeof x.body==='string'&&x.body.trim());
  if(!post)throw Error('This resident has no existing public post. Choose another resident or advance time.');
  const topic=completeSentenceQuote(post.body,220);
  const packet={channel,writer:p.full,voice:residentVoice(p),context:['My existing public topic: '+topic],purpose:'Write a natural post about this topic.'};
  return makeCase(city,p,packet,{kind:'public-post',postId:post.id,postMinute:post.minute,publicTopic:topic});
 }
 throw Error('Unsupported channel.');
}
// An actual contact pair. The public source comes from the city's real Consensus history.
export function connectedCases(city){
 const g=city.g,sim=g.world.sim,profiles=g.s.social?.profiles||{};
 for(const post of g.s.social?.posts||[]){
  const p=sim.people[post.author];
  if(!p||p.age<18||!post.body?.trim())continue;
  const q=(p.contacts||[]).map(id=>sim.people[id]).find(x=>x&&x.id!==p.id&&x.age>=18&&own(profiles,x.id));
  if(!q)continue;
  const a=residentCase(city,p.id,'Public Consensus post');
  const relationship=relation(sim,q,p);
  const next=prior=>{
   const packet={channel:'Public Consensus comment',writer:q.full,recipient:p.full,relationship,voice:residentVoice(q),context:['Public topic: '+a.simulationEvidence.source.publicTopic],purpose:'Reply naturally to '+p.full+' on their post.'};
   return makeCase(city,q,packet,{kind:'public-comment',recipientId:p.id,relationship,postId:a.simulationEvidence.source.postId},prior,p.full);
  };
  const last=prior=>{
   const packet={channel:'Public Consensus comment',writer:p.full,recipient:q.full,relationship:relation(sim,p,q),voice:residentVoice(p),context:['Public topic: '+a.simulationEvidence.source.publicTopic],purpose:'Reply to '+q.full+' in the same conversation.'};
   return makeCase(city,p,packet,{kind:'public-reply',recipientId:q.id,relationship:packet.relationship,postId:a.simulationEvidence.source.postId},prior,q.full);
  };
  return {first:a,next,last,fallback:a.simulationEvidence.source.publicTopic};
 }
 throw Error('No public post with an eligible related participant. Advance time or change seed.');
}
export function validEmailEnding(text,context){
 if(context.promptMode!=='simulation-v12'||context.channel!=='Private email')return false;
 const lines=text.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length<2)return false;
 const sign=lines.at(-1),writer=String(context.contextPacket?.writer||context.identity||'').trim();
 if(!writer)return false;
 const known=[writer,writer.split(/\s+/)[0]];
 if(!known.includes(sign))return false;
 const preceding=lines.at(-2);
 return /^(?:best|regards|best regards|take care|thanks|thank you|cheers|sincerely|yours|love|talk soon)[,!]?$/i.test(preceding)||/[.!?]$/.test(preceding);
}
