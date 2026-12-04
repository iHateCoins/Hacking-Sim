// Prompt policy for synthetic NPC text, never authoritative simulation events.
const clean=s=>String(s??'').replace(/<\|[^|\n]{1,80}\|>/g,'').trim();
const channelRules={
 'Private journal':'Write a diary entry to yourself. No greeting or recipient. Reflect on your own situation.',
 'Private email':'Write a short personal email. The facts describe YOUR life, not the recipient. No invented names or plans.',
 'Public Consensus comment':'Write a casual social media comment. Share your own news or answer the topic directly. Do not congratulate someone for your own news.',
 'Personal planner note':'Write a note to yourself about your next priority. Express an intention, not an action already completed.'
};
// Short, positive format cues; only one writing task per request.
const focusedChannels={
 'Private journal':'My diary, for myself. Reflect privately; no greeting.',
 'Private email':'My message to a real person. Use no names, greetings or signatures.',
 'Public Consensus comment':'My public social media comment. Use my perspective; answer the topic or share my own news.',
 'Personal planner note':'My to-do note. State my next step toward the goal.'
};
export function buildPrompt(c){
 const facts=clean(c.facts),personality=clean(c.personality),intent=clean(c.intent),channel=clean(c.channel);
 if(c.promptMode==='focused'){
  const system='You write as a resident, not an AI. Facts describe your own life. Write one natural, complete sentence. Use only the facts, plus feelings or intentions. No invented events or names.';
  const user=[
   'Facts about me: '+facts,
   'My tone: '+personality,
   'Format: '+(focusedChannels[channel]||channel),
   'Purpose: '+intent,
   'My message: mention the main event or goal in 12–20 words. Return only that sentence.'
  ].join('\n');
  return {formatted:'<|im_start|>system\n'+system+'<|im_end|>\n<|im_start|>user\n'+user+'<|im_end|>\n<|im_start|>assistant\n',version:'npc-v4',maxTokens:64};
 }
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
export function inspectOutput(raw,context={}){
 const text=String(raw??'').split('<|im_end|>')[0].split('<|im_start|>')[0].split('<|endoftext|>')[0].trim();
 const flags=[];
 if(/\b(smollm|hugging face|language model|ai assistant|helpful ai|(?:i am|i'm|my name is) qwen|created by alibaba cloud)\b/i.test(text))flags.push('assistant identity');
 const tail=text.replace(/[\s"'”’)\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]+$/gu,'');
 if(!/[.!?]$/.test(tail))flags.push('unfinished ending');
 if(/\[[^\]\n]{1,80}\]|\{[^}\n]{1,80}\}|<[^>\n]{1,80}>/.test(text))flags.push('possible placeholder');
 const words=text.split(/\s+/).filter(Boolean).length;
 if(context.promptMode==='focused'&&words>30)flags.push('overlong response');
 if(context.channel==='Private journal'&&/^["“']?(?:dear\b|hey\b|hi\b|hello\b|i hope you)/i.test(text))flags.push('possible journal audience mismatch');
 return {text,flags};
}
// Benchmark-only diagnostics for the five unchanged synthetic fixtures.
// These lexical checks are review hints, not proof of factual accuracy.
export function fixtureHints(scenario,channel,text){
 const hints=[];
 const focus={
  job:/\b(job|work|employment|unemploy\w*|budget|spend\w*)\b/i,
  raise:/\b(raise|pay|salary|income|earn\w*)\b/i,
  social:/\b(computer|upgrade\w*|ram|memory|ssd|hardware|used|component\w*|parts?)\b/i,
  friend:/\b(check in|checking in|how (?:are|have)|been a while|catch up|hope you|hear from|how things)\b/i,
  save:/\b(emergency|fund|sav(?:e|es|ing|ings))\b/i
 }[scenario];
 if(focus&&!focus.test(text))hints.push('main subject may be missing');
 if(scenario==='raise'){
  if(/\b(congratulations|congrats|your (?:raise|new salary|pay raise))\b/i.test(text))hints.push('possible speaker inversion');
  if(/[$€£]\s*\d|\b\d+(?:\.\d+)?\s*(?:dollars|percent|%)/i.test(text))hints.push('possible invented amount');
 }
 if(scenario==='friend'&&/\b(?:you(?:'ve| have) been busy|you were busy)\b/i.test(text))hints.push('possible invented recipient activity');
 return hints;
}
