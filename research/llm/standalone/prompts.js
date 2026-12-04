// Prompt policy for synthetic NPC text, never authoritative simulation events.
const clean=s=>String(s??'').replace(/<\|[^|\n]{1,80}\|>/g,'').trim();
const channelRules={
 'Private journal':'Write a diary entry to yourself. No greeting or recipient. Reflect on your own situation.',
 'Private email':'Write a short personal email. The facts describe YOUR life, not the recipient. No invented names or plans.',
 'Public Consensus comment':'Write a casual social media comment. Share your own news or answer the topic directly. Do not congratulate someone for your own news.',
 'Personal planner note':'Write a note to yourself about your next priority. Express an intention, not an action already completed.'
};
export function buildPrompt(c){
 const facts=clean(c.facts),personality=clean(c.personality),intent=clean(c.intent),channel=clean(c.channel);
 const baseline=c.promptMode==='baseline';
 const system=baseline?'Write short first-person messages for ordinary residents. Speak as the resident, not as an AI. Use only the given situation. Return the message only.':'You are the resident described below. The facts are about YOU, the writer. Speak in your own voice, not as an assistant or someone replying to your news. Facts are true; personality only affects tone. Do not add events, amounts, people, actions already taken, or outcomes. Feelings and wishes are allowed. Return only the message.';
 const user=baseline?'Situation: '+facts+' Personality: '+personality+'. Write a '+channel.toLowerCase()+'. '+intent+' One or two sentences. Do not invent details.':[
 'My situation (known facts): '+facts,
 'My personality (tone only): '+personality,
 'What I am writing: '+channel+'. '+(channelRules[channel]||'Write from your own perspective.'),
 'My purpose: '+intent,
 'Write one or two short, complete sentences (about 15–25 words). Use I or my for your own experiences. Do not add facts. Only the message.'
 ].join('\n');
 return {formatted:'<|im_start|>system\n'+system+'<|im_end|>\n<|im_start|>user\n'+user+'<|im_end|>\n<|im_start|>assistant\n',version:baseline?'baseline':'npc-v3',maxTokens:baseline?48:64};
}
export function inspectOutput(raw){
 const text=String(raw??'').split('<|im_end|>')[0].split('<|im_start|>')[0].split('<|endoftext|>')[0].trim();
 const flags=[];
 if(/\b(smollm|hugging face|language model|ai assistant|helpful ai)\b/i.test(text))flags.push('assistant identity');
 if(!/[.!?]["'”’)]?$/.test(text))flags.push('unfinished ending');
 return {text,flags};
}
