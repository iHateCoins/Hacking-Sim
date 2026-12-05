import assert from 'node:assert/strict';
import {Game} from '../../js/game.js';
import * as fs from '../../js/fs.js';
import {publishResidentWriting} from '../../js/social.js';
import {LiveWriting,settings,seedDigitalHistory,homeDevices} from './standalone/v14-content.js';
import {scheduledPublicCase} from './standalone/v12.js';
import {qualityCases} from './standalone/v14-review.js';
import {buildPrompt} from './standalone/prompts.js';
const g=Game.newGame('v143test','greyline-v14.3-integration');g.saveDisabled=true;
seedDigitalHistory(g,fs);
g.advanceClock(1440-g.clock.min);
const sources={publishResidentWriting},city={g,seed:g.s.seed,sources};
const sim=g.world.sim,devices=homeDevices(g,fs),initialPlayer=JSON.stringify(g.s.player);
const initialPosts=new Map(g.s.social.posts.map(p=>[p.id,{body:p.body,author:p.author,minute:p.minute,comments:p.comments.map(c=>({...c}))}]));
const textByChannel={
 'Private email':'Hope things are going well. I have been keeping busy.',
 'Private journal':'I want to keep my priorities simple.',
 'Personal planner note':'Make a short list of priorities.',
 'Public Consensus post':'I prefer keeping everyday tasks simple.',
 'Public Consensus comment':'A useful point to consider.'
};
let calls=0;
const run=new LiveWriting(g,{fs,sources,promptMode:'simulation-v14.2',generate:async c=>{
 calls++;assert.equal(c.promptMode,'simulation-v14.2');
 if(c.channel.startsWith('Public ')){
  assert.ok(c.contextPacket.context.every(x=>/^(?:Public topic:|Game apps:|Available public sites:|Public shops:|Catalogue components)/.test(x)));
  assert.equal(c.contextPacket.relationship,undefined);
  assert.ok(!c.simulationEvidence.source.event);
  assert.ok(!buildPrompt(c).formatted.includes('household member'));
 }
 return {type:'result',text:textByChannel[c.channel],flags:[],promptVersion:'npc-v14.2-grounded'};
}});
run.enable(true);run.pulse({allowed:false});
const s=settings(g),kinds=['email','journal','planner','post','comment'];
assert.equal(new Set(s.slots.map(r=>r.id)).size,s.slots.length);
assert.equal(s.slots.length,Math.ceil(sim.order.length*.5));
const chosen=kinds.map(kind=>s.slots.find(r=>r.kind===kind));
assert.ok(chosen.every(Boolean),'Expected all five channels in daily plan');
const minute=g.clock.min,day=s.day;
s.slots=chosen.map((r,i)=>({...r,due:minute+120+i}));
for(let i=0;i<5;i++){run.pulse({allowed:true});assert.ok(run.active);await run.active;}
assert.equal(calls,5);
assert.ok(s.slots.every(r=>r.draft&&r.status==='pending'));
assert.equal(run.reviewSamples().length,5);
assert.ok(run.reviewSamples().every(r=>r.acceptedDraft));
assert.equal(JSON.stringify(g.s.player),initialPlayer);
g.clock.min=minute+130;run.pulse({allowed:false});
assert.equal(run.snapshot().slm,5);
assert.equal(run.snapshot().combined,5);
assert.ok(kinds.every(k=>run.snapshot().channels[k].slm===1));
const [mail,journal,planner,post,comment]=s.slots;
for(const r of [journal,planner]){
 const d=devices.get(r.id),p=sim.people[r.id];
 const file=fs.getNode(d.m.fs,d.path+'/'+r.kind+'-'+day+'.txt');
 assert.ok(file?.c&&file.o===p.login&&!file.p);
}
assert.ok(sim.people[mail.id].sent.some(m=>m.to===sim.people[mail.recipientId].email&&m.body===textByChannel['Private email']));
assert.ok(g.s.social.posts.some(p=>p.author===post.id&&p.body===textByChannel['Public Consensus post']&&p.minute===g.clock.min));
const parent=g.s.social.posts.find(p=>p.id===comment.postId);
assert.ok(parent.comments.some(c=>c.author===comment.id&&c.body===textByChannel['Public Consensus comment']&&c.minute===g.clock.min));
for(const p of g.s.social.posts){
 const old=initialPosts.get(p.id);if(!old)continue;
 assert.equal(p.body,old.body);assert.equal(p.author,old.author);assert.equal(p.minute,old.minute);
 assert.deepEqual(p.comments.slice(0,old.comments.length),old.comments);
}
assert.equal(publishResidentWriting(g,{id:comment.id,kind:'comment',postId:comment.postId,body:'A duplicate.'}),false);
assert.equal(publishResidentWriting(g,{id:'self',kind:'post',body:'Not an NPC.'}),false);
assert.equal(publishResidentWriting(g,{id:post.id,kind:'post',body:'x'.repeat(401)}),false);
assert.ok(g.s.social.posts.length<=180&&g.s.social.posts.every(p=>p.comments.length<=12));
const copy=new Game(JSON.parse(JSON.stringify(g.s)));copy.saveDisabled=true;
const restored=new LiveWriting(copy,{fs,sources});
restored.pulse({allowed:false});assert.equal(restored.snapshot().slm,5);
assert.equal(restored.snapshot().channels.comment.slm,1);
// Parent vanishes after inference: no orphan comment and no replacement of old posts.
const oldParent=g.s.social.posts.find(p=>p.author!==comment.id&&p.body.length>=20&&sim.people[p.author]?.age>=18&&Object.hasOwn(g.s.social.profiles,p.author)&&p.comments.length<12&&!p.comments.some(c=>c.author===comment.id)&&p.minute>=g.clock.min-7*1440);
assert.ok(oldParent);
const late={id:comment.id,kind:'comment',postId:oldParent.id,due:g.clock.min+120,status:'pending',key:'stale-test'};
const c=scheduledPublicCase(city,late.id,late);
assert.equal(c.channel,'Public Consensus comment');
s.slots=[late];
run.pulse({allowed:true});await run.active;
assert.ok(late.draft);
g.s.social.posts=g.s.social.posts.filter(p=>p.id!==oldParent.id);
g.clock.min=late.due;run.pulse({allowed:false});
assert.equal(late.status,'missed');
assert.equal(publishResidentWriting(g,{id:late.id,kind:'comment',postId:late.postId,body:'Orphan.'}),false);
console.log('V14.3 all five channels, public context isolation, append-only publication, save restoration and stale parent checks passed');

const review=qualityCases(Game,100);
assert.equal(review.length,100);
assert.equal(new Set(review.map(c=>c.reviewId)).size,100);
for(const channel of Object.keys(textByChannel))assert.equal(review.filter(c=>c.channel===channel).length,20);
assert.ok(review.every(c=>buildPrompt(c).version==='npc-v14.2-grounded'));
console.log('V14.3 diverse review fixture suite: 100 cases, 20 per channel');
