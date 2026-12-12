import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {Shell} from '../js/shell.js';
import {DAY} from '../js/clock.js';
import {resolve,submit,DIR_HOST} from '../js/web.js';
import {openCheckout,checkoutCases,cityBulletin,followBusiness,reconcileCheckout} from '../js/business-public.js';
import {COMMANDS,textPlan,runTextPlan} from '../js/commands.js';

function step(g,day){
  g.clock.min=day*DAY;
  g.economicStep(1);
  g.s.econ.day=day;
}
const g=Game.newGame('quill','m31');
assert(g.livingCoffee().ok);
assert(g.livingGarage(g.garageListings()[0].id).ok);
assert(!openCheckout(g));
step(g,1);
const ticket=openCheckout(g);
assert(ticket);
const {id,org,fee,slips}=ticket;
const merchant=g.world.sim.orgs[org];
const host=DIR_HOST+'/work?id='+id;
assert.match(resolve(g,host).body,/Reconcile and reopen/);
assert.match(resolve(g,merchant.domain+'/shop').body,/Checkout on hold/);
followBusiness(g,org,true);
assert(cityBulletin(g,true).some(r=>r.url===host));
const unique=new Map(slips.map(x=>[x.ref,x.amount]));
assert.equal(unique.size,slips.length-1);
const ref=slips.find((x,i)=>slips.findIndex(y=>y.ref===x.ref)!==i).ref;
const total=String([...unique.values()].reduce((a,b)=>a+b,0));
const shell=new Shell(g,1),lines=[];
const ctx={g,sh:shell,out:t=>lines.push(t)};
runTextPlan(ctx,textPlan('tickets '+id+' | sort | uniq -c',shell.sess));
assert(lines.join('\n').includes('2  '+ref));
const saved=JSON.stringify(g.s);
const wait=new Game(JSON.parse(saved));
assert.deepEqual(openCheckout(wait).slips,slips);
const balance=g.p.money,cash=g.acctBalance(merchant.accOp);
const send=fields=>submit(g,DIR_HOST,'checkout-fix',{id,ref,total,...fields}).receipt;
assert.match(send({total:'0'}),/balance/);
assert.match(send({ref:'R999'}),/balance/);
assert.equal(g.p.money,balance);
assert.match(send({}),/deposited/);
assert.equal(g.p.money,balance+fee);
assert.equal(g.acctBalance(merchant.accOp),cash-fee);
assert.match(send({}),/closed/);
COMMANDS.reconcile.run(ctx,[id,ref,total]);
assert.equal(g.p.money,balance+fee);
assert(!openCheckout(g));
assert.doesNotMatch(resolve(g,host).body,/Reconcile and reopen/);
assert.doesNotMatch(resolve(g,merchant.domain+'/shop').body,/Checkout on hold/);
assert(!openCheckout(new Game(JSON.parse(JSON.stringify(g.s)))));
const diverted=ticket.diverted;
for(const world of [g,wait])step(world,2);
const pending=openCheckout(wait);
assert(pending&&pending.diverted>diverted);
assert.equal(ticket.diverted,diverted);
assert.equal(ticket.resumed,2*DAY);
assert.match(resolve(g,host).body,/First sale after reopening/);
assert(!pending.resumed);
assert.equal(pending.rivals.reduce((sum,r)=>sum+r.count,0),pending.diverted);
assert(merchant.commerce.day.cust>wait.world.sim.orgs[org].commerce.day.cust);
assert(Object.values(wait.world.sim.people).some(p=>p.experience?.vendors?.some(v=>v.minute===2*DAY&&v.org!==org&&pending.rivals.some(r=>r.id===v.org))));
const prior=wait.p.money;
wait.clock.min=pending.deadline;
assert.match(reconcileCheckout(wait,id,ref,total),/closed/);
assert.equal(wait.p.money,prior);
step(wait,3);
assert.equal(pending.resolution,'staff');
assert.equal(pending.resumed,3*DAY);
assert(!openCheckout(wait));
assert(wait.world.sim.orgs[org].commerce.day.cust>0);
assert(cityBulletin(wait,true).some(r=>r.text.includes('Store staff')));
assert.equal(checkoutCases(wait).length,1);
console.log('M31 · '+merchant.name+' · purchases diverted with intervention '+diverted+', without '+pending.diverted+' · ledger, recovery, work order, persistence passed');

// Replay the same high-volume day against each repair. Staff's temporary
// setting has expired. The contractor's setting still covers the rush.
const {checkoutDay,recordCheckout}=await import('../js/business-public.js');
for(const world of [g,wait]){
  world.clock.min=11*DAY;
  checkoutDay(world);
  const shop=world.world.sim.orgs[org];
  for(let i=0;i<18;i++){
    const sale=world.tx(world.s.fin.extWorld,shop.accOp,42,'Retail stress fixture');
    recordCheckout(world,shop,sale);
  }
}
assert(!openCheckout(g));
assert.equal(openCheckout(wait)?.org,org);
console.log('M31 · seven-day staff and fourteen-day contractor repairs diverge under the same demand');
