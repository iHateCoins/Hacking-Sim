// Curated research fixtures, not a model-based summarizer or live game state.
export const prioritizedModes=['structured','prioritized'];
const taskByChannel={
 'Private journal':'Private thoughts, not a reply. Keep choices conditional.',
 'Private email':'Tell the recipient your own news.',
 'Public Consensus comment':'Give a concrete suggestion, not an acknowledgment. Public facts only.',
 'Personal planner note':'State your next action toward the goal.'
};
export function priorityTask(c){return taskByChannel[c.channel]||'Speak in your own voice.';}
// Literal diagnostic anchors only: never use a lexical match as proof of truth.
export function requiredTermHints(text,terms){
 const normalized=String(text??'').normalize('NFKC').toLowerCase();
 const amounts=Array.from(normalized.matchAll(/\$\s*(\d[\d,]*(?:\.\d+)?)|\b(\d[\d,]*(?:\.\d+)?)\s+dollars?\b/g),m=>(m[1]||m[2]).replace(/,/g,''));
 return String(terms??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,20).filter(term=>{
  const money=term.match(/^\$\s*(\d[\d,]*(?:\.\d+)?)$/);
  if(money)return !amounts.includes(money[1].replace(/,/g,''));
  const escaped=term.normalize('NFKC').toLowerCase().replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+');
  return !new RegExp('(?:^|[^\\p{L}\\p{N}])'+escaped+'(?=$|[^\\p{L}\\p{N}])','u').test(normalized);
 }).map(term=>'required wording missing: '+term);
}
