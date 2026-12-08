// M18 deterministic synthetic performance regression. Wall-clock time is informational.
import assert from 'node:assert/strict';
import {npcActivityMethods} from '../js/npc-activity.js';
import {dir,put} from '../js/fs.js';

function fixture(cached){
 const people={},nets={},logs=[];
 for(let i=0;i<500;i++){
  const id='p'+i,login='user'+i,p={id,login,homePw:'game-pass-'+i,household:'h'+i,role:i%3===0?'engineer':'accountant',employer:'org',goal:{kind:'save'},contacts:[],accChk:id+'c',accSav:id+'s'};
  people[id]=p;
  const net={ip:'net'+i,householdId:p.household,sec:2,machines:[]};
  const m={lan:'2',host:'desktop',role:'home',personId:id,users:[login],pw:{[login]:p.homePw},services:[],fs:dir(),environment:{hardware:{cores:4,ram:8,gpu:'Integrated',condition:90},packages:['Prestige OS Desktop','Files','Notepad','Browser','Mail','Personal Planner','Personal Budget']}};
  if(i%3===0)m.environment.packages.push('MAD Studio');
  put(m.fs,'/home/'+login,dir(login,false));put(m.fs,'/home/'+login+'/Desktop',dir(login,false));
  net.machines.push(m);nets[net.ip]=net;
 }
 const g={...npcActivityMethods,s:{seed:'m18-performance',audit:{activityMinute:360}},clock:{min:360},world:{nets,sim:{people,orgs:{org:{id:'org',name:'Example',employees:Object.keys(people)}}}},
  acct(id){return {owner:{type:'person',id:id.slice(0,-1)}};},acctBalance(){return 250;},loansOf(){return [];},
  log(m,text,minute){logs.push([m.personId,text,minute]);}};
 let calls=0;const original=g.npcPlannedSnapshot.bind(g);
 g.npcPlannedSnapshot=(...args)=>{calls++;return original(...args);};
 if(!cached)g.npcRoutineSnapshot=(...args)=>g.npcPlannedSnapshot(...args);
 const start=performance.now();
 for(let i=1;i<=96;i++){g.clock.min=360+i*15;g.npcActivityStep();}
 return {calls,elapsed:performance.now()-start,state:JSON.stringify(g.world),logs:JSON.stringify(logs),reports:Object.values(nets).filter(n=>n.machines[0].environment.financeRun).length};
}
const uncached=fixture(false),cached=fixture(true);
assert.equal(uncached.calls,48000,'all 500 devices evaluated at 96 checkpoints');
assert.ok(cached.calls<uncached.calls/2,'cache eliminates at least half of snapshot calculations');
assert.equal(cached.state,uncached.state,'cached and uncached world states identical');
assert.equal(cached.logs,uncached.logs,'cached and uncached routine logs identical');
assert.equal(uncached.reports,500,'all scheduled reports generated');
assert.equal(cached.reports,uncached.reports,'cached scheduled report count identical');
console.log('M18 synthetic NPC benchmark: '+uncached.calls+' -> '+cached.calls+' snapshots; '+uncached.elapsed.toFixed(1)+' -> '+cached.elapsed.toFixed(1)+' ms (informational); '+cached.reports+' reports; 6 checks passed.');
