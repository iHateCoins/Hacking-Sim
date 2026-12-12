import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {getNode} from '../js/fs.js';
import {resolve,submit,DIR_HOST} from '../js/web.js';
import {planTopics,shopURL,npcPlannerActivity,visitPlanShop} from '../js/npc-planner.js';
import {Shell} from '../js/shell.js';
import {runTextPlan,textPlan} from '../js/commands.js';
const g=Game.newGame('quill','m33');
g.save=()=>{};
const steps='Review yesterday\nCompare prices\nMake a choice';
const publish=(topic,more={})=>submit(g,DIR_HOST,'plan-publish',{topic,steps,title:'Bluebell '+topic,price:5,...more}).receipt;
assert(g.livingCoffee().ok);
publish('save');assert(!g.s.planShop);
assert(g.livingGarage(g.garageListings()[0].id).ok);
for(const topic in planTopics)assert.match(publish(topic),/Published/);
assert.match(publish('save'),/changed/);
assert.match(publish('save',{version:1,steps:'One line'}),/three different/);
assert.match(publish('save',{version:1,price:-1}),/whole price/);
assert.match(resolve(g,'webseek.net?q=Bluebell').body,/Bluebell save/);
assert(!resolve(g,shopURL).body.includes('Compare prices'));
assert(!resolve(g,shopURL).body.includes('plan-publish'));
const pcs=Object.values(g.world.nets).filter(n=>!n.player).flatMap(net=>net.machines.filter(m=>m.role==='home').map(m=>[net,m]));
g.clock.min=1440;g.economicStep(1);g.s.econ.day=1;
const shop=g.s.planShop;
let buyer=null;
outer:for(let t=0;t<1440;t+=15){
 g.clock.min=1440+t;
 for(const [net,m] of pcs){
  const snap=g.npcRoutineSnapshot(net,m,g.clock.min);
  if(snap.app!=='Browser')continue;
  const p=g.world.sim.people[m.personId],cash=g.acctBalance(p.accChk),before=g.p.money;
  g.npcBrowserActivity(net,m,snap,g.clock.min);
  if(shop.units){
   const sale=shop.sales[0],key=sale.topic;
   assert.equal(g.acctBalance(p.accChk),cash-5);
   assert.equal(g.p.money,before+5);
   assert.equal(shop.revenue,5);
   assert.equal(shop.offers[key].units,1);
   const path=p.plansOwned[key].path,copy=getNode(m.fs,path);
   assert(copy.c.includes('Compare prices')&&!copy.x&&!copy.p);
   assert(!visitPlanShop(g,net,m,p,g.clock.min,sale.via));
   const listed=submit(g,DIR_HOST,'plan-retire',{topic:key,version:1});
   assert.match(listed.receipt,/withdrawn/);
   assert(!resolve(g,'webseek.net?q=Bluebell').body.includes('Bluebell '+key));
   assert(npcPlannerActivity(g,net,m,{app:'Personal Planner',active:true},g.clock.min));
   const report=getNode(m.fs,'/home/'+p.login+'/Desktop/Personal Planner report.txt');
   assert(report.c.includes('Compare prices'));
   assert.equal(shop.units,1);
   buyer={p,net,m,key,path};
   break outer;
  }
 }
}
assert(buyer);
assert.match(publish(buyer.key,{version:2,title:'<b>New edition</b>'}),/Published/);
assert.match(resolve(g,shopURL).body,/&lt;b&gt;New edition/);
assert(!getNode(buyer.m.fs,buyer.path).c.includes('New edition'));
const restored=new Game(JSON.parse(JSON.stringify(g.s)));
assert.equal(restored.s.planShop.revenue,5);
assert(getNode(restored.world.nets[buyer.net.ip].machines.find(x=>x.lan===buyer.m.lan).fs,buyer.path).c.includes('Make a choice'));
const out=[],sh=new Shell(restored,1);
runTextPlan({g:restored,sh,out:t=>out.push(t)},textPlan('sales | grep Bluebell',sh.sess));
assert(out.join('').includes(shop.sales[0].id));
console.log('M33: resident discovery, settlement, retirement, Planner use, persistence and sales pipeline passed');
