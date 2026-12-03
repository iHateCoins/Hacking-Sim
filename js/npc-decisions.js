// Resident decision boundary. Private state; preserve existing utility and RNG semantics.
export const ACTIONS=Object.freeze({save:'finance',withdraw:'finance',cutSpending:'finance',raiseSpending:'finance',borrow:'finance',contact:'social',changeJob:'career',findJob:'career',upgradeHardware:'technology'});
export function decisionCandidates(r){
 const list=[];
 return {list,add(id,utility,run){
  if(!Object.hasOwn(ACTIONS,id)||!Number.isFinite(utility)||utility<=0)return;
  list.push({id,domain:ACTIONS[id],score:utility+r.next()*.05,run});
 }};
}
export function chooseDecision(list){
 let best=null;
 for(const a of list)if(!best||a.score>best.score)best=a;
 return best&&best.score>.25?best:null;
}
export function executeDecision(person,list,minute){
 const selected=chooseDecision(list);
 const outcome=selected?(selected.run()===true?'applied':'blocked'):'idle';
 const prior=person.autonomy;
 person.autonomy={evaluations:(Number.isSafeInteger(prior?.evaluations)&&prior.evaluations>=0?prior.evaluations:0)+1,
  last:{minute,action:selected?.id||null,domain:selected?.domain||null,score:selected?Math.round(selected.score*1000)/1000:null,eligible:list.length,outcome}};
 return person.autonomy.last;
}
