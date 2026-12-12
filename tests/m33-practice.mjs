import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {submit,resolve,DIR_HOST} from '../js/web.js';
import {payCases} from '../js/investigations.js';
const g=Game.newGame('quill','pi');g.save=()=>{};
g.livingCoffee();g.livingGarage(g.garageListings()[0].id);
const offer={name:'Tamarack PI',fee:20};
const ad=(fields,action='practice-list')=>submit(g,DIR_HOST,action,fields).receipt;
assert.match(ad({...offer,fee:0}),/whole fee/);
assert.match(ad(offer),/Published/);
assert.match(ad(offer),/changed/);
assert(resolve(g,'webseek.net?q=Tamarack').body.includes('Tamarack PI'));
assert.match(submit(g,DIR_HOST,'site-publish',{slug:'tamarack',title:'Tamarack',intro:'Reviews',theme:'dusk',show:'practice'}).receipt,/published/);
const pcs=Object.values(g.world.nets).filter(n=>!n.player).flatMap(net=>net.machines.filter(m=>m.role==='home').map(m=>[net,m]));
for(let d=1;d<=12;d++){
 g.clock.min=d*1440;g.economicStep(1);g.s.econ.day=d;
 for(let t=0;t<1440;t+=15){
 g.clock.min=d*1440+t;
 for(const [net,m] of pcs){
 const snap=g.npcRoutineSnapshot(net,m,g.clock.min);
 if(snap.app==='Browser')g.npcBrowserActivity(net,m,snap,g.clock.min);
 }
 }

 if(payCases(g).some(x=>x.direct))break;
}
const c=payCases(g).find(x=>x.direct);
assert(c&&payCases(g).some(x=>!x.direct&&x.person!==c.person));
assert.equal(g.s.investigations.practice.requests,1);
assert.equal(g.s.businessSite.requests,1);
assert(g.s.businessSite.visits>=1);
const client=g.world.sim.people[c.person];
const request=g.p.mail.filter(x=>x.subj==='Private request · '+c.id);
assert.equal(request.length,1);
assert(!request[0].body.includes(client.full)&&!request[0].attachments);
const publicPage=resolve(g,DIR_HOST+'/classifieds').body;
assert(!publicPage.includes(c.id)&&!publicPage.includes(client.full));
assert.match(ad({...offer,version:1,fee:59}),/Published/);
assert.match(ad({version:2},'practice-close'),/withdrawn/);
assert(!resolve(g,'webseek.net?q=Tamarack').body.includes('Tamarack PI'));
assert(!resolve(g,DIR_HOST+'/sites/tamarack').body.includes('Tamarack PI'));
const restored=new Game(JSON.parse(JSON.stringify(g.s)));
const base=DIR_HOST+'/inquiries?id='+c.id;
assert.match(resolve(restored,base).body,/Quoted fee \$20/);
assert.equal(restored.s.investigations.practice.leads.length,0);
assert.match(submit(restored,DIR_HOST,'pi-accept',{id:c.id}).receipt,/delivered/);
const before=restored.p.money,from=restored.acctBalance(client.accChk);
const file=()=>submit(restored,DIR_HOST,'pi-file',{id:c.id,ref:c.next.ref,net:c.next.amount-c.next.tax,finding:c.next.org?'new':'assistance'}).receipt;
assert.match(file(),/accepted/);
assert.match(file(),/no longer/);
assert.equal(restored.p.money,before+20);
assert.equal(restored.acctBalance(client.accChk),from-20);
console.log('M33 classified · direct lead, privacy, separate public job, quote retention and settlement passed');
