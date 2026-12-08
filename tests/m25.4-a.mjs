// M25.4 A: real employment state, private fact retention and stable identities.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {RNG} from '../js/rng.js';
import {initWorldEvents,appendWorldEvent,worldEvent,publicEvent,resolveWorldIdentity,employmentFacts,recordEmploymentFact} from '../js/world-events.js';
import {splitSnapshot,joinSnapshot} from '../js/save-codec.js';
const g=Game.newGame('connected','m254-a');g.saveDisabled=true;
const sim=g.world.sim;
const p=Object.values(sim.people).find(p=>p.employer&&sim.orgs[p.employer].employees.length>1&&sim.orgs[p.employer].adminId!==p.id&&sim.orgs[p.employer].ownerId!==p.id);
assert(p);
const original=sim.orgs[p.employer],dest=Object.values(sim.orgs).find(o=>o!==original);
const oldRole=p.role,oldSalary=p.salary;
assert.equal(resolveWorldIdentity(g,{type:'person',id:p.id}),p);
assert.equal(resolveWorldIdentity(g,{type:'org',id:original.id}),original);
assert.equal(resolveWorldIdentity(g,{type:'household',id:p.household}),sim.households[p.household]);
assert.equal(resolveWorldIdentity(g,{type:'account',id:p.accChk}),g.acct(p.accChk));
assert.equal(resolveWorldIdentity(g,{type:'player',id:'player'}),g.p);
assert.equal(resolveWorldIdentity(g,{type:'person',id:'constructor'}),null);
assert.equal(resolveWorldIdentity(g,{type:'person',id:original.id}),null);
const news=appendWorldEvent(g,'labor',0,'Public fixture announcement',true,{org:original.id});
const publicCount=g.s.events.length;
const rng=new RNG('m254-employment');
assert(!g.employPerson(p,dest,rng)); // cannot implicitly transfer or double hire
assert(!g.unemployPerson({...p})); // canonical identity required
assert(g.unemployPerson(p));
assert(!g.unemployPerson(p));
assert(g.employPerson(p,dest,rng));
assert(!g.employPerson(p,dest,rng));
assert(!recordEmploymentFact(g,p,dest,'started',null));
assert.equal(p.employer,dest.id);
assert(!original.employees.includes(p.id)&&dest.employees.includes(p.id));
const facts=employmentFacts(g,p.id);
assert.deepEqual(facts.map(f=>f.kind),['employment.ended','employment.started']);
assert.deepEqual(facts.map(f=>f.organization.id),[original.id,dest.id]);
assert.deepEqual(facts[0].data,{role:oldRole,salary:oldSalary});
assert.equal(facts[1].data.role,p.role);
assert.equal(facts[1].data.salary,p.salary);
assert(facts.every(f=>!publicEvent(g,f.id)));
assert.equal(worldEvent(g,facts[0].id).id,facts[0].id);
assert.equal(publicEvent(g,news.id).text,'Public fixture announcement');
assert.equal(g.s.events.length,publicCount);
facts[0].data.salary=-1;
assert.equal(employmentFacts(g,p.id)[0].data.salary,oldSalary);
const saved=new Game(joinSnapshot(splitSnapshot(g.s)));saved.saveDisabled=true;
assert.deepEqual(employmentFacts(saved,p.id),employmentFacts(g,p.id));
assert.equal(resolveWorldIdentity(saved,{type:'person',id:p.id}).employer,dest.id);
const next=saved.s.worldEvents.next;initWorldEvents(saved);
assert.equal(saved.s.worldEvents.next,next);
assert(!recordEmploymentFact(saved,saved.world.sim.people[p.id],saved.world.sim.orgs[dest.id],'started',null));
// Narrow fixture stresses retention without performing thousands of FS reconciliations.
const person={id:'p1',role:'staff',salary:100,employer:'o1'},org={id:'o1',employees:['p1']};
const mini={s:{events:[]},world:{sim:{people:{p1:person},orgs:{o1:org}}},clock:{min:1}};
initWorldEvents(mini);
const report=appendWorldEvent(mini,'labor',0,'Separate public history',true);
for(let i=0;i<600;i++){
 assert(recordEmploymentFact(mini,person,org,'started',null));
 person.employer=null;org.employees=[];
 assert(recordEmploymentFact(mini,person,org,'ended',{org:'o1',role:'staff',salary:100}));
 person.employer='o1';org.employees=['p1'];mini.clock.min++;
}
assert.equal(employmentFacts(mini,'p1').length,1024);
assert.equal(mini.s.events.length,1);
assert(publicEvent(mini,report.id));
assert.equal(new Set(mini.s.worldEvents.facts.map(f=>f.id)).size,1024);
console.log('M25.4 A canonical identity, real employment facts, privacy, retention and snapshot round trip passed');
