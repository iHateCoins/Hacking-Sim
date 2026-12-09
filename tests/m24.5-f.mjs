import {installIntroTools} from './install-intro-tools.mjs';
// Functional integration on a fresh world. Accelerated waiting uses game clock only.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {COMMANDS} from '../js/commands.js';
import {splitSnapshot,joinSnapshot} from '../js/save-codec.js';
import {linkDifficulty} from '../js/living.js';
import {mailReviewStatus} from '../js/structured-mail.js';
const g=Game.newGame('freshcheck','m24.5-functional');g.saveDisabled=true;
assert.equal(g.livingOnline(),false);
const sh=g.makeShell('freshcheck');
const command=async(name,args=[])=>{const rows=[];await COMMANDS[name].run({g,sh,out:(s,c)=>rows.push({s,c}),wait:async()=>true,progress:async()=>true},args);return rows;};
assert(g.livingCoffee().ok);assert(g.livingGarage(g.garageListings()[0].id).ok);installIntroTools(g);
const aps=g.livingAccessPoints(),choice=aps.filter(a=>a.security<=2).sort((a,b)=>b.baseSignal-a.baseSignal)[0],index=aps.indexOf(choice);
for(let i=0;choice&&!g.livingSignal(choice.id)&&i<300;i++)g.clock.min+=10;
assert(index>=0);
assert.match(linkDifficulty(aps[index].security),/easy|moderate/);
assert((await command('linklab',['list'])).some(x=>x.s.includes(aps[index].name)));
assert((await command('linklab',['survey',String(index+1)])).some(x=>x.c==='ok'));
g.clock.min=g.s.living.linkLab.work.due;g.linkTick();
// Choose explicit analysis and improve the sample if needed.
for(let tries=0;tries<5&&!g.linkKnown(aps[index].id);tries++){
 const q=g.linkStatus().report;
 if(q.quality<Math.max(68,q.resistance-14)){for(let i=0;!g.livingSignal(aps[index].id)&&i<300;i++)g.clock.min+=10;assert((await command('linklab',['resolve','extend'])).some(x=>x.c==='ok'));}
 else assert((await command('linklab',['resolve','deep'])).some(x=>x.c==='ok'));
 g.clock.min=g.s.living.linkLab.work.due;g.linkTick();
}
assert(g.linkKnown(aps[index].id));for(let i=0;!g.livingSignal(aps[index].id)&&i<300;i++)g.clock.min+=10;
assert((await command('linklab',['connect',String(index+1)])).some(x=>x.c==='ok'));
assert(g.livingOnline());assert(g.s.underground.player.invited);
const snapshot=joinSnapshot(splitSnapshot(g.s));
assert.deepEqual(snapshot,JSON.parse(JSON.stringify(g.s)));
const loaded=new Game(snapshot);loaded.saveDisabled=true;
assert.equal(loaded.livingAttachment()?.publicIp,g.livingAttachment()?.publicIp);
assert.equal(loaded.p.money,g.p.money);
assert.equal(loaded.s.v,5);
assert(loaded.s.jobs.open.some(j=>loaded.beginnerContract(j)));
const statusGame={s:{structuredMail:{pending:[{id:1,at:100}],completed:[{id:2,ok:true},{id:3,ok:false}]}}};
const msg=id=>({structured:{requestId:id}});
assert.match(mailReviewStatus(statusGame,msg(1)),/Awaiting/);
assert.match(mailReviewStatus(statusGame,msg(2)),/processed/);
assert.match(mailReviewStatus(statusGame,msg(3)),/declined/);
assert.equal(mailReviewStatus(statusGame,{}),null);
console.log('M24.5 fresh-profile LinkLab, snapshot and Mail status integration passed');
