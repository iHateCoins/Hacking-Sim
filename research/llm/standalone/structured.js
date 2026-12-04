// Structured context is supplied by the simulation or lab operator, never inferred from model prose.
export const structuredModes=['behavior','structured'];
const lengths={brief:{range:'one sentence',maxSentences:1,maxWords:30,maxTokens:64},standard:{range:'two or three sentences',maxSentences:3,maxWords:65,maxTokens:112},extended:{range:'two to four sentences',maxSentences:4,maxWords:100,maxTokens:160}};
export function responseLength(c){
 const requested=c.responseLength||'auto';
 const key=requested==='auto'?(c.scenario==='marcus'?'extended':c.channel==='Public Consensus comment'||c.channel==='Public Consensus post'||c.channel==='Personal planner note'?'brief':'standard'):requested;
 return lengths[key]||lengths.standard;
}
// Integer dollars from explicitly provided fixture data. Do not parse free text or assume other income.
export function monthlyBudget({income,expenses,savings}){
 if(![income,expenses,savings].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid budget inputs');
 const balance=income-expenses;
 const money=n=>'$'+n.toLocaleString('en-US');
 return 'Household monthly income: '+money(income)+'. Monthly expenses: '+money(expenses)+'. '+(balance<0?'Monthly shortfall: '+money(-balance):'Monthly surplus: '+money(balance))+'. Savings: '+money(savings)+'.';
}
const tasks={
 'Private journal':'Write your own private thought, not a reply to someone. Express feelings in your own voice; keep unmade decisions conditional.',
 'Private email':'Write the actual message from you to the recipient. Your news happened to you, not them.',
 'Public Consensus comment':'Contribute your own opinion and a specific useful suggestion. Do not merely acknowledge or restate the topic. Share only public context.',
 'Personal planner note':'State your next practical action toward the named goal. Do not claim you already did it.'
};
export function structuredTask(c){return tasks[c.channel]||'Write in your own voice.';}
