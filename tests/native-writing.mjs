import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import * as fs from '../js/fs.js';
import {seedDigitalHistory,LiveWriting,settings} from '../local-writing/v14-content.js';
import {buildPrompt,inspectOutput} from '../local-writing/prompts.js';
import {qualityCases} from '../research/llm/standalone/v14-review.js';
import {readFileSync} from 'node:fs';
const legacy=Game.newGame('legacy','v15-native-check');legacy.saveDisabled=true;
const before=JSON.stringify(legacy.s);
const native=new LiveWriting(legacy,{fs});
assert.equal(JSON.stringify(legacy.s),before,'Constructing native adapter must not rewrite existing history');
assert.equal(native.snapshot().enabled,false);
assert.equal(legacy.s.v14History,undefined);
const fresh=Game.newGame('fresh','v15-native-check');fresh.saveDisabled=true;
const player=JSON.stringify(fresh.s.player);
const history=seedDigitalHistory(fresh,fs);
assert.ok(history.files>0&&history.mails>0&&history.posts>0);
assert.equal(JSON.stringify(fresh.s.player),player);
const once=JSON.stringify(fresh.s);
seedDigitalHistory(fresh,fs);assert.equal(JSON.stringify(fresh.s),once);
const restored=new Game(JSON.parse(once));restored.saveDisabled=true;
assert.deepEqual(restored.s.v14History,history);
const cases=qualityCases(Game,20);
for(const c of cases){
 const ctx={...c,promptMode:'simulation-v14.3.2'};
 assert.equal(buildPrompt(ctx).version,'npc-v14.3.2-final');
}
const note='- Review your savings goals';
assert.deepEqual(inspectOutput(note,{...cases.find(c=>c.channel==='Personal planner note'),promptMode:'simulation-v14.3.2'}).flags,[]);
const main=readFileSync(new URL('../js/main.js',import.meta.url),'utf8');
assert.ok(main.includes("from '../local-writing/live.js'"));
assert.equal(main.match(/seedDigitalHistory\(game,writingFS\)/g)?.length,1);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const id of ['v14-enable','v14-backend','v14-threads','v14-budget','v14-status','v14-export'])assert.equal(html.match(new RegExp('id="'+id+'"','g'))?.length,1);
console.log('Native writing integration: new-city-only history, legacy profile preservation, frozen policy and controls passed');

 // Exercise the exact native clock-to-publication boundary with a deterministic
 // writer. Full-asset Chromium independently exercises real inference.
 const city=Game.newGame('native','v15-mail-clock');city.saveDisabled=true;
 seedDigitalHistory(city,fs);
 const body='Hello, I hope things are going well. How has your week been?';
 const monitorEvents=[];
 const writer=new LiveWriting(city,{fs,generate:async()=>({type:'result',text:body,flags:[]}),onEvent:e=>monitorEvents.push(e)});
 writer.enable(true);writer.pulse({allowed:false});
 const st=settings(city),slot=st.slots.find(r=>r.kind==='email');assert.ok(slot);
 st.slots=[slot];slot.due=city.clock.min+120;
 writer.pulse({allowed:true});await writer.active;
 assert.equal(slot.draft?.text,body);
 assert.deepEqual(monitorEvents.map(e=>e.phase),['Generating','Accepted']);
 assert.equal(monitorEvents[1].text,body);
 const start=city.clock.min;
 city.timeScale=0;city.advanceClock(1);assert.equal(city.clock.min,start);
 writer.pulse({allowed:false});assert.equal(slot.status,'pending');
 slot.due=start+1;
 city.timeScale=1;city.advanceClock(1.01);city.timeScale=0;
 assert.ok(city.clock.min>=slot.due);
 writer.pulse({allowed:false});assert.equal(slot.status,'slm');
 assert.deepEqual(monitorEvents.map(e=>e.phase),['Generating','Accepted','Published']);
 assert.ok(monitorEvents.every(e=>e.slot===slot.key));
 const mailCheck=g=>{
  const p=g.world.sim.people[slot.id],q=g.world.sim.people[slot.recipientId];
  assert.equal(p.sent.filter(m=>m.t>=slot.due&&m.to===q.email&&m.body===body).length,1);
  assert.equal(q.mail.filter(m=>m.t>=slot.due&&m.from===p.email&&m.body===body).length,1);
 };
 mailCheck(city);writer.pulse({allowed:false});mailCheck(city);
 const reloaded=new Game(JSON.parse(JSON.stringify(city.s)));reloaded.saveDisabled=true;
 new LiveWriting(reloaded,{fs}).pulse({allowed:false});mailCheck(reloaded);
 assert.equal(settings(reloaded).slots.find(r=>r.key===slot.key).status,'slm');
 console.log('Native clock boundary: paused clock does not publish; resumed clock publishes exact draft once and restores both mailboxes');
