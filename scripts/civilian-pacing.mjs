// Optional pacing probe. No persistent saves. Time is simulated in 15-second steps.
// One run observes opportunities without taking them. A second run follows
// a paying client across a reload, so it cannot affect the observation.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {Shell} from '../js/shell.js';
import {COMMANDS,shellArgs,runTextPlan,textPlan} from '../js/commands.js';
import {matchingOpenings,payCases,payStatus,policeDocket} from '../js/investigations.js';
import {openCheckout} from '../js/business-public.js';
import {introGuidance} from '../js/onboarding.js';
import {DAY} from '../js/clock.js';

import {contactStatus,coverageOffers} from '../js/business-public.js';
const late=process.argv[2]==='--late-contacts';
const contacts=late||process.argv[2]==='--contacts';
const leads=contacts||process.argv[2]==='--leads';
const requested=process.argv.slice(leads?3:2);
const seeds=requested.length?requested:['pi','north','trade','m25-garage','quartz'];

function terminal(g){
 const sh=new Shell(g,1);
 return line=>{
  const out=[],ctx={sh,g,line,out:(s,k)=>{if(k==='err')throw Error(s);out.push(s);}};
  const plan=textPlan(line,sh.sess);
  if(plan)runTextPlan(ctx,plan);
  else COMMANDS.inquiries.run(ctx,shellArgs(line,sh.sess));
  return out.join('\n');
 };
}

function start(seed){
 const g=Game.newGame('quill',seed);
 assert(g.livingCoffee().ok);
 assert(g.livingGarage(g.garageListings()[0].id).ok);
 const r=g.s.rentReview,cmd=terminal(g);
 assert(r,'No rental review for '+seed);
 assert.match(cmd('inquiries accept '+r.id),/delivered/);
 assert(cmd('inquiries '+r.id+' | sort').includes(r.ref));
 assert.match(cmd('inquiries file '+r.id+' '+r.ref+' '+r.amount/r.daily),/deposited/);
 assert.equal(introGuidance(g).stage,'independent');
 return g;
}
const deposit=g=>payCases(g).find(c=>payStatus(g,c)==='Available');
function observe(seed){
 const g=start(seed),t=g.clock.min;
 const result={seed,retail:null,police:null,deposit:null};
 while(g.clock.min<=t+7*DAY){
  const minutes=(g.clock.min-t)/60;
  if(openCheckout(g))result.retail??=minutes;
  if(policeDocket(g).some(c=>!c.citation))result.police??=minutes;
  if(deposit(g))result.deposit??=minutes;
  if(!Object.values(result).includes(null))break;
  g.tick(15);
 }
 return result;
}
function follow(seed){
 let g=start(seed);
 const end=g.clock.min+7*DAY;
 while(!deposit(g)&&g.clock.min<end)g.tick(15);
 const c=deposit(g);
 if(!c)return null;
 const {id,next}=c;
 assert.match(terminal(g)('inquiries accept '+id),/delivered/);
 g=new Game(JSON.parse(JSON.stringify(g.s)));
 const cmd=terminal(g);
 assert(cmd('inquiries '+id+' | sort').includes(next.ref));
 const before=g.p.money;
 assert.match(cmd(['inquiries file',id,next.ref,next.org?'new':'assistance',next.amount-next.tax].join(' ')),/accepted/);
 assert.equal(g.p.money,before+c.fee);
 assert(!g.livingWorkReady()&&g.s.jobs.done===0);
 assert.equal(introGuidance(g).stage,'independent');
 assert.equal(g.s.investigations.books.reviews,2);
 return g.s.investigations.books.income;
}
// --leads compares two alternative histories, each using the same starting
// profile. Keep unsuccessful introductions visible in the output.
function place(seed){
 const startState=start(seed);
 const lead=startState.s.communityLead;
 if(!lead)return [{seed,result:'No request'}];
 return matchingOpenings(startState,lead).slice(0,2).map(o=>{
  const g=new Game(JSON.parse(JSON.stringify(startState.s)));
  const t=g.clock.min,cmd=terminal(g);
  const row={seed,employer:o.domain,role:lead.formerRole};
  assert.match(cmd('inquiries refer '+lead.id+' '+o.domain),/Lead sent/);
  while(g.clock.min-t<3*DAY){
   g.tick(15);
   const a=g.s.communityLead.application;
   if(!a.pending&&!a.started)return {...row,result:a.status};
   const c=payCases(g).find(x=>x.repeat===lead.id);
   if(!c)continue;
   assert.equal(c.next.org,o.id);
   assert.match(cmd('inquiries accept '+c.id),/delivered/);
   const net=c.next.amount-c.next.tax,delta=net-c.first.amount+c.first.tax;
   const before=g.p.money;
   assert.match(cmd(['inquiries file',c.id,c.next.ref,'new',net,delta].join(' ')),/accepted/);
   assert.equal(g.p.money,before+c.fee);
   if(contacts){
    if(late)for(let k=0;k<2*DAY;k+=15)g.tick(15);
    if(!c.contact)return {...row,result:'No invitation'};
    assert.match(cmd('inquiries checkin '+c.id),/Message sent/);
    while(contactStatus(g,c)==='Waiting for reply')g.tick(15);
    const result=contactStatus(g,c);
    if(result!=='Brief requested')return {...row,result};
    const team=c.contact.kind==='team';
    const lines=cmd('inquiries brief '+c.id+' | head -n 128').split('\n');
    const beforeIds=new Set(lines.filter(x=>x.startsWith('Before')).map(x=>x.split(/\s+/)[1]));
    const sample=team?lines.filter(x=>x.startsWith('After')).map(x=>({ref:x.split(/\s+/)[1]})).filter(x=>!beforeIds.has(x.ref)):lines.map(line=>{
     const [ref,stars]=line.split(/\s+/);
     return {ref,rating:Number(stars.split('/')[0])};
    });
    const best=team?sample[0]:sample.reduce((a,b)=>b.rating<a.rating?b:a);
    const low=team?sample.length:sample.filter(x=>x.rating<=2).length;
    const balance=g.p.money;
    assert.match(cmd(['inquiries brief',c.id,best.ref,low].join(' ')),/Brief paid/);
    assert.equal(g.p.money,balance+c.contact.fee);
    return {...row,result:'Brief paid',kind:c.contact.kind,minutes:(g.clock.min-t)/60,fee:c.contact.fee,
     invitation:coverageOffers(g).some(q=>q.org===o.id&&q.introduced)};
   }
   return {...row,result:'Paid',minutes:(g.clock.min-t)/60,fee:c.fee};
  }
  return {...row,result:'No review within three days'};
 });
}
if(leads){
 for(const seed of seeds)for(const row of place(seed))console.log(JSON.stringify(row));
}else{
console.log('Minutes after move-in at normal speed. null = unseen within seven in-game days. Income in dollars.');
for(const seed of seeds)console.log({...observe(seed),income:follow(seed)});
}
