// V14.2: channel-specific, grounded text and device-neutral scheduling policy.
const clean=(v,n)=>String(v??'').replace(/<\|[^|\n]{1,80}\|>/g,'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
const rules={
 'Private journal':'Write my private diary in first person. Reflect on my situation; no greeting, audience, or questions to a reader. Usually 2–4 sentences.',
 'Private email':'Write a personal email to the named recipient. My news is about me. Ask how they are if useful. Usually 1–4 sentences.',
 'Public Consensus post':'Write a brief public post on the supplied topic. Share a thought or ask a relevant question. Usually 1–3 sentences.',
 'Public Consensus comment':'Reply directly to the quoted public message with a relevant thought. Usually 1–2 sentences.',
 'Personal planner note':'Write a short practical reminder to myself. State a possible next step, not an accomplished action. Usually 1–2 lines.'
};
export function groundedParts(c){
 const p=c.contextPacket;
 if(!p||!Object.hasOwn(rules,p.channel))throw Error('V14.2 requires a supported resident packet');
 const firstPerson=x=>clean(x,240).replace(/^Author’s current job: /,'My current job: ').replace(/^Author is currently unemployed\.$/,'I am currently unemployed.').replace(/^Author’s recent experience: /,'').replace(/^Author’s current goal: /,'My current goal: ').replace(/^Game apps: /,'Available applications: ');
 const facts=p.context.slice(0,5).map(firstPerson);
 const user=['My name: '+clean(p.writer,64),p.recipient?'Recipient: '+clean(p.recipient,64)+(p.channel==='Private email'?' ('+clean(p.relationship,32)+')':''):'','My writing style: '+clean(p.voice,160),'Known situation:',...facts,c.quotedMessage?'Quoted message from '+clean(c.quotedSpeaker,64)+': '+JSON.stringify(clean(c.quotedMessage,700)):'',p.attitude?'Approach: '+clean(p.attitude,80):'',rules[p.channel],c.corrective?'Correction: keep to the known situation and the requested audience. Return only the finished text.':''].filter(Boolean).join('\n');
 return {system:'Write only the person’s own words. Use the known situation and ordinary feelings or intentions. Do not invent events, names, purchases, or earlier conversations. Mention a named product or website only if it appears in the supplied facts.',user};
}
const external=/\b(?:Nintendo|Bandai Namco|PlayStation|Xbox|Fortnite|Rocket League|The Legend of Zelda|Steam|Epic Games|GameSpot|IGN|Polygon|PixelPulse|GameNest|LinkedIn|Todoist|Trello|Facebook|Instagram|Twitter|TikTok|WhatsApp|Discord|Slack|Microsoft Teams|Google Docs|Gmail|Reddit|YouTube|ChatGPT)\b/i;
export function groundedFlags(text,c){
 const flags=[],t=String(text??''),p=c.contextPacket||{};
 if(c.channel?.startsWith('Public ')&&t.trim().length>400)flags.push('public body exceeds limit');
 if(external.test(t))flags.push('external product reference');
 if(/\b(?:game world|in-game|NPC|as an AI|as a language model|fictional resident)\b/i.test(t))flags.push('immersion breaking');
 if(['Private journal','Personal planner note'].includes(c.channel)&&/\b(?:what do you think|what about you|if you(?:’re|'re| are) reading this|how(?:’s|'s| is) your day|how have you been|do you feel the same way|thanks for reading|let(?:’s|'s) keep the conversation)\b/i.test(t))flags.push('private reader address');
 const source=c.simulationEvidence?.source||{};
 if(source.event?.kind==='changedJob'&&/\b(?:yesterday|today|last night|this morning)\b/i.test(t))flags.push('unsupported exact timing');
 if(p.context?.some(x=>x==='Author is currently unemployed.')&&/\b(?:my shift at work|my boss at work|my current employer)\b/i.test(t))flags.push('possible employment contradiction');
 return flags;
}
// Budget is wall-clock inference duty, not a CPU percentage. Manual settings remain ceilings.
export function effectiveBudget({ceiling=0,backend='wasm',pending=0,remainingMs=0,meanMs=0,acceptance=1}={}){
 const max=ceiling>0?Math.max(1,Math.min(100,ceiling)):backend==='webgpu'?100:50;
 if(pending<=0)return 0;
 if(!meanMs||remainingMs<=0)return max;
 const rate=Math.max(.25,Math.min(1,acceptance||.25));
 return Math.min(max,Math.max(5,Math.ceil(pending*meanMs/remainingMs/rate*115)));
}
export function recordMetric(m,r,elapsed){
 const rows=m.rows??=[];rows.push({type:r?.type??'error',backend:r?.backend??null,ms:Math.max(0,elapsed),generateMs:r?.generateMs??null,flags:r?.flags??[],message:r?.message??null});
 if(rows.length>128)rows.shift();
}
export function metricSummary(m){
 const rows=m.rows||[],good=rows.filter(r=>r.type==='result'&&!r.flags.length),latencies=rows.map(r=>r.ms).sort((a,b)=>a-b);
 const quantile=q=>latencies.length?latencies[Math.min(latencies.length-1,Math.ceil(latencies.length*q)-1)]:null;
 return {samples:rows.length,accepted:good.length,acceptance:rows.length?good.length/rows.length:1,meanMs:rows.length?latencies.reduce((a,b)=>a+b,0)/rows.length:0,p50Ms:quantile(.5),p95Ms:quantile(.95),errors:rows.filter(r=>r.type==='error').length,flags:rows.flatMap(r=>r.flags).reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{})};
}

// Conservative mobile scheduling, deliberately independent of viewport size
// and touch assistance. A touchscreen Windows PC is still a desktop.
export const MOBILE_WRITING_BUDGET=25;
export const MOBILE_WRITING_REST_MS=20000;
export function mobileWritingDevice({userAgent='',platform='',maxTouchPoints=0,userAgentData}={}){
 return userAgentData?.mobile===true||/iPhone|iPod|iPad|Android/i.test(userAgent)||(/Mac/i.test(platform)&&maxTouchPoints>1);
}
export function writingBudget(requested,mobile=false){
 const budget=Math.max(0,Math.min(100,Number(requested)||0));
 return mobile?Math.min(MOBILE_WRITING_BUDGET,budget):budget;
}
export function writingRestMs(elapsed,budget,mobile=false){
 const duration=Math.max(0,Number(elapsed)||0),rate=Math.max(1,writingBudget(budget,mobile));
 return Math.max(mobile?MOBILE_WRITING_REST_MS:0,duration*(100/rate-1));
}
export function writingThreads(requested,mobile=false){
 return mobile?Math.min(2,Math.max(1,Number(requested)||2)):requested;
}
