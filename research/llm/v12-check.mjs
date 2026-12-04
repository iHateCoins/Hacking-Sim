// Focused V12 policy + real simulation smoke, no model calls or normal profile writes.
import assert from 'node:assert/strict';
import {createResearchCity,advanceResearchCity,citySummary,residentChoices,contactChoices,residentCase,connectedCases,validEmailEnding} from './standalone/v12.js';
import {buildPrompt,inspectOutput} from './standalone/prompts.js';
globalThis.localStorage??={getItem(){return null;},setItem(){throw Error('Unexpected research storage write');},removeItem(){throw Error('Unexpected research storage removal');}};
const {Game}=await import('../../js/game.js');
const city=createResearchCity(Game,'greyline-v12-check');
const start=citySummary(city);
assert.ok(start.population>=100);
assert.equal(city.g.saveDisabled,true);
assert.equal(start.advancedDays,0);
const end=advanceResearchCity(city,7);
assert.equal(end.minute-start.minute,7*1440);
assert.equal(end.advancedDays,7);
const people=residentChoices(city);
assert.ok(people.length&&people.some(p=>p.contacts>0));
const p=people.find(p=>p.events>0)||people[0];
const before=JSON.stringify(city.g.s);
const diary=residentCase(city,p.id,'Private journal');
assert.equal(diary.contextPacket.writer,p.name);
assert.equal(diary.simulationEvidence.residentId,p.id);
if(p.events>0){
 const e=diary.simulationEvidence.source.event;
 assert.ok(e&&e.minute<=end.minute);
 assert.ok(city.g.world.sim.people[p.id].experience.events.some(x=>x.kind===e.kind&&x.minute===e.minute));
}
const sender=people.find(p=>p.contacts>0);
const q=contactChoices(city,sender.id)[0];
const email=residentCase(city,sender.id,'Private email',q.id);
assert.equal(email.contextPacket.recipient,q.name);
assert.equal(email.simulationEvidence.source.recipientId,q.id);
assert.ok(city.g.world.sim.people[sender.id].contacts.includes(q.id));
assert.ok(validEmailEnding('Good to hear from you.\n\nBest,\n'+sender.name,email));
assert.ok(!inspectOutput('Good to hear from you.\n\nBest,\n'+sender.name,email).flags.includes('unfinished ending'));
assert.ok(inspectOutput('Good to hear from you.\n\nBest,\n[Your Name]',email).flags.includes('possible placeholder'));
assert.ok(inspectOutput('I was thinking about',email).flags.includes('unfinished ending'));
const chain=connectedCases(city),reply=chain.next('Hope things go well. What do you think?'),last=chain.last('I agree.');
assert.ok(city.g.world.sim.people[chain.first.simulationEvidence.residentId].contacts.includes(reply.simulationEvidence.residentId));
assert.equal(last.simulationEvidence.residentId,chain.first.simulationEvidence.residentId);
assert.equal(reply.quotedMessage,'Hope things go well. What do you think?');
for(const c of [diary,email,chain.first,reply,last]){
 const prompt=buildPrompt(c);
 assert.equal(prompt.version,'npc-v12.1-simulation');
 assert.equal(prompt.maxTokens,256);
 assert.equal(prompt.prefix,'');
 assert.ok(prompt.formatted.includes(c.contextPacket.writer));
 assert.ok(!Object.hasOwn(c.contextPacket,'mail'));
 assert.ok(!Object.hasOwn(c.contextPacket,'accSav'));
 assert.ok(!Object.hasOwn(c.contextPacket,'homePw'));
}
assert.equal(JSON.stringify(city.g.s),before,'Selecting writing cases must not mutate city');
console.log('V12 production simulation checks:',JSON.stringify(end));
