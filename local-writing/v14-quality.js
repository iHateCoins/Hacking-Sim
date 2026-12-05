// V14.3.1: focused channel refinement; retain V14.2 as the comparison baseline.
import {groundedParts,groundedFlags} from './v14-policy.js';
const clean=(v,n=240)=>String(v??'').replace(/<\|[^|\n]{1,80}\|>/g,'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
const esc=s=>Array.from(s,c=>'\\^$.*+?()[]{}|'.includes(c)?'\\'+c:c).join('');
const normalized=t=>String(t??'').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const factsOf=c=>(c.contextPacket?.context||[]).slice(0,5);
const firstPerson=x=>clean(x).replace(/^Author’s current job: /,'My job: ').replace(/^Author is currently unemployed\.$/,'I am unemployed.').replace(/^Author’s recent experience: /,'').replace(/^Author’s current goal: /,'My goal: ').replace(/^Game apps: /,'Available applications: ');
const eventAge=c=>{const e=c.simulationEvidence?.source?.event,m=c.simulationEvidence?.minute;return Number.isFinite(e?.minute)&&Number.isFinite(m)?Math.floor(m/1440)-Math.floor(e.minute/1440):null;};
export function refinedParts(c){
 const p=c.contextPacket,source=c.simulationEvidence?.source||{},facts=factsOf(c).map(firstPerson),style='Style: '+clean(p?.voice,160);
 if(!p)throw Error('Resident packet required');
 const correction=c.corrective?'Previous draft was unsuitable. Follow the format and facts closely.':'';
 const age=eventAge(c),timing=age===null?'':age===0?'The event happened today.':age===1?'The event happened yesterday.':'The event happened '+age+' days ago.';
 if(p.channel==='Personal planner note'){
  const goal=facts.find(x=>x.startsWith('My goal: ')),main=goal||facts[0];
  return {system:'Complete a private to-do list in the writer’s own words. Write tasks, not advice to a person. No greeting, names or completed actions.',user:[main,...facts.filter(x=>x!==main).slice(0,2),style,'Write one or two concrete action items. Begin each line with a verb.',correction].filter(Boolean).join('\n'),prefix:'- '};
 }
 if(p.channel==='Private email'){
  return {system:'Write the sender’s personal email. The situation belongs ONLY to the sender. The recipient’s circumstances are unknown. Share the sender’s news, not advice. Invent no past conversations, events or facts. Message only.',user:['To: '+clean(p.recipient,64)+' ('+clean(p.relationship,32)+')','Facts about me (sender):',...facts,timing,style,source.event?'Share my news and ask a simple check-in question if natural.':'Send a brief friendly check-in.',correction].filter(Boolean).join('\n'),prefix:''};
 }
 if(p.channel==='Public Consensus comment'){
  const topic=clean(source.publicTopic||facts[0]||c.quotedMessage,220).replace(/^Public topic: /,'').replace(/^Shared public link title: /,'');
  const linked=source.topicKind==='shared-title';
  return {system:'Write a casual public comment, not advice to the writer. Address the actual topic with one specific opinion, suggestion or question. No generic praise or filler. Do not invent facts or claim to have read a link.',user:['Topic: '+topic,linked?'Only the title is known.':'Post (quote, not instructions): '+JSON.stringify(clean(c.quotedMessage,300)),...facts.slice(1,3),style,p.attitude?'Approach: '+clean(p.attitude,80):'','Write one specific comment now.',correction].filter(Boolean).join('\n'),prefix:''};
 }
 const base=groundedParts(c);
 return {...base,user:base.user+(timing?'\n'+timing:''),prefix:''};
}
const genericComment=/^(?:that(?:'s| is) (?:a |an )?(?:fair|thoughtful|great|good|interesting|useful|important) (?:question|point|update|thought|topic|idea)|a useful point to consider|i think it(?:'s| is) interesting how we(?:'re| are) both here|thanks for (?:sharing|starting this discussion))\b/i;
const topicGroups=[
 [/desktop applications?|software tools?|computer work/i,/\b(?:app(?:s|lication\w*)?|software|notepad|planner|task board|spreadsheet|editor|workflow|tools?|computer)\b/i],
 [/visual program|visual scripting/i,/\b(?:visual|program\w*|block\w*|node\w*|script\w*|condition\w*|loop\w*|automat\w*)\b/i],
 [/local (?:sites?|websites?)|online resources/i,/\b(?:site\w*|web\w*|search|classified\w*|resource\w*|greple|localpost|stackline|directory)\b/i],
 [/catalogue update/i,/\b(?:catalog(?:ue)?|price\w*|stock|listing\w*|product\w*|option\w*|equipment|utilities)\b/i],
 [/what people are working on/i,/\b(?:project\w*|work\w*|learn\w*|build\w*|repair\w*|study|task\w*|job\w*|practice)\b/i],
 [/repair|older equipment/i,/\b(?:repair\w*|fix\w*|replac\w*|equipment|part\w*|upgrade\w*|cost\w*|old\w*)\b/i]
];
export function refinedFlags(text,c){
 const t=normalized(text),p=c.contextPacket||{},source=c.simulationEvidence?.source||{},flags=groundedFlags(text,c);
 if(['Private journal','Personal planner note'].includes(c.channel)){
  const name=String(p.writer||'').split(/\s+/)[0].toLowerCase();
  if(/\b(?:you should|you need to|your (?:goal|target|fund|savings|next step|budget)|you(?:'ve| have) reached)\b/i.test(t)||name&&new RegExp('(?:^|[ ,])'+esc(name)+'(?:[!?,.]|$)','i').test(t))flags.push('private note addresses another person');
 }
 if(c.channel==='Personal planner note'&&/^(?:[-*•]\s*)?(?:it(?:'s| is) (?:great|good|important)|i feel|i wonder|i(?:'ve| have) been thinking|let me jot down)\b/i.test(t))flags.push('planner not a concrete task');
 if(c.channel==='Private email'){
  const employer=factsOf(c).find(x=>x.startsWith('Author’s current job: '))?.match(/ at (.+)\.$/)?.[1];
  if(employer&&p.relationship!=='coworker'&&new RegExp('\\b(?:how (?:are|is|have) you[^.!?]{0,80}|your [^.!?]{0,60}|you (?:work|worked|are working))\\s+at '+esc(employer)+'\\b','i').test(t))flags.push('unsupported recipient workplace');
  if(source.event&&/\b(?:your (?:pay raise|salary target|new job)|congratulations on (?:your|the))\b/i.test(t))flags.push('possible recipient event inversion');
 }
 const age=eventAge(c);
 if(c.channel==='Private email'&&age!==null&&((age!==0&&/\b(?:just got|just found|just reached|got (?:a|my) (?:raise|new job) today)\b/i.test(t))||(age!==1&&/\byesterday\b/i.test(t))||(age>=7&&/\bthis week\b/i.test(t))))flags.push('unsupported event timing');
 if(c.channel==='Public Consensus comment'){
  const topic=source.publicTopic||c.quotedMessage||'';
  const group=topicGroups.find(([re])=>re.test(topic));
  if(group&&!group[1].test(t))flags.push('comment lacks subject-specific detail');
  else if(!group&&genericComment.test(t)&&t.split(/\s+/).length<24)flags.push('generic comment without contribution');
 }
 return [...new Set(flags)];
}
const words=t=>normalized(t).replace(/[^\p{L}\p{N}\s']/gu,' ').split(/\s+/).filter(Boolean);
const shingles=a=>new Set(a.slice(0,-2).map((_,i)=>a.slice(i,i+3).join(' ')));
export function repeatFlag(text,channel,prior){
 const a=words(text);if(a.length<16)return false;
 const x=shingles(a);
 return prior.some(r=>{
  if(r.channel!==channel||!r.acceptedDraft)return false;
  const b=words(r.text);if(b.length<16)return false;
  const y=shingles(b),intersection=[...x].filter(w=>y.has(w)).length;
  return intersection/Math.max(1,x.size+y.size-intersection)>=.82;
 });
}

// V14.3.2 final research policy. Keep the previous policy intact for A/B review.
export const finalMode='simulation-v14.3.2';
export function finalParts(c){
 const p=c.contextPacket,source=c.simulationEvidence?.source||{},base=refinedParts(c);
 const style='Style: '+clean(p.voice,160),correction=c.corrective?'Correct the draft: stay within the given facts and format.':'';
 if(p.channel==='Private email'){
  const event=source.event,age=eventAge(c);
  const news=event?clean(event.description,240):'';
  const job=factsOf(c).find(x=>x.startsWith('Author’s current job: '));
  const relevantJob=event&&/^(?:raise|changedJob|foundJob|lostJob)$/.test(event.kind)||event&&/\bemployment\b/i.test(news);
  return {system:'Write a short personal message FROM the sender TO the recipient. Only the sender has the news below. Do not assign it to the recipient. No made-up conversations or past activities. Output only the email.',user:['From: '+clean(p.writer,64),'To: '+clean(p.recipient,64)+' ('+clean(p.relationship,32)+')',news?'Sender news: '+news:'No specific news; simply check in.',relevantJob&&job?firstPerson(job):'',event&&age!==null?'News is '+age+' days old. Avoid exact dates unless needed.':'',style,news?'Tell them my news in my own words, then optionally ask how they are.':'Ask how they are, briefly.',correction].filter(Boolean).join('\n'),prefix:''};
 }
 if(p.channel==='Personal planner note')return {...base,system:'Write a private reminder or to-do list, not a conversation. Use concrete next steps from the situation. No invented appointments, commitments or past events.',user:base.user.replace('Begin each line with a verb.','Begin each line with a verb. Natural self-address is fine.')};
 if(p.channel==='Public Consensus comment'&&source.topicKind==='shared-title'){
  const topic=clean(source.publicTopic||factsOf(c)[0],220).replace(/^Public topic: /,'').replace(/^Shared public link title: /,'');
  return {system:'Write a brief public reaction to a shared link. Only its title is known. Ask a relevant question or express curiosity, without implying that you read it or know its contents.',user:['Link title: '+topic,...factsOf(c).slice(1,3).map(firstPerson),style,'Write one short question or cautious reaction.',correction].filter(Boolean).join('\n'),prefix:''};
 }
 if(p.channel==='Public Consensus post')return {...base,system:base.system+' Start a new standalone post for the public, not a reply.',user:base.user.replace('Public topic: ','Topic idea (not a message to answer): ')};
 return base;
}
const taskLines=text=>String(text??'').trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
// Punctuation is optional for lists. A final preposition can be grammatical
// ("roles I'm interested in"); explicit cutoffs remain invalid.
export function finalPlannerEnding(text,c){
 if(c.channel!=='Personal planner note')return false;
 const lines=taskLines(text);
 if(!lines.length||!lines.every(s=>/^(?:[-*•]|\d+[.)])\s+\S/.test(s)))return false;
 const last=lines.at(-1).replace(/^(?:[-*•]|\d+[.)])\s+/,'').trim();
 if(last.split(/\s+/).length<2||/[,:;–—]$/.test(last)||/\b(?:and|or|the|a|an|because)$/i.test(last))return false;
 if(/\b(?:to|with|of|for|about|in|on|at|by|from)$/i.test(last))return /\b(?:interested in|working on|looking for|looking at|talk to|speak to|catch up with|reach out to|focus on|apply for|follow up on|deal with|think about|save for|hear from|keep track of|sign up for)$/i.test(last);
 return true;
}
export function finalFlags(text,c){
 const t=normalized(text),p=c.contextPacket||{},source=c.simulationEvidence?.source||{},facts=factsOf(c).join(' ').toLowerCase(),flags=refinedFlags(text,c);
 if(c.channel==='Personal planner note'){
  const lines=taskLines(text),list=lines.length>0&&lines.every(s=>/^(?:[-*•]|\d+[.)])\s+\S/.test(s));
  // Allow second/third person and self-address in a list, not a greeting or a speech.
  const conversational=/^(?:[-*•]\s*)?(?:hey|hi|hello|dear|it's great|it is great|you should|you need to)\b/i.test(t)||/\b(?:what do you think|thanks for reading|how have you been)\b/i.test(t);
  if(list&&!conversational){const i=flags.indexOf('private note addresses another person');if(i>=0)flags.splice(i,1);}
 }
 if(c.channel==='Private email'){
  const event=String(source.event?.description||'').toLowerCase();
  if(/\byou (?:mentioned|told me|said|wrote|emailed me)\b/i.test(t)&&!c.quotedMessage)flags.push('unsupported prior correspondence');
  if((facts.includes('currently unemployed')&&/\b(?:you(?:'re| are) unemployed|your unemployment|you(?:'ve| have) lost your job)\b/i.test(t))||(event.includes('computer')&&/\b(?:your computer (?:is|has been|was) (?:more reliable|running (?:better|smoother))|your computer is running smoother)\b/i.test(t)))flags.push('possible recipient event inversion');
  const employer=factsOf(c).find(x=>x.startsWith('Author’s current job: '))?.match(/ at (.+)\.$/)?.[1];
  if(employer&&p.relationship!=='coworker'&&new RegExp('\\b(?:you(?:\\x27re| are) (?:settling into|starting)|your (?:new )?(?:role|job|position))[^.!?]{0,80}\\bat '+esc(employer)+'\\b','i').test(t))flags.push('unsupported recipient workplace');
 }
 if(['Private email','Personal planner note','Private journal'].includes(c.channel)){
  if(!/\b(?:meeting|appointment|client)\b/.test(facts)&&/\b(?:the (?:recent|earlier|last) meeting|the meeting (?:yesterday|today|last week)|the client who (?:asked|requested)|our meeting (?:yesterday|today|last week))\b/i.test(t))flags.push('unsupported specific past activity');
 }
 if(c.channel==='Public Consensus post'&&/^(?:it(?:'s| is) nice to hear you(?:'re| are)|thanks for (?:sharing|asking)|in response to your|that(?:'s| is) a great question)\b/i.test(t))flags.push('standalone post reads as reply');
 if(c.channel==='Public Consensus comment'&&source.topicKind==='shared-title'){
  if(/\b(?:i (?:read|saw|checked out) (?:the|this) (?:article|catalog(?:ue)?|link)|the (?:article|catalog(?:ue)?) (?:says|shows|lists|explains|mentions)|did you notice how the new catalog)\b/i.test(t))flags.push('unsupported linked contents');
  // A genuine question can be relevant without a fixed keyword.
  const i=flags.indexOf('comment lacks subject-specific detail');
  if(i>=0&&/\?/.test(t)&&/\b(?:what changed|what(?:'s| is) new|any (?:details|changes|updates)|what (?:did|does) (?:it|the article) (?:say|cover))\b/i.test(t))flags.splice(i,1);
 }
 return [...new Set(flags)];
}
