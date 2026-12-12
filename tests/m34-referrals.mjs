import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {payCases,payAction,payStatus} from '../js/investigations.js';
import {DIR_HOST,resolve} from '../js/web.js';
let g=Game.newGame('quill','pi');
g.livingCoffee();g.livingGarage(g.garageListings()[0].id);
const done=new Set();
let result;
for(let d=1;d<=25;d++){
 g.clock.min=d*1440;g.economicStep(1);g.s.econ.day=d;
 if(d===5)g=new Game(JSON.parse(JSON.stringify(g.s)));
 const list=payCases(g);
 result=list.find(c=>c.referred);
 if(result)break;
 for(const c of list){
  if(payStatus(g,c)!=='Available')continue;
  assert.match(payAction(g,'pi-accept',{id:c.id}),/delivered/);
  assert.match(payAction(g,'pi-file',{id:c.id,net:c.next.amount-c.next.tax,ref:c.next.ref,finding:c.next.org?'new':'assistance'}),/accepted/);
  done.add(c.person);
 }
}
assert(result);
const {person,id,first,next,fee}=result;
const p=g.world.sim.people[person];
assert(p.contacts.some(y=>done.has(y)));
assert.equal(fee,36);
assert(payCases(g).some(x=>!x.referred&&payStatus(g,x)==='Available'));
const page=()=>resolve(g,DIR_HOST+'/inquiries?id='+id).body;
assert(page().includes('Word of mouth')&&!page().includes(p.full)&&!page().includes(next.ref));
const notes=g.p.mail.filter(m=>m.subj==='Recommended review · '+id);
assert.equal(notes.length,1);
assert(!notes[0].body.includes(first.ref)&&!notes[0].attachments);
assert.match(payAction(g,'pi-accept',{id}),/delivered/);
assert(page().includes(next.ref));
const cash=g.p.money;
const fields={id,net:next.amount-next.tax,ref:next.ref,finding:next.org?'new':'assistance'};
assert.match(payAction(g,'pi-file',fields),/accepted/);
assert.match(payAction(g,'pi-file',fields),/no longer/);
assert.equal(g.p.money,cash+fee);
console.log('M34 word of mouth: contact, independent public listing, privacy and payment passed',id,g.s.econ.day);
