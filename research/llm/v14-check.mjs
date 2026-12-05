import assert from 'node:assert/strict';
import {Game} from '../../js/game.js';
import * as fs from '../../js/fs.js';
import {LiveWriting,settings,seedDigitalHistory,homeDevices} from './standalone/v14-content.js';
const DAY=1440;
const g=Game.newGame('v14test','greyline-v14-check');g.saveDisabled=true;
const population=g.world.sim.order.length,devices=homeDevices(g,fs);
const initial=JSON.stringify(g.s.player),history=seedDigitalHistory(g,fs);
assert.equal(history.days,30);assert.ok(history.files>0&&history.mails>0&&history.posts>0&&history.comments>0);
assert.equal(history.files,devices.size*3);
assert.equal(JSON.stringify(g.s.player),initial,'History must not modify player state');
const seeded=JSON.stringify(g.s);assert.deepEqual(seedDigitalHistory(g,fs),history);assert.equal(JSON.stringify(g.s),seeded);
for(const [id,d] of devices){
 const p=g.world.sim.people[id];
 const old=Object.entries(d.root.c).filter(([name])=>name.startsWith('note-archive-'));
 assert.equal(old.length,3);assert.ok(old.every(([,n])=>n.o===p.login&&!n.p&&n.created<g.clock.min));
}
assert.ok(g.s.social.posts.length<=180);
assert.ok(g.s.social.posts.every(p=>p.minute<=g.clock.min&&p.comments.every(c=>c.minute<=g.clock.min&&c.minute>=p.minute)));
let time=0,calls=0;
const run=new LiveWriting(g,{fs,promptMode:'simulation-v14.2',clock:()=>time,generate:async c=>{calls++;return {type:'result',text:c.channel==='Private email'?'Hi, hope things are going well.':'A reminder to keep my priorities simple.',flags:[]};}});
run.pulse({allowed:true});assert.equal(calls,0);
g.advanceClock(DAY-g.clock.min);
run.enable(true);run.pulse({allowed:false});
const s=settings(g),day=s.day;
assert.equal(s.slots.length,Math.ceil(population*.5));
assert.equal(new Set(s.slots.map(r=>r.id)).size,s.slots.length);
assert.ok(s.slots.every(r=>r.due>g.clock.min&&r.due<(day+1)*DAY));
for(let minute=g.clock.min;minute<(day+1)*DAY;minute+=8){
 g.clock.min=minute;time+=8000;
 run.pulse({allowed:true});
 if(run.active)await run.active;
}
g.clock.min=(day+1)*DAY-.01;run.pulse({allowed:false});
const summary=run.snapshot();
assert.ok(summary.slm>=Math.ceil(population*.25),'8-second ideal worker should reach coverage target: '+JSON.stringify(summary));
assert.ok(summary.procedural<=Math.floor(population*.25));
assert.equal(summary.combined,summary.slm+summary.procedural);
assert.equal(summary.pending,0);assert.equal(summary.combined+summary.missed,s.slots.length);
for(const r of s.slots.filter(r=>r.status==='slm'||r.status==='procedural')){
 const p=g.world.sim.people[r.id];
 if(r.kind==='email'){
  assert.ok(p.sent.some(m=>m.t>=day*DAY&&m.to===g.world.sim.people[r.recipientId].email));
 }else{
  const n=fs.getNode(devices.get(r.id).m.fs,devices.get(r.id).path+'/'+r.kind+'-'+day+'.txt');
  assert.ok(n?.c&&n.o===p.login&&!n.p);
 }
}
const saved=JSON.parse(JSON.stringify(g.s)),restored=new Game(saved);restored.saveDisabled=true;
const next=new LiveWriting(restored,{fs});
assert.equal(next.snapshot().slm,summary.slm);
assert.equal(next.snapshot().procedural,summary.procedural);
next.pulse({allowed:false});assert.equal(next.snapshot().combined,summary.combined);
restored.clock.min=(day+1)*DAY;next.pulse({allowed:false});
assert.equal(next.snapshot().history.at(-1).slm,summary.slm);
const chosen=new Set(settings(restored).slots.map(r=>r.id));
assert.ok([...chosen].filter(id=>settings(restored).lastSlm[id]===day).length===0,'Rotation must prioritize residents without SLM coverage');
restored.clock.min=(day+2)*DAY-.01;next.pulse({allowed:false});
assert.equal(next.snapshot().procedural,Math.floor(population*.25));assert.equal(next.snapshot().slm,0);
assert.ok(next.snapshot().missed>0);
console.log('V14 coverage ideal 8-second test (fake inference, real publication):',JSON.stringify(summary));
console.log('V14 history:',JSON.stringify(history));
// Changed context and disabled worker cannot commit late drafts.
const trial=Game.newGame('v14test','greyline-v14-stale');trial.saveDisabled=true;
let finish;
const delayed=new LiveWriting(trial,{fs,generate:()=>new Promise(resolve=>{finish=resolve;})});
delayed.enable(true);delayed.pulse({allowed:true});
const active=delayed.active;assert.ok(active);
delayed.enable(false);finish({type:'result',text:'A draft.',flags:[]});await active;
assert.ok(settings(trial).slots.every(r=>!r.draft));
assert.equal(delayed.snapshot().slm,0);
