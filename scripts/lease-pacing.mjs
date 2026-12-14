// Optional, disposable M43 experiment. One in-game hour per observation.
// The original lease routes stop at the first eviction and test a fresh lease after reload.
// Immediate, correct submissions estimate availability, not human solve time.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {DAY} from '../js/clock.js';
import {payCases,payAction,payStatus,practiceBooks,policeDocket,fileChronology} from '../js/investigations.js';
import {coverageOffers,coverageCapacity,changeCoverage} from '../js/business-public.js';
import {hostingStatus} from '../js/hosting-status.js';
import {mortgageQuote,STARTER_TERM,EXTENDED_TERM,MIN_MORTGAGE_SCORE,propertyCosts} from '../js/property.js';
import {managePlans,planTopics} from '../js/npc-planner.js';
import {resolve,newsHost} from '../js/web.js';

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

function civilianWork(g,result){
  if(g.livingFullInternet()&&hostingStatus(g,'citydirectory.net').ok){
   for(const c of payCases(g)){
    if(['Available','Active'].includes(payStatus(g,c))&&review(g,c))result.reviews++;
   }
   for(const c of policeDocket(g)){
    if(c.citation||!resolve(g,newsHost(g)+'/event/'+c.id).ok)continue;
    const delay=c.response?String(Math.floor(c.response.minute)-Math.floor(c.minute)):'none';
    fileChronology(g,{docket:c.source.id,ref:c.id,delay,finding:'unattributed'});
    if(c.citation)result.citations++;
   }
  }
}

function settleOffer(g,result){
   const offer=g.s.jobs.open.find(j=>j.currency==='fiat'&&!g.advancedJob(j)&&g.jobDoable(j));
   if(offer&&g.contractBoardAction('accept',offer.id).ok){
    const cash=g.p.money,done=g.s.jobs.done;
    g.completeJob(offer);
    assert.equal(g.s.jobs.done,done+1);
    result.jobs++;result.jobNet+=g.p.money-cash;
   }
}

function signClients(g){
 for(const q of coverageOffers(g)){
  if((g.s.coverage?.active.length||0)>=coverageCapacity(g))break;
  changeCoverage(g,'coverage-start',{org:q.org,fee:q.fee,version:g.s.coverage?.version??0});
 }
}

// Pay for broadband after the first payment, then look for new agreements
// once per day. Observe 30 payment dates with no further job settlements.
function monthOfClients(g){
 const days=[],work={reviews:0,citations:0};
 assert(g.livingSubscribe(2).ok);
 for(let day=1;day<=30;day++){
  if(day%7===1)g=new Game(JSON.parse(JSON.stringify(g.s)));
  if((g.s.coverage?.active.length||0)<coverageCapacity(g))signClients(g);
  days.push({cash:g.p.money,clients:g.s.coverage.active.length,missed:g.mortgage().missed});
  if(day===30)break;
  for(let hour=0;hour<DAY/60;hour++){
   g.tick(60);
   if(!g.propertyOwned()||g.s.busted)return {days,work,stopped:day};
   civilianWork(g,work);
  }
 }
 return {days,work};
}

// Continue from the first midnight, optionally seeking work when behind.
function firstWeek(g,clients=false,rescue=false){
 const week={reviews:0,citations:0,days:[]};
 const record=()=>week.days.push({cash:g.p.money,missed:g.mortgage()?.missed??null});
 record();
 if(clients){
  assert(g.livingSubscribe(2).ok);
  signClients(g);
  week.clients=g.s.coverage.active.length;
 }
 if(rescue)Object.assign(week,{jobs:0,jobNet:0});
 for(let hour=1;hour<=6*DAY/60;hour++){
  g.tick(60);
  if(!g.propertyOwned()||g.s.busted){week.stoppedAtHour=hour;break;}
  civilianWork(g,week);
  if(rescue&&g.mortgage()?.missed&&g.livingWorkReady()){
   week.firstMiss??=hour;
   const beforeJob=week.jobNet;
   settleOffer(g,week);
   if(week.jobNet>beforeJob)g=new Game(JSON.parse(JSON.stringify(g.s)));
  }
  if(hour*60%DAY===0)record();
 }
 return week;
}

