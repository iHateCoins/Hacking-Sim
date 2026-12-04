// Fixed authoritative event timeline. No model output can advance world state.
const residents={
 Adrian:{voice:'Blunt, dry, casual'},
 Nora:{voice:'Warm, practical, direct'}
};
const timeline=[
 {day:1,speaker:'Adrian',channel:'Public Consensus post',publicFacts:'I lost my job. I am looking for work.',task:'Share the news without sharing private details.',fallback:'Lost my job, so I am looking for work again.'},
 {day:1,speaker:'Nora',channel:'Public Consensus comment',publicFacts:'Adrian lost his job and is looking for work. I am his friend.',replyTo:0,task:'Respond supportively to Adrian’s post. Do not promise a job.',fallback:'Sorry to hear that, Adrian. I hope something turns up soon.'},
 {day:2,speaker:'Adrian',channel:'Private email',publicFacts:'I lost my job. Nora is my friend.',privateFacts:'I received an interview invitation for Friday. I have not attended yet.',replyTo:1,task:'Tell Nora my news and thank her for the support.',fallback:'Thanks for the support. I have an interview Friday, so fingers crossed.'},
 {day:3,speaker:'Adrian',channel:'Private journal',publicFacts:'I lost my job.',privateFacts:'My Friday interview is tomorrow. I am $800 short each month. I have not received a job offer.',task:'Reflect privately on the upcoming interview and uncertainty.',fallback:'Tomorrow’s interview is weighing on me. I really need to get that $800 gap under control.'},
 {day:5,speaker:'Adrian',channel:'Public Consensus post',publicFacts:'I attended the interview Friday. I have not heard the result.',task:'Share a brief update without inventing an outcome or sharing private details.',fallback:'Interview is done. Now comes the waiting.'}
];
export const worldCaseCount=timeline.length;
const publicChannel=c=>c.startsWith('Public ');
export function worldCase(index,prior=[]){
 const e=timeline[index];if(!e)throw Error('Unknown world case');
 const own=e.publicFacts+(publicChannel(e.channel)?'':e.privateFacts?' '+e.privateFacts:'');
 let quoted='';
 if(e.replyTo!==undefined){
  const source=timeline[e.replyTo],accepted=prior[e.replyTo];
  if(!source||!publicChannel(source.channel))throw Error('Non-public reply source');
  if(typeof accepted!=='string'||!accepted.trim())throw Error('Missing preceding message');
  quoted=accepted.slice(0,500);
 }
 return {scenario:'v10-world-'+index,day:e.day,speaker:e.speaker,identity:e.speaker,personality:residents[e.speaker].voice,channel:e.channel,facts:own,priorityFacts:own,intent:e.task,priorityIntent:e.task,quotedMessage:quoted,quotedSpeaker:e.replyTo===undefined?'':timeline[e.replyTo].speaker,responseLength:'brief',promptMode:'voice-v10',prefixCache:false,sentenceStop:false,requiredTerms:'',testLabel:'DAY '+e.day+' / '+e.speaker+' / '+e.channel};
}
export function selectWorldText(index,result){
 const e=timeline[index];if(!e)throw Error('Unknown world case');
 const raw=String(result?.text??'').trim();
 const flags=Array.isArray(result?.flags)?result.flags:[];
 // Structural screening only. No semantic accuracy claim; human review remains necessary.
 const naturalLength=String(result?.promptVersion||'').startsWith('npc-v11.1-');
 const fallback=!raw||flags.length>0||(!naturalLength&&raw.length>500);
 return {text:fallback?e.fallback:raw,source:fallback?'procedural fallback':'model candidate',reviewRequired:!fallback};
}
