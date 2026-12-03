import assert from 'node:assert/strict';
import {decisionCandidates,chooseDecision,executeDecision} from '../js/npc-decisions.js';
import {RNG} from '../js/rng.js';
for(let i=0;i<100;i++){
 const a=new RNG('decision-'+i),b=new RNG('decision-'+i);
 const {list,add}=decisionCandidates(a),legacy=[];
 for(const [id,u] of [['save',.1],['withdraw',.45],['borrow',.45],['contact',.2],['findJob',0]]){
  add(id,u,()=>true);if(u>0)legacy.push({id,u:u+b.next()*.05});
 }
 legacy.sort((x,y)=>y.u-x.u);
 assert.equal(chooseDecision(list).id,legacy[0].id);
 assert.equal(a.next(),b.next());
}
const p={},r={next:()=>0},c=decisionCandidates(r);
let calls=0;
c.add('save',.6,()=>{calls++;return true;});
c.add('borrow',.6,()=>{throw Error('tie must retain first candidate');});
assert.equal(executeDecision(p,c.list,1440).action,'save');
assert.equal(p.autonomy.last.outcome,'applied');
assert.equal(calls,1);
const blocked=decisionCandidates(r);blocked.add('contact',.8,()=>false);
assert.equal(executeDecision(p,blocked.list,2880).outcome,'blocked');
const idle=decisionCandidates(r);idle.add('save',.25,()=>{throw Error('threshold');});
assert.equal(executeDecision(p,idle.list,4320).outcome,'idle');
assert.equal(p.autonomy.evaluations,3);
assert.equal(JSON.parse(JSON.stringify(p)).autonomy.last.minute,4320);
assert.equal(Object.keys(p.autonomy).length,2);
console.log('M20 decision selection and outcome checks passed');
