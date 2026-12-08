// M25 integrated seeded starter contract, independent review, lease timing and snapshot measurements.
// Direct fixture access to simulated evidence avoids timing-dependent manual input;
// no injected player cash and no bypass of contract acceptance/settlement.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {DAY} from '../js/clock.js';
import {RNG} from '../js/rng.js';
import {getNode,put,file} from '../js/fs.js';
import {resolve,newsHost} from '../js/web.js';
import {recordFinancialObservation,submitIndependentReport} from '../js/investigations.js';
import {splitSnapshot,joinSnapshot,changedSections} from '../js/save-codec.js';
import {ECONOMIC_PROGRESSION} from '../js/living.js';
import {mortgageQuote} from '../js/property.js';
import {PARTS} from '../js/rig.js';
const samples=[];
for(const seed of ['m25-journey-a','m25-journey-b']){
 const g=Game.newGame('journey',seed);g.saveDisabled=true;
 assert.equal(g.p.money,120);assert(g.livingCoffee().ok);assert(g.livingGarage(g.garageListings()[0].id).ok);assert.equal(g.p.money,80);
 assert(g.undergroundJoin('journey').ok);
 const starter=g.s.jobs.open.find(j=>j.starter&&j.currency==='fiat'&&g.jobDoable(j));
 assert(starter);assert(g.contractBoardAction('accept',starter.id).ok);
 const balance=g.p.money,owed=g.s.benefactor.owed;
 if(starter.type==='creds')assert(g.contractBoardAction('submit',starter.id,starter.answer).ok);
 else {const target=g.world.nets[starter.ip].machines.find(m=>m.lan===starter.lan),evidence=getNode(target.fs,starter.path);assert(evidence?.t==='f');put(g.homeNet.machines[1].fs,'/home/'+g.p.user+'/contract-evidence.txt',file(evidence.c,g.p.user,false),g.clock.min);g.checkJobs();}
 assert.equal(g.s.jobs.done,1);assert.equal(g.p.money,balance+starter.reward-Math.min(owed,starter.reward));assert.equal(g.s.benefactor.owed,0);
 const studio=g.propertyListings().filter(q=>q.kind==='studio').sort((a,b)=>a.daily-b.daily)[0];assert(g.livingRent(studio.kind,studio.id).ok);assert(g.livingWired());
 // Fixture event uses actual treasury ledger and genuine report validation/settlement.
 if(seed.endsWith('b')){
   const bankNet=Object.values(g.world.nets).find(n=>!n.player&&g.world.sim.orgs[n.orgId]?.kind==='bank'&&g.world.sim.orgs[n.orgId].adminId),bank=g.world.sim.orgs[bankNet.orgId],client=g.world.sim.people[bank.adminId];
   const tx=g.tx(g.s.fin.extWorld,bank.accOp,12000,'Emergency bank recapitalization');
   const event=g.recordEvent('finance',3,bank.name+' received emergency capital after a liquidity crisis.',true,{org:bank.id});
   assert(recordFinancialObservation(g,event,bank,{kind:'capital',transaction:tx}));
   const item=g.s.investigations.financials.find(x=>x.id===event.id),path='/home/'+g.p.user+'/treasury.txt';
   put(g.homeNet.machines[1].fs,path,file(item.observation.line,g.p.user,false),g.clock.min);
   assert(resolve(g,newsHost(g)+'/event/'+event.id).ok);
   const before=g.p.money,report={event:event.id,recipient:client.email,conclusion:'capital received',records:[path,event.id]};
   const result=submitIndependentReport(g,report);assert(result.ok&&result.outcome==='complete');assert.equal(g.p.money,before+result.amount);assert(submitIndependentReport(g,report).err);
 }
 const begin=performance.now(),sections=splitSnapshot(g.s),ms=performance.now()-begin;
 const raw=joinSnapshot(sections);assert.deepEqual(raw,JSON.parse(JSON.stringify(g.s)));
 const loaded=new Game(raw);loaded.saveDisabled=true;assert.equal(loaded.p.money,g.p.money);assert.equal(loaded.s.living.utility.rate,g.s.living.utility.rate);assert.equal(loaded.s.credit.ip,g.s.credit.ip);
 const next=splitSnapshot(g.s);assert.equal(changedSections(sections,next).puts.length,0);
 samples.push({seed,starterReward:starter.reward,cash:g.p.money,studio:studio.daily,saveSplitMs:Math.round(ms),sections:Object.keys(sections).length,bytes:new TextEncoder().encode(JSON.stringify(sections)).byteLength,flows:g.economicFlowSummary().netExternal});
}
let nonrenew=0;const rolls=256;
for(let i=0;i<rolls;i++){const seed='m25-lease-sample-'+i;let hit=false;for(let seq=1;seq<=3;seq++)if(new RNG('lease:'+seed+':'+seq).next()<ECONOMIC_PROGRESSION.nonrenewalChance)hit=true;if(hit)nonrenew++;}
assert(nonrenew>rolls/2,'most players should see notice by four renewals');
const budget=['board0','cpu0','ram0DDR3','gpu0','psu0','storage0','case0'].reduce((sum,id)=>sum+PARTS[id].price,0),mortgage=mortgageQuote(100000);
// Planning illustration, not elapsed human playtime: use two hours of $800/hr
// followed by ten hours of $2400/hr, one budget PC and 25 days of $75 rent.
const scenario=120-40-120+2*800+10*2400-budget-25*75-50;
console.log('M25 H seeded lifecycle: '+JSON.stringify(samples));
console.log('M25 H lease sample: '+nonrenew+'/'+rolls+' had a nonrenewal among three eligible renewals; introductory term protected.');
console.log('M25 H illustrative 12-hour budget: $'+scenario+' against $'+mortgage.down+' down; assumes stated income, not measured gameplay.');
assert(scenario>mortgage.down);
console.log('M25 H integrated contracts, independent report, current-schema snapshots and economic scenario passed');
