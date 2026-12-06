// M21 relationship model: real virtual residents, migration and private sparse state.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {initRelationships,relationship,relationshipStep,recordRelationshipContact,relationshipWeight,RELATION_CAP} from '../js/relationships.js';
import {socialProfile} from '../js/social.js';
const g=Game.newGame('m21test','m21-relations'),sim=g.world.sim;
const a=sim.people[sim.order.find(id=>sim.people[id].contacts.length>0)],b=sim.people[a.contacts[0]];
assert.ok(relationship(g,a.id,b.id));
const state=JSON.stringify(g.s),again=new Game(JSON.parse(state));
assert.deepEqual(again.world.sim.people[a.id].relationships,a.relationships);
assert.deepEqual(again.world.sim.people[a.id].contacts,a.contacts);
const legacy=JSON.parse(state);delete legacy.relationships;
for(const p of Object.values(legacy.world.sim.people))delete p.relationships;
const migrated=new Game(legacy);
assert.ok(relationship(migrated,a.id,b.id));
assert.equal(migrated.world.sim.people[a.id].contacts.includes(b.id),true);
const e=relationship(g,a.id,b.id),before=e.familiarity;
assert.ok(g.sendEmail(a.email,b.email,'M21 fixture','Checking in').ok);
assert.equal(e.familiarity,Math.min(100,before+3));
for(let i=0;i<20;i++)g.sendEmail(a.email,b.email,'M21 fixture','Checking in again');
assert.equal(e.familiarity,Math.min(100,before+3));
assert.equal(e.interactions,1);
assert.ok(relationshipWeight(g,a.id,b.id)>=1);
assert.equal(recordRelationshipContact(g,a.id,a.id,'mail'),false);
assert.equal(recordRelationshipContact(g,a.id,'self','mail'),false);
const profile=socialProfile(g,a.id);if(profile)assert.equal(Object.hasOwn(profile,'relationships'),false);
// Independent small fixture: decay and family protection without economy noise.
const p={id:'p1',household:'h1',contacts:['p2','p3']},q={id:'p2',household:'h1',contacts:['p1']},z={id:'p3',household:'h2',contacts:['p1']};
const f={s:{seed:'decay'},clock:{min:0},world:{sim:{order:['p1','p2','p3'],people:{p1:p,p2:q,p3:z},households:{h1:{members:['p1','p2']},h2:{members:['p3']}},orgs:{}}}};
initRelationships(f);const family=p.relationships.p2.familiarity;
for(let d=1;d<=150;d++){f.clock.min=d*1440;relationshipStep(f);}
assert.ok(p.contacts.includes('p2'));assert.ok(p.relationships.p2.familiarity>=65);assert.equal(p.relationships.p2.familiarity,family);
assert.ok(!p.contacts.includes('p3'));assert.equal(relationship(f,'p1','p3'),null);
const snap=JSON.stringify(f);relationshipStep(f);assert.equal(JSON.stringify(f),snap);
for(const p of Object.values(sim.people))assert.ok(Object.keys(p.relationships).length<=RELATION_CAP);
console.log('M21 persistent relationship checks passed.');
