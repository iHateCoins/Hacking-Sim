import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {resolve,newsHost,submit} from '../js/web.js';
import {RENTAL_HOST} from '../js/living.js';
import {hostingStatus} from '../js/hosting-status.js';

const g=Game.newGame('review','m28-sites');
g.saveDisabled=true;
const orgs=g.world.sim.orgs,bank=orgs[g.p.bank].domain,mail=g.p.email.split('@')[1];
assert(resolve(g,'help.pos.local').local);
assert(g.livingCoffee().ok);
const guest=resolve(g,'webseek.net');
assert(!guest.ok&&guest.theme==='guest');
for(const u of [RENTAL_HOST,bank,mail])assert(guest.body.includes('data-url="'+u+'"'));
assert(!resolve(g,'statusphere.net').ok);
const rental=resolve(g,RENTAL_HOST);
assert.equal((rental.body.match(/data-garage="true"/g)||[]).length,g.garageListings().length);
assert.equal(submit(g,RENTAL_HOST,'rentgarage',{id:g.garageListings()[0].id}).goto,RENTAL_HOST);
assert(resolve(g,RENTAL_HOST).body.includes('data-lease-sort'));
const urls=['webseek.net','citydirectory.net','statusphere.net',bank,mail,newsHost(g),'hushx.market','softwaredepot.net','rebyte.market','circuitdirect.shop',RENTAL_HOST,'help.pos.local'];
const marks=new Set();
for(const url of urls){
 const page=resolve(g,url);
 assert(page.ok,url);
 assert(page.icon&&page.body.includes(page.icon),url);
 assert(!/<(?:script|iframe|img)\b|\s(?:src|href)=/i.test(page.body),url);
 marks.add(page.icon);
}
assert.equal(marks.size,urls.length);
const firms=Object.values(orgs).filter(o=>o.kind!=='bank');
for(const o of firms){
 const home=resolve(g,o.domain),contact=resolve(g,o.domain+'/contact');
 assert(home.ok&&contact.ok,o.domain);
 assert.equal(home.icon,contact.icon);
 assert(home.body.includes('company-foot'));
}
const [a,b]=firms;
a.suppliers=[b.id,'missing'];
assert(resolve(g,a.domain).body.includes('data-url="'+b.domain+'"'));
const event={id:'n1',source:'dispatch',body:a.name+' is posting strong numbers and looking to hire.',minute:g.clock.min};
g.s.businessPublic.orgs[a.id]={news:[event],reviews:[]};
assert(resolve(g,a.domain).body.includes('Hiring announcement'));
event.minute-=1440;
assert(!resolve(g,a.domain).body.includes('Hiring announcement'));
const search=submit(g,'webseek.net','search',{q:'<b>test</b>'});
assert(!resolve(g,search.goto).body.includes('<b>test</b>'));
hostingStatus(g,'webseek.net').m.powered=false;
assert.equal(resolve(g,'webseek.net').title,'Service unavailable');
console.log('M28.3 verified site identities, public links and service states for '+firms.length+' businesses');
