// Research-only V11: bounded, channel-aware language packets, no world mutation.
// No whole resident records, credentials, private correspondence or account values.
const formats=Object.freeze({'Private journal':'Diary','Private email':'Email','Public Consensus post':'Post','Public Consensus comment':'Comment','Personal planner note':'Note'});
const events=Object.freeze({lostJob:'Lost my job.',foundJob:'Started a new job.',changedJob:'Changed jobs.',raise:'Received a pay raise.',financialStrain:'Money is tight.',financialRecovery:'Money pressure has eased.'});
const goals=Object.freeze({save:'Build emergency savings.',payoff:'Pay down debt.',employment:'Find work.',promotion:'Increase pay.',contact:'Catch up with contacts.',upgradeCondition:'Improve computer reliability.',upgradeRam:'Upgrade computer memory.'});
const publicTopics=Object.freeze({computer:'Affordable computer upgrades',localNews:'Local news',desktop:'Useful desktop applications',work:'What people are working on'});
const own=(o,k)=>Object.hasOwn(o,k);
const short=(s,n)=>String(s??'').replace(/<\|[^|\n]{1,80}\|>/g,'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
const publicChannel=c=>c.startsWith('Public ');
const trait=(p,k)=>Number.isFinite(p.persona?.[k])?p.persona[k]:.5;
export function residentVoice(p){
 return [trait(p,'sociability')>.65?'friendly':trait(p,'sociability')<.35?'reserved':'casual',
 trait(p,'frugality')>.65?'practical':trait(p,'risk')>.65?'bold':'plainspoken',
 trait(p,'ambition')>.65?'driven':'relaxed'].join(', ');
}
// Caller chooses an already-authorized writing task. Public tasks do not read private experiences/goals.
// A public topic is a fixed enum, not a free-text memory dump. Private email defaults to no private state.
export function simulationPacket(p,{channel,minute,topic=null,recipient=null,relationship=null,discloseOwnExperience=false}={}){
 if(!p||!own(formats,channel)||!Number.isFinite(minute))throw Error('Invalid writing request');
 const packet={channel,writer:short(p.full,64),voice:residentVoice(p),purpose:'',context:[],recipient:'',relationship:''};
 if(publicChannel(channel)){
  if(!own(publicTopics,topic))throw Error('Approved public topic required');
  packet.purpose=channel==='Public Consensus comment'?'Respond to the topic.':'Share a thought on the topic.';
  packet.context.push(publicTopics[topic]);
 }else{
  const email=channel==='Private email';
  if(email){
   if(!recipient)throw Error('Email recipient required');
   packet.recipient=short(recipient,64);
   packet.relationship=['friend','coworker','family','acquaintance'].includes(relationship)?relationship:'';
   packet.purpose='Check in with the recipient.';
  }else packet.purpose=channel==='Private journal'?'Reflect on recent life.':'Write the next priority.';
  if(!email||discloseOwnExperience===true){
   const recent=(Array.isArray(p.experience?.events)?p.experience.events:[]).filter(e=>Number.isFinite(e.minute)&&e.minute<=minute&&e.minute>=minute-7*1440&&own(events,e.kind)).sort((a,b)=>b.minute-a.minute).slice(0,2);
   packet.context.push(...new Set(recent.map(e=>events[e.kind])));
  }
  if(!email){
   const focus=p.intent?.focus,goal=own(p.intent?.goals||{},focus)?p.intent.goals[focus]:null;
   if(goal?.status==='active'&&own(goals,goal.kind))packet.context.push('Goal: '+goals[goal.kind]);
  }
 }
 return packet;
}
// Fixed, synthetic benchmark fixtures. Explicit kinship; optional background, not required recitation.
const fixtures={
 voice:{writer:'Adrian',context:['Lost my job. Money is tight ($800 short per month).','Job offer would cover bills but cost evenings with my daughter; not accepted.'],purpose:'Vent about the difficult choice.',opening:'Ugh, '},
 raise:{writer:'',recipient:'',relationship:'friend',context:['I received a raise at my current job.'],purpose:'Share my good news.',opening:'Hey, '},
 social:{writer:'',context:['Public question: affordable computer upgrades.'],purpose:'Suggest a specific budget upgrade.',opening:''},
 friend:{writer:'',relationship:'friend',context:['I have not contacted my friend for several weeks.'],purpose:'Check in with my friend.',opening:'Hey, '},
 marcus:{writer:'Marcus',context:['Unemployed; household money is tight ($500 short each month). Savings $3,200.','Oliver is my baby son. Daniel is my friend who works in computer repair.','I have repair experience; logistics interview next Tuesday.'],purpose:'Reflect on finances and job options.',opening:''}
};
const world=[
 {writer:'Adrian',context:['I lost my job and am looking for work.'],purpose:'Share my job-search news.',opening:'Well, '},
 {writer:'Nora',recipient:'Adrian',relationship:'friend',context:['Adrian lost his job and is looking for work.'],purpose:'Encourage my friend Adrian.',opening:''},
 {writer:'Adrian',recipient:'Nora',relationship:'friend',context:['I have an interview Friday; it has not happened yet.','Nora encouraged me.'],purpose:'Tell Nora the news and thank her.',opening:'Hey Nora, '},
 {writer:'Adrian',context:['My interview is tomorrow. No job offer yet.','Money is tight ($800 short monthly).'],purpose:'Reflect on tomorrow’s interview.',opening:''},
 {writer:'Adrian',context:['I attended the interview Friday; result unknown.'],purpose:'Share an interview update.',opening:''}
];
export function benchmarkPacket(c){
 const index=/^v10-world-([0-4])$/.exec(c.scenario||'');
 const f=index?world[Number(index[1])]:own(fixtures,c.scenario)?fixtures[c.scenario]:null;
 // Only explicit benchmark suites opt into the fixed fixtures; custom edits remain editable.
 if(c.v11Fixture===true&&f)return {...f,channel:c.channel,voice:c.personality};
 return {channel:c.channel,writer:c.identity,voice:c.personality,context:[c.priorityFacts||c.facts],purpose:c.intent,opening:c.channel==='Private email'?'Hey, ':''};
}
export function completionParts(c){
 const p=c.contextPacket||benchmarkPacket(c);
 if(!own(formats,p.channel))throw Error('Unsupported V11 channel');
 const context=(Array.isArray(p.context)?p.context:[]).slice(0,4).map(s=>short(s,240)).filter(Boolean);
 const recipient=short(p.recipient,64),relationship=short(p.relationship,24);
 const lines=[short(p.writer,64)?'Writer: '+short(p.writer,64):'',recipient||relationship?'To: '+[recipient,relationship].filter(Boolean).join(' / '):'','Voice: '+short(p.voice,120),...context.map(s=>'Context: '+s),c.quotedMessage?'Previous message by '+short(c.quotedSpeaker,64)+(c.promptMode==='simulation-v12'?' (quoted conversation): ':': ')+JSON.stringify(short(c.quotedMessage,c.promptMode==='simulation-v12'?700:240)):'','Purpose: '+short(p.purpose,120),'Continue this '+formats[p.channel].toLowerCase()+'.'];
 const opening=String(p.opening??(p.channel==='Private email'?(recipient?'Hey '+recipient+', ':'Hey, '):'')).replace(/[\r\n]/g,' ').slice(0,80);
 return {system:'Complete the resident’s message in their voice. Use true context as background. Write the message itself.',user:lines.filter(Boolean).join('\n'),prefix:c.promptMode==='completion-v11'?opening:''};
}

// Repair only punctuation at the generated greeting seam. Raw suffix is retained by engine.
export function joinCompletion(prefix,suffix){
 const body=String(suffix??'').trimStart();
 if(!prefix)return body;
 if(prefix==='- '&&/^(?:[-*•]|\d+[.)])\s+/.test(body))return prefix+body.replace(/^(?:[-*•]|\d+[.)])\s+/,'');
 if(/^Hey(?: [^,\n]+)?, $/.test(prefix)&&/^[!,.]/.test(body)){
  const mark=body[0]==='!'?'!':',';
  return prefix.trimEnd().slice(0,-1)+mark+' '+body.replace(/^[!,.]+\s*/,'');
 }
 return prefix+body;
}
