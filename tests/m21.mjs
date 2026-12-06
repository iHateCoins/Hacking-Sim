// M21 relationship model: real virtual residents, migration and private sparse state.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {initRelationships,relationship,relationshipStep,recordRelationshipContact,relationshipWeight,RELATION_CAP,playerImpression,recordPlayerContact,replyLikelihood,relationshipNeed,contactPriority,relationshipTone} from '../js/relationships.js';
import {socialProfile,socialAction,socialStep} from '../js/social.js';
import {relayRelationship,relayTradeWeight} from '../js/underground.js';
import {residentCase} from '../local-writing/v12.js';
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

// Actual player mail flow. The first successful contact establishes familiarity
// but trust requires a real response. A burst cannot reroll reply probability.
const h=Game.newGame('contact-test','m21-player'),people=h.world.sim.people;
const resident=Object.values(people).find(p=>p.email&&p.age>=18&&p.contacts?.some(id=>people[id]?.age>=18));
const adultContact=resident.contacts.find(id=>people[id]?.age>=18);
assert.equal(playerImpression(h,resident.id,'mail'),null);
assert.ok(h.playerSendEmail(resident.email,'Hello','A quick hello.').ok);
const impression=playerImpression(h,resident.id,'mail');
assert.equal(impression.familiarity,2);assert.equal(impression.trust,0);
const pending=h.s.npc.replies.length;
for(let i=0;i<10;i++)assert.ok(h.playerSendEmail(resident.email,'Hello','Again.').ok);
assert.equal(h.s.npc.replies.length,pending);assert.equal(impression.contacts,1);
assert.equal(playerImpression(h,resident.id,'consensus'),null);
assert.equal(recordPlayerContact(h,resident.id,'relay','received'),false);
assert.equal(recordPlayerContact(h,resident.id,'mail','answered'),true);
assert.equal(impression.trust,2);assert.equal(impression.reputation,1);
h.clock.min+=1440;
assert.equal(recordPlayerContact(h,resident.id,'mail','answered'),false);
assert.ok(h.playerSendEmail(resident.email,'Follow-up','How are you?').ok);
assert.equal(recordPlayerContact(h,resident.id,'mail','answered'),true);
assert.equal(impression.trust,4);assert.equal(impression.reputation,2);
assert.ok(replyLikelihood(h,resident)>=.4+.5*resident.persona.sociability);
const saved=new Game(JSON.parse(JSON.stringify(h.s)));
assert.deepEqual(playerImpression(saved,resident.id,'mail'),impression);
assert.equal(playerImpression(saved,resident.id,'consensus'),null);
// The display name is an optional label, not a new account or an alias link.
const originalUser=h.p.user;h.livingOnline=()=>true;
assert.ok(socialAction(h,'join',{bio:'Hello'}).ok);
assert.ok(socialAction(h,'bio',{displayName:'Neighborhood reader',bio:'Hello'}).ok);
assert.equal(socialProfile(h,'self').name,'Neighborhood reader');
assert.equal(h.p.user,originalUser);
assert.equal(h.s.underground.player.alias,'');
assert.equal(Object.hasOwn(socialProfile(h,'self'),'email'),false);
assert.equal(Object.hasOwn(socialProfile(h,'self'),'relationships'),false);
const socialPost=h.s.social.posts.find(x=>x.author!=='self'&&x.comments.length<12);
assert.ok(socialPost);
assert.ok(socialAction(h,'comment',{id:socialPost.id,body:'Thanks for sharing.'}).ok);
const socialImpression=playerImpression(h,socialPost.author,'consensus');
assert.equal(socialImpression.trust,0);assert.equal(socialImpression.familiarity,2);
assert.equal(impression.trust,4);
assert.ok(socialAction(h,'comment',{id:socialPost.id,body:'Interesting.'}).ok);
assert.equal(socialImpression.contacts,1);
assert.ok(socialAction(h,'bio',{displayName:'',bio:'Hello'}).ok);
assert.equal(socialProfile(h,'self').name,h.p.user);
// Alias cooperation is bilateral and does not use civilian identity records.
const alpha={alias:'alpha',contacts:{beta:6}},beta={alias:'beta',contacts:{alpha:6}};
assert.equal(relayRelationship(alpha,beta),'cooperative');
assert.equal(relayTradeWeight(alpha,beta),1.5);
beta.contacts.alpha=-3;
assert.equal(relayRelationship(alpha,beta),'strained');
assert.equal(relayTradeWeight(alpha,beta),.5);
// Established neglected ties contribute only bounded, optional social utility.
const contact=relationship(h,resident.id,adultContact);
if(contact){contact.familiarity=80;contact.trust=55;contact.since=0;contact.lastContact=0;
 h.clock.min=35*1440;assert.ok(relationshipNeed(h,resident)>0&&relationshipNeed(h,resident)<=1);
 assert.ok(contactPriority(h,resident.id,adultContact)>=relationshipWeight(h,resident.id,adultContact));
 const c=residentCase({g:h,seed:h.s.seed,sources:{}},resident.id,'Private email',adultContact);
 assert.equal(c.contextPacket.writer,resident.full);
 assert.equal(c.contextPacket.relationship,relationshipTone(h,resident.id,adultContact)==='familiar coworker'?'coworker':relationshipTone(h,resident.id,adultContact));
 assert.ok(!JSON.stringify(c.contextPacket).includes('Neighborhood reader'));
}
console.log('M21 communication, identity isolation, reply caps and alias cooperation checks passed.');
