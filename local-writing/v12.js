// V12 research harness: an isolated in-memory city using the production simulation.
// Only selected writing facts leave the harness; never serialize the world or resident records.
import {simulationPacket} from './v11.js';
import {writingProfile,relativeDate,relevantExperience,publicTopic,freshPublicPost,conversationAttitude,topicGrounding} from './v12-writing.js';
const DAY=1440, own=(o,k)=>Object.hasOwn(o,k);
const eventText=Object.freeze({lostJob:'I lost my job.',foundJob:'I found a job.',changedJob:'I changed jobs.',raise:'I got a pay raise.',financialStrain:'Money has been tight.',financialRecovery:'Financial pressure has eased.'});
const achievementText=Object.freeze({save:'I reached my savings goal.',payoff:'I finished paying off my loans.',employment:'I found employment.',promotion:'I reached my salary target.',contact:'I caught up with my contacts.',upgradeCondition:'My computer is more reliable.',upgradeRam:'I reached my computer memory goal.'});
const safe=(v,n=200)=>String(v??'').replace(/<\|[^|\n]{1,80}\|>/g,'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
function relation(sim,a,b){
 if(a.household&&a.household===b.household)return 'household member';
 if(a.employer&&a.employer===b.employer)return 'coworker';
 const e=a.relationships?.[b.id];
 return e?.familiarity>=60&&e.trust>=45?'close acquaintance':e?.familiarity>=35?'familiar acquaintance':'contact';
}
function observation(e){
 if(own(eventText,e.kind))return eventText[e.kind];
 if(e.kind==='achievement'&&own(achievementText,e.detail))return achievementText[e.detail];
 return null;
}
function recent(p,minute){
 return relevantExperience(p.experience?.events,minute,!!p.employer,observation);
}
function completeSentenceQuote(s,max=700){
 const v=safe(s,4000);if(v.length<=max)return v;
 const part=v.slice(0,max),end=Math.max(part.lastIndexOf('. '),part.lastIndexOf('! '),part.lastIndexOf('? '));
 return end>Math.floor(max/3)?part.slice(0,end+1):part.slice(0,part.lastIndexOf(' ')>0?part.lastIndexOf(' '):max)+'…';
}
export function createResearchCity(Game,seed,sources={}){
 const key=safe(seed,48);if(!key)throw Error('Enter a seed.');
 const g=Game.newGame('research-observer',key);
 // No save, no player UI, no automatic clock loop.
 g.saveDisabled=true;
 return {g,seed:key,days:0,sources};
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
 return sim.order.map(id=>sim.people[id]).filter(p=>p&&p.age>=18).map(p=>({id:p.id,name:p.full,events:recent(p,minute).length,eventKind:recent(p,minute)[0]?.kind||'',style:writingProfile(city.seed,p.id).id,contacts:(p.contacts||[]).filter(id=>sim.people[id]?.age>=18).length})).sort((a,b)=>b.events-a.events||a.id.localeCompare(b.id));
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
function ownEvent(p,e,minute){return 'Author’s recent experience: '+observation(e);}
export function observedWritingEvent(city,id){const p=city.g.world.sim.people[id];const e=p&&p.age>=18?recent(p,city.g.clock.min)[0]:null;return e?{kind:e.kind,minute:e.minute,description:observation(e)}:null;}
function currentEmployment(p,sim){const org=sim.orgs[p.employer];return org?'Author’s current job: '+safe(p.role||'employee',60).replaceAll('_',' ')+' at '+safe(org.name,80)+'.':'Author is currently unemployed.';}
function recentFacts(city,p){
 const g=city.g,sim=g.world.sim,minute=g.clock.min;
 const e=recent(p,minute)[0];
 const context=[currentEmployment(p,sim)];
 if(e)context.push(ownEvent(p,e,minute));
 return {context,event:e?{kind:e.kind,minute:e.minute,day:Math.floor(e.minute/DAY),description:observation(e)}:null};
}
function makeCase(city,p,packet,source,quotedMessage='',quotedSpeaker=''){
 const profile=writingProfile(city.seed,p.id);
 const contextPacket={...packet,voice:profile.description,opening:''};
 const quote=completeSentenceQuote(quotedMessage);
 const summary={seed:city.seed,day:Math.floor(city.g.clock.min/DAY),minute:city.g.clock.min};
 return {scenario:'v12-'+source.kind,identity:p.full,channel:packet.channel,personality:contextPacket.voice,facts:packet.context.join('\n')||'No additional circumstances supplied.',intent:packet.purpose,contextPacket,quotedMessage:quote,quotedSpeaker:safe(quotedSpeaker,64),promptMode:'simulation-v13',prefixCache:false,sentenceStop:false,outputLimit:'256',testLabel:p.full+' / '+packet.channel,simulationEvidence:{seed:summary.seed,day:summary.day,minute:summary.minute,residentId:p.id,writingProfile:profile,source,...(quote?{quotedMessage:quote,quotedSpeaker:safe(quotedSpeaker,64)}:{})}};
}
export function residentCase(city,id,channel,contactId,postId=null){
 const g=city.g,sim=g.world.sim,p=resident(city,id),minute=g.clock.min;
 if(channel==='Private journal'||channel==='Personal planner note'){
  const packet=simulationPacket(p,{channel,minute});
  const f=recentFacts(city,p);
  // Prioritize one actual observation and current employment; no balances or guessed family roles.
  const goal=packet.context.find(x=>x.startsWith('Goal: '));
  packet.context=[...f.context,...(goal?['Author’s current goal: '+goal.slice(6)]:[])];
  packet.purpose=channel==='Private journal'?'Reflect privately on your own situation.':'Note a practical next step based on your current circumstances.';
  return makeCase(city,p,packet,{kind:channel==='Private journal'?'journal':'planner',event:f.event});
 }
 if(channel==='Private email'){
  const q=contact(city,p,contactId),relationship=relation(sim,p,q);
  const event=recent(p,minute)[0];
  // A selected private check-in can disclose the writer's own broad recent experience.
  // No exact balances, private correspondence or another resident's circumstances.
  const packet={channel,writer:p.full,recipient:q.full,relationship,context:[currentEmployment(p,sim),...(event?[ownEvent(p,event,minute)]:[])],purpose:event?'Tell '+q.full+' about your own news and check in.':'Check in with '+q.full+'.'};
  return makeCase(city,p,packet,{kind:'email',recipientId:q.id,relationship,emailKind:'initiate',event:event?{kind:event.kind,minute:event.minute,description:observation(event)}:null});
 }
 if(channel==='Public Consensus post'){
  const post=(g.s.social?.posts||[]).filter(x=>x.author===p.id&&(postId===null||x.id===postId)&&freshPublicPost(x,minute)).sort((a,b)=>b.minute-a.minute||Number(!!a.reference)-Number(!!b.reference))[0];
  if(!post)throw Error('This resident has no substantive public post from the last seven days. Choose another resident or advance time.');
  const resolved=publicTopic(post),topic=completeSentenceQuote(resolved.text,220),publicFacts=topicGrounding(topic,g,city.sources);
  const packet={channel,writer:p.full,context:['Public topic: '+topic,...publicFacts],purpose:resolved.kind==='shared-title'?'Share interest in this linked title without claiming to know its contents.':'Share a thought or ask a question about this topic.'};
  return makeCase(city,p,packet,{kind:'public-post',postId:post.id,postMinute:post.minute,publicTopic:topic,topicKind:resolved.kind,publicFacts,originalPost:safe(post.body,360)});
 }
 throw Error('Unsupported channel.');
}
// An actual contact pair. The public source comes from the city's real Consensus history.
export function connectedCases(city){
 const g=city.g,sim=g.world.sim,profiles=g.s.social?.profiles||{};
 for(const post of [...(g.s.social?.posts||[])].filter(x=>freshPublicPost(x,g.clock.min)).sort((a,b)=>b.minute-a.minute||Number(!!a.reference)-Number(!!b.reference))){
  const p=sim.people[post.author];
  if(!p||p.age<18||!post.body?.trim())continue;
  const q=(p.contacts||[]).map(id=>sim.people[id]).filter(x=>x&&x.id!==p.id&&x.age>=18&&own(profiles,x.id)).sort((a,b)=>Number(writingProfile(city.seed,a.id).id===writingProfile(city.seed,p.id).id)-Number(writingProfile(city.seed,b.id).id===writingProfile(city.seed,p.id).id))[0];
  if(!q)continue;
  const a=residentCase(city,p.id,'Public Consensus post',null,post.id);
  const relationship=relation(sim,q,p);
  const next=prior=>{
   const packet={channel:'Public Consensus comment',writer:q.full,recipient:p.full,relationship,context:['Public topic: '+a.simulationEvidence.source.publicTopic,...a.simulationEvidence.source.publicFacts],attitude:conversationAttitude(city.seed,q.id,post.id,1),purpose:'Reply naturally to '+p.full+' on their post.'};
   return makeCase(city,q,packet,{kind:'public-comment',recipientId:p.id,relationship,postId:a.simulationEvidence.source.postId,publicTopic:a.simulationEvidence.source.publicTopic,topicKind:a.simulationEvidence.source.topicKind,publicFacts:a.simulationEvidence.source.publicFacts,attitude:packet.attitude},prior,p.full);
  };
  const last=prior=>{
   const packet={channel:'Public Consensus comment',writer:p.full,recipient:q.full,relationship:relation(sim,p,q),context:['Public topic: '+a.simulationEvidence.source.publicTopic,...a.simulationEvidence.source.publicFacts],attitude:conversationAttitude(city.seed,p.id,post.id,2),purpose:'Reply to '+q.full+' in the same conversation.'};
   return makeCase(city,p,packet,{kind:'public-reply',recipientId:q.id,relationship:packet.relationship,postId:a.simulationEvidence.source.postId,publicTopic:a.simulationEvidence.source.publicTopic,topicKind:a.simulationEvidence.source.topicKind,publicFacts:a.simulationEvidence.source.publicFacts,attitude:packet.attitude},prior,q.full);
  };
  return {first:a,next,last,fallback:a.simulationEvidence.source.publicTopic};
 }
 throw Error('No public post with an eligible related participant. Advance time or change seed.');
}
export function validEmailEnding(text,context){
 if(!['simulation-v12','simulation-v12.1','simulation-v12.2','simulation-v13','simulation-v14.2','simulation-v14.3.1','simulation-v14.3.2'].includes(context.promptMode)||context.channel!=='Private email')return false;
 const lines=text.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length<2)return false;
 const sign=lines.at(-1),writer=String(context.contextPacket?.writer||context.identity||'').trim();
 if(!writer)return false;
 const known=[writer,writer.split(/\s+/)[0]];
 if(!known.some(n=>n.toLowerCase()===sign.toLowerCase()))return false;
 const preceding=lines.at(-2);
 return /^(?:best|regards|best regards|take care|thanks|thank you|cheers|sincerely|yours|love|talk soon)[,!]?$/i.test(preceding)||/[.!?]$/.test(preceding);
}

// Rephrase an already-observed public comment; do not create a new social action.
// The real parent and comment must still exist, with their original author identities.
export function publicCommentCase(city,postId,id,minute){
 const g=city.g,sim=g.world.sim;
 const p=resident(city,id),post=(g.s.social?.posts||[]).find(x=>x.id===postId);
 if(!post||!freshPublicPost(post,g.clock.min)||post.author===id)throw Error('Public conversation no longer available');
 const q=resident(city,post.author);
 const comment=(post.comments||[]).find(x=>x.author===id&&x.minute===minute);
 if(!comment?.body?.trim())throw Error('Original comment unavailable');
 const base=residentCase(city,q.id,'Public Consensus post',null,postId).simulationEvidence.source;
 const relationship=relation(sim,p,q);
 const packet={channel:'Public Consensus comment',writer:p.full,recipient:q.full,relationship,context:['Public topic: '+base.publicTopic,...base.publicFacts],attitude:conversationAttitude(city.seed,p.id,post.id,1),purpose:'Respond to the public post.'};
 return makeCase(city,p,packet,{kind:'public-comment',recipientId:q.id,relationship,postId,postMinute:post.minute,commentMinute:minute,originalComment:safe(comment.body,360),publicTopic:base.publicTopic,topicKind:base.topicKind,publicFacts:base.publicFacts,attitude:packet.attitude},post.body,q.full);
}

// V14.3 creates new public writing from a simulation-selected topic or existing
// NPC public post. It never imports private experience, mail, goals or contacts.
export function scheduledPublicCase(city,id,{kind,topic=null,postId=null}){
 const g=city.g,s=g.s.social,p=resident(city,id);
 if(!s||!own(s.profiles,id))throw Error('No public profile');
 if(kind==='post'){
  if(typeof topic!=='string'||!topic.trim()||topic.length>220)throw Error('No selected public topic');
  const publicFacts=topicGrounding(topic,g,city.sources);
  const packet={channel:'Public Consensus post',writer:p.full,context:['Public topic: '+topic,...publicFacts],purpose:'Share a thought or ask a relevant question on this topic.'};
  return makeCase(city,p,packet,{kind:'public-post',publicTopic:topic,publicFacts,originalPost:topic});
 }
 if(kind!=='comment')throw Error('Unknown public writing kind');
 const post=s.posts.find(x=>x.id===postId),q=post&&g.world.sim.people[post.author];
 if(!post||!q||q.age<18||q.id===id||!own(s.profiles,q.id)||!freshPublicPost(post,g.clock.min)||post.comments.length>=12||post.comments.some(x=>x.author===id))throw Error('Public parent unavailable');
 const resolved=publicTopic(post),subject=completeSentenceQuote(resolved.text,220),publicFacts=topicGrounding(subject,g,city.sources);
 const packet={channel:'Public Consensus comment',writer:p.full,recipient:q.full,context:['Public topic: '+subject,...publicFacts],attitude:conversationAttitude(city.seed,id,post.id,1),purpose:'Respond to this public message.'};
 return makeCase(city,p,packet,{kind:'public-comment',recipientId:q.id,postId:post.id,postMinute:post.minute,publicTopic:subject,topicKind:resolved.kind,publicFacts,originalComment:'Interested to hear other perspectives on this.'},post.body,q.full);
}
