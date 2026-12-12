import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {Shell} from '../js/shell.js';
import {DAY} from '../js/clock.js';
import {payCases,payStatus,payDocuments} from '../js/investigations.js';
import {resolve,submit,DIR_HOST} from '../js/web.js';
import {COMMANDS,runTextPlan,textPlan} from '../js/commands.js';
import {npcAppWeight} from '../js/software.js';
import {playerImpression} from '../js/relationships.js';
let g=Game.newGame('quill','pi');
assert(g.livingCoffee().ok);
assert(g.livingGarage(g.garageListings()[0].id).ok);
const base=DIR_HOST+'/inquiries';
const page=id=>resolve(g,base+'?id='+id).body;
const send=(action,id,fields={})=>submit(g,DIR_HOST,action,{id,...fields}).receipt;
function step(d){g.clock.min=d*DAY;g.economicStep(1);g.s.econ.day=d;}
function terminal(id){
 const lines=[],ctx={g,sh:new Shell(g,1),out:(t,c)=>{if(c==='err')throw Error(t);lines.push(t);}};
 runTextPlan(ctx,textPlan('inquiries '+id+' | sort',ctx.sh.sess));
 return lines.join('\n');
}
assert.equal(payCases(g).length,0);
const outcomes=new Set();
for(let d=1;d<=14;d++){
 step(d);
 const c=payCases(g).find(c=>payStatus(g,c)==='Available');
 if(!c)continue;
 const {id,person,first,next}=c;
 const p=g.world.sim.people[person];
 assert(!page(id).includes(p.full));
 assert.throws(()=>terminal(id),/active inquiry/);
 assert(next.minute>first.minute&&first.org!==next.org);
 assert(g.s.worldEvents.facts.some(e=>e.id===c.event&&e.subject.id===person&&e.organization.id===first.org));
 const correct={ref:next.ref,finding:next.org?'new':'assistance',net:next.amount-next.tax};
 assert.match(send('pi-file',id,correct),/no longer/);
 assert.match(send('pi-accept',id),/delivered/);
 assert.match(send('pi-accept',id),/no longer/);
 assert(page(id).includes(next.ref));
 const mail=g.p.mail.filter(m=>m.subj.startsWith(id+' · Deposit'));
 assert.equal(mail.length,1);
 assert.deepEqual(mail[0].attachments.map(x=>x.content),payDocuments(c).map(x=>x.content));
 assert(terminal(id).includes(next.ref));
 if(!outcomes.size)g=new Game(JSON.parse(JSON.stringify(g.s)));
 const before=g.p.money,client=g.acctBalance(p.accChk);
 for(const bad of [{ref:first.ref},{finding:'former'},{net:0}])assert.match(send('pi-file',id,{...correct,...bad}),/does not match/);
 assert.equal(g.p.money,before);
 assert.match(send('pi-file',id,correct),/accepted/);
 assert.match(send('pi-file',id,correct),/no longer/);
 assert.equal(g.p.money,before+36);
 assert.equal(g.acctBalance(p.accChk),client-36);
 assert(playerImpression(g,person).trust>=4);
 assert.throws(()=>terminal(id),/active inquiry/);
 outcomes.add(correct.finding);
 if(outcomes.size===2)break;
}
assert.equal(outcomes.size,2);
const seeker=Object.values(g.world.sim.people).find(p=>!p.employer&&p.searchStarted!=null&&p.sent?.some(m=>m.subj==='Looking for work'));
assert(seeker);
assert(npcAppWeight('Mail',seeker,false,g.clock.min)>npcAppWeight('Mail',seeker,false,g.clock.min+20*DAY));
for(let i=g.s.econ.day+1;i<=20;i++){
 step(i);
 const job=payCases(g).find(c=>payStatus(g,c)==='Available');
 if(!job)continue;
 assert.match(send('pi-accept',job.id),/delivered/);
 g.clock.min=job.until;
 assert.equal(payStatus(g,job),'Expired');
 assert.match(send('pi-file',job.id),/no longer/);
 break;
}
console.log('M32 civilian PI · real employment records, authorized mail, job search, findings and ledger passed');
