// Local documentation is read-only and bypasses only the fictional local host.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {resolve,submit,POS_WIKI_HOST} from '../js/web.js';
import {COMMANDS} from '../js/commands.js';
import {desktopLayout,setDesktopPin} from '../js/desktop-layout.js';
const g=Game.newGame('wikicheck','m27-wiki');g.saveDisabled=true;
assert.equal(g.livingOnline(),false);
const home=resolve(g,POS_WIKI_HOST);
assert.equal(home.ok,true);assert.equal(home.local,true);assert.match(home.body,/POS Wiki/);
for(const topic of ['Getting started','Independent operator','Infrastructure','Specialization'])assert(home.body.includes(topic));
for(const id of ['getting-started','independent-operator','infrastructure','specialization']){const p=resolve(g,POS_WIKI_HOST+'/'+id);assert(p.ok);assert.match(p.body,/Related articles/);}
assert.equal(resolve(g,'webseek.net').ok,false);
const terminal=resolve(g,POS_WIKI_HOST+'/terminal');
assert.equal(terminal.local,true);assert.match(terminal.body,/Terminal reference/);
for(const name of ['tutorial','linklab','help'])assert(terminal.body.includes(COMMANDS[name].usage.replaceAll('<','&lt;').replaceAll('>','&gt;')));
assert.match(resolve(g,POS_WIKI_HOST+'/method').body,/METHOD/);
assert.match(resolve(g,POS_WIKI_HOST+'/madness').body,/MAD STUDIO/);
const search=submit(g,POS_WIKI_HOST,'wiki-search',{q:'LinkLab'});assert.match(search.goto,/q=LinkLab/);assert.match(resolve(g,search.goto).body,/Networking/);
assert.equal(resolve(g,POS_WIKI_HOST+'/missing').ok,false);
assert(!resolve(g,POS_WIKI_HOST+'?q=%3Cscript%3E').body.includes('<script>'));
assert.equal(submit(g,POS_WIKI_HOST,'unknown',{}).goto,POS_WIKI_HOST);
assert(desktopLayout(g).pins.includes('pos-wiki'));setDesktopPin(g,'pos-wiki',false);assert(!desktopLayout(g).pins.includes('pos-wiki'));
const old={s:{desktopLayout:{pins:['browser'],websites:[],next:1}}};assert(desktopLayout(old).pins.includes('pos-wiki'));setDesktopPin(old,'pos-wiki',false);assert(!desktopLayout(old).pins.includes('pos-wiki'));
assert(g.livingCoffee().ok);assert.equal(resolve(g,POS_WIKI_HOST+'/method').ok,true);assert.equal(resolve(g,'webseek.net').ok,false);
// Mentor notes follow actual board membership, at most one new note per game day.
assert(g.livingGarage(g.garageListings()[0].id).ok);
const m=g.s.underground.mentor,notes=()=>g.s.mail.filter(x=>['Finding your footing','One job at a time'].includes(x.subject));
g.mentorTick();assert.equal(notes().length,0);
assert(g.undergroundJoin('wikicheck').ok);g.mentorTick();assert.equal(notes().length,1);assert.equal(notes()[0].from,'Unknown');
assert(!notes()[0].body.includes(g.mentorActor().alias));
g.s.jobs.done=1;g.mentorTick();assert.equal(notes().length,1);
g.s.clock.min+=1440;g.s.onboarding={mode:'off'};g.mentorTick();assert.equal(notes().length,1);
g.s.onboarding={mode:'on'};g.mentorTick();assert.equal(notes().length,2);
g.s.clock.min+=1440;g.mentorTick();assert.equal(notes().length,2);
g.s.jobs.done=3;g.mentorTick();assert(m.advice);assert(g.s.mail.some(x=>x.subject==='A little advice'));
const loaded=new Game(JSON.parse(JSON.stringify(g.s)));loaded.saveDisabled=true;loaded.mentorTick();
assert.equal(loaded.s.mail.filter(x=>['Finding your footing','One job at a time'].includes(x.subject)).length,2);
console.log('M27 Wiki: offline and restricted routing, registry-derived references, search, escaping and pin preferences passed');