// Mixed-income scenario. Civilian actions use normal filing and payment checks.
// Optional contracts model one successful standard fiat job every 12 or 24 minutes
// when available. Only the board and settlement run, not the work itself.
function mixed(snapshot,contracts){
 let g=new Game(JSON.parse(snapshot));
 const start=g.clock.min,elapsed=()=>(g.clock.min-start)/60;
 const house=g.propertyForSale().find(q=>q.kind==='ownedHouse');
 const {down,payment}=propertyCosts(g,house,true,term).quote;
 const result={seed:g.s.seed,contracts,reviews:0,citations:0,jobs:0,jobNet:0,moves:0,
  cashReady:null,creditReady:null,longestGap:0,purchase:null};
 for(const topic in planTopics)assert.match(managePlans(g,'plan-publish',{topic,price:5,title:planTopics[topic]+' checklist',
  steps:'Review your goals\nCompare your options\nSchedule the next step'}),/Published/);
 if(contracts)assert(g.undergroundJoin('quill43desk').ok);
 if(studio){
  const listing=g.propertyListings().filter(q=>q.kind==='studio').sort((a,b)=>a.daily-b.daily)[0];
  result.studioRent=listing.daily;
  result.monitoringDays=0;
 }
 let last=0;
 while(elapsed()<720){
  const before=g.p.money;
  g.tick(60);
  const l=g.s.living;
  if(l.housing==='street'||g.s.busted){result.stopped=elapsed();break;}
  if(studio){
   const notice=l.lease.decision?.action==='nonrenew'&&!l.lease.decision.moved;
   if((l.housing==='garage'&&g.p.money>=result.studioRent*4+40)||notice){
    const best=g.propertyListings().filter(q=>q.kind==='studio'&&q.id!==l.propertyId).sort((a,b)=>a.daily-b.daily)[0];
    if(best&&g.livingRent(best.kind,best.id).ok)result.moves++;
   }
   if(l.housing==='studio'&&elapsed()%24===0){
    signClients(g);
    if(g.s.coverage?.active.length)result.monitoringDays++;
   }
  }
  civilianWork(g,result);
  if(contracts&&elapsed()%cadence===0&&g.livingWorkReady()){
   settleOffer(g,result);
  }
  if(g.p.money>before){
   result.longestGap=Math.max(result.longestGap,elapsed()-last);
   last=elapsed();
  }
  if(g.p.money>=down)result.cashReady??=elapsed();
  if(g.creditScore()>=MIN_MORTGAGE_SCORE)result.creditReady??=elapsed();
  if(g.p.money>=propertyCosts(g,house).cash+payment&&g.creditScore()>=MIN_MORTGAGE_SCORE&&g.livingFullInternet()){
   const balance=g.p.money,score=g.creditScore();
   const bought=g.propertyBuy(house.id,true,term);
   if(bought.ok){
    result.purchase={minute:elapsed(),balance,score};
    g=new Game(JSON.parse(JSON.stringify(g.s)));
    assert.equal(g.propertyOwned().id,house.id);
    const due=g.mortgage().nextDue;
    while(g.clock.min<due)g.tick(60);
    assert.equal(g.mortgage().paid,payment);
    assert.equal(g.mortgage().missed,0);
    result.purchase.firstPayment=g.mortgage().paid;
    break;
   }
  }
  if(l.lease.decision?.action==='nonrenew'&&!l.lease.decision.moved){
   const other=g.garageListings().find(q=>q.id!==l.garageId);
   if(other&&g.livingGarage(other.id).ok)result.moves++;
  }
 }
 result.longestGap=Math.max(result.longestGap,(result.purchase?.minute??elapsed())-last);
 const summary={...result,fees:practiceBooks(g).income,sales:g.s.planShop.revenue,cash:g.p.money,score:g.creditScore()};
 if(month&&result.purchase)summary.month=monthOfClients(g);
 else if(week&&result.purchase){
  const branch=()=>new Game(JSON.parse(JSON.stringify(g.s)));
  if(compareClients){
   summary.clients=firstWeek(branch(),true);
   summary.rescue=firstWeek(branch(),false,true);
  }
  summary.week=firstWeek(g);
 }
 return summary;
}
const studio=process.argv[2]==='--studio';
const month=['--month','--month-daily'].includes(process.argv[2]);
const term=month||process.argv[2]==='--extended'?EXTENDED_TERM:STARTER_TERM;
const compareClients=term===EXTENDED_TERM||process.argv[2]==='--clients';
const cadence=['--daily','--month-daily'].includes(process.argv[2])?24:12;
const week=compareClients||process.argv[2]==='--week'||cadence===24;
const onlyContracts=week||process.argv[2]==='--contracts';
const compare=studio||onlyContracts||process.argv[2]==='--mixed';
const seeds=process.argv.slice(compare?3:2);
for(const seed of seeds.length?seeds:['pi','north','trade']){
 const snapshot=start(seed);
 for(const active of studio?[false]:onlyContracts?[true]:[false,true])console.log(JSON.stringify((compare?mixed:simulate)(snapshot,active)));
}
