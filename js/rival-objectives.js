// M26 A: persistent objectives for the existing fictional rival population.
// Internal actor state only. No player projection may read this module.
const LIMIT=12;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const duration=h=>5+Math.round(clamp(h.patience??.5,0,1)*9);
export function rivalObjectiveWeight(h,net,day){
 const o=h.objective;
 if(!o||o.target!==net.ip||o.expires<day||o.stage==='active')return 1;
 return 1.25+.5*clamp(h.patience??.5,0,1);
}
export function finishRivalObjective(h,day,outcome){
 const o=h?.objective;if(!o)return false;
 const hist=h.objectiveHistory??=[];
 hist.unshift({id:o.id,target:o.target,purpose:o.purpose,created:o.created,finished:day,outcome});
 if(hist.length>LIMIT)hist.length=LIMIT;
 h.objective=null;return true;
}
export function refreshRivalObjective(g,h,day){
 const o=h.objective;if(!o)return null;
 // Player operations remain governed by the active-play response window.
 if(o.stage==='active'&&g.s.defense?.operation?.actor===h.id)return o;
 if(o.expires<day||!g.world.nets[o.target]||o.stage==='active'){
  finishRivalObjective(h,day,o.expires<day?'expired':'unavailable');return null;
 }
 return o;
}
export function planRivalObjective(g,h,t,day,stage='observed'){
 if(!t?.net||g.world.nets[t.net.ip]!==t.net||!['observed','active'].includes(stage))return null;
 const current=refreshRivalObjective(g,h,day);
 if(current?.stage==='active')return null;
 if(current?.target===t.net.ip){
  if(stage==='active')current.stage=stage;
  current.lastSeen=day;return current;
 }
 if(current)finishRivalObjective(h,day,'reconsidered');
 const seq=(h.objectiveSeq||0)+1;h.objectiveSeq=seq;
 // Purpose describes a motive, never a guaranteed effect or evidence.
 const purpose=h.specialty==='trade'||h.specialty==='recon'?'observation':h.specialty==='research'?'research':'competition';
 return h.objective={id:h.id+':objective:'+seq,target:t.net.ip,purpose,stage,created:day,lastSeen:day,expires:day+duration(h)};
}
export function rivalCandidateWeight(g,h,net,day){
 // Candidate still has to pass the existing capability and cooldown gates.
 // Prefer currently observable routes without revealing any hidden identity.
 const publicRoute=Object.keys(net.fwd||{}).length>0;
 const motivation=publicRoute?1+.2*clamp(h.ambition??.5,0,1):.85;
 return motivation*rivalObjectiveWeight(h,net,day);
}
