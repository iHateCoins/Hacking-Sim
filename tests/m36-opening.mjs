import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {resolve,submit,DIR_HOST} from '../js/web.js';
import {introGuidance} from '../js/onboarding.js';
import {Shell} from '../js/shell.js';
import {COMMANDS} from '../js/commands.js';
import {payStatus,payCases} from '../js/investigations.js';

const base=DIR_HOST+'/inquiries';
for(const [index,seed] of ['pi','m25-garage','north','trade','quartz'].entries()){
 let g=Game.newGame('quill',seed);
 assert(g.livingCoffee().ok);
 const lot=g.garageListings()[index%g.garageListings().length],start=g.p.money;
 assert(g.livingGarage(lot.id).ok);
 const {id,amount,daily,fee,ref,person,until}=g.s.rentReview;
 const acc=g.world.sim.people[person].accChk;
 assert.equal(amount,start-g.p.money);
 assert.equal(amount/daily,4);
 assert.equal(introGuidance(g).stage,'invitation');
 const page=()=>resolve(g,base+'?id='+id).body;
 const send=(action,fields={})=>submit(g,DIR_HOST,action,{id,...fields}).receipt;
 const term=(args,piping=false,viaAlias=false)=>{
  const lines=[];
  COMMANDS.inquiries.run({g,sh:new Shell(g,1),piping,viaAlias,out:t=>lines.push(t)},args);
  return lines.join('\n');
 };
 assert.match(page(),/Reconcile a garage advance/);
 assert(!page().includes('rent-posting.txt'));
 assert(term([]).includes(id));
 assert.match(term(['accept',id],true),/outside/);
 assert.match(term(['accept',id],false,true),/alias/);
 assert.equal(payStatus(g,g.s.rentReview),'Available');
 assert.match(index%2?term(['accept',id]):send('pi-accept'),/delivered/);
 assert.match(send('pi-accept'),/no longer/);
 assert.equal(g.p.mail.filter(m=>m.subj.startsWith(id)).length,1);
 assert.match(page(),/name="days"/);
 assert(term([id]).includes(ref+' | $'+amount));
 g=new Game(JSON.parse(JSON.stringify(g.s)));
 assert.equal(introGuidance(g).stage,'review');
 const before=g.p.money,owner=g.acctBalance(acc);
 assert.match(send('pi-file',{ref,days:3}),/Check/);
 assert.match(term(['file',id,'bogus','4']),/Check/);
 assert.equal(g.p.money,before);
 if(index===4){
  g.clock.min=until;
  assert.match(send('pi-file',{ref,days:4}),/no longer/);
  assert.equal(g.p.money,before);
  continue;
 }
 assert.match(index%2?send('pi-file',{ref,days:4}):term(['file',id,ref,'4']),/deposited/);
 assert.match(send('pi-file',{ref,days:4}),/no longer/);
 assert.equal(g.p.money,before+fee);
 assert.equal(g.acctBalance(acc),owner-fee);
 assert.equal(g.s.jobs.done,0);
 assert.equal(g.s.investigations.books.reviews,1);
 assert.equal(g.s.investigations.books.income,fee);
 assert.equal(introGuidance(g).stage,'independent');
 assert(!introGuidance(g).automatic);
 assert(!g.livingWorkReady());
 assert.equal(payCases(g).length,0);
}
console.log('M36.5 opening passed across five seeds');
