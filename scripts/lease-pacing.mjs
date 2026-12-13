// Optional, disposable M43 experiment. One in-game hour per observation.
// Both routes stop at the first eviction and test a fresh lease after reload.
// Immediate, correct submissions estimate availability, not human solve time.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {DAY} from '../js/clock.js';
import {payCases,payAction,payStatus,practiceBooks} from '../js/investigations.js';
import {hostingStatus} from '../js/hosting-status.js';
import {mortgageQuote} from '../js/property.js';

function rent(g){
 assert(g.livingCoffee().ok);
 assert(g.livingGarage(g.garageListings()[0].id).ok);
 assert(g.livingFullInternet());
}
function start(seed){
 const g=Game.newGame('quill',seed);
 rent(g);
 const r=g.s.rentReview;
 assert.match(payAction(g,'pi-accept',{id:r.id}),/delivered/);
 assert.match(payAction(g,'pi-file',{id:r.id,ref:r.ref,days:r.amount/r.daily}),/deposited/);
 return JSON.stringify(g.s);
}
function review(g,c){
 const {id}=c;
 if(payStatus(g,c)==='Available')payAction(g,'pi-accept',{id});
 if(payStatus(g,c)!=='Active')return false;
 const {first,next}=c,net=next.amount-next.tax;
 const before=g.p.money;
 payAction(g,'pi-file',{id,ref:next.ref,net,finding:next.org?'new':'assistance',change:net-first.amount+first.tax});
 if(c.paid==null)return false;
 assert.equal(g.p.money,before+c.fee);
 return true;
}
function simulate(snapshot,active){
 let g=new Game(JSON.parse(snapshot));
 const t=g.clock.min,minutes=()=>(g.clock.min-t)/60;
 const down=mortgageQuote(g.propertyForSale().find(q=>q.kind==='ownedHouse').price).down;
 const row={seed:g.s.seed,route:active?'deposit reviews':'opening only',down,firstRenewalCash:null,
  firstReviewMinute:null,reviews:0,moves:0,longestPaymentGap:0,peakCash:g.p.money,evictionMinute:null};
 let last=t;
 while(g.clock.min<t+30*DAY){
  g.tick(60);
  assert(!g.s.busted);
  const l=g.s.living;
  if(l.housing==='street'){row.evictionMinute=minutes();break;}
  if(l.lease.seq&&row.firstRenewalCash===null){
   assert.equal(l.lease.history[0].action,'renew');
   row.firstRenewalCash=g.p.money;
  }
  if(!active)continue;
  if(!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)continue;
  for(const c of payCases(g)){
   if(!['Available','Active'].includes(payStatus(g,c))||!review(g,c))continue;
   row.firstReviewMinute??=minutes();
   row.reviews++;
   row.longestPaymentGap=Math.max(row.longestPaymentGap,(g.clock.min-last)/60);
   last=g.clock.min;
   row.peakCash=Math.max(row.peakCash,g.p.money);
  }
  if(l.lease.decision?.action==='nonrenew'&&!l.lease.decision.moved){
   const other=g.garageListings().find(q=>q.id!==l.garageId);
   if(other&&g.livingGarage(other.id).ok)row.moves++;
  }
 }
 row.longestPaymentGap=Math.max(row.longestPaymentGap,(g.clock.min-last)/60);
 Object.assign(row,{elapsedMinutes:minutes(),fees:practiceBooks(g).income,cash:g.p.money,credit:g.creditScore()});
 if(row.evictionMinute!==null){
  // Cash here already includes any recovery assistance. Never issue a second advance.
  row.advances=g.s.benefactor.advances;
  g=new Game(JSON.parse(JSON.stringify(g.s)));
  assert.equal(g.recoveryAdvance(),0);
  assert.equal(g.p.money,row.cash);
  rent(g);
  row.afterRehousing=g.p.money;
 }
 return row;
}
const seeds=process.argv.slice(2);
for(const seed of seeds.length?seeds:['pi','north','trade']){
 const snapshot=start(seed);
 for(const active of [false,true])console.log(JSON.stringify(simulate(snapshot,active)));
}
