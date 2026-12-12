import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {resolve,submit,DIR_HOST} from '../js/web.js';
import {planTopics,shopURL} from '../js/npc-planner.js';
const g=Game.newGame('quill','m33');
g.save=()=>{};
const steps='Review yesterday\nCompare prices\nMake a choice';
const publish=(topic,more={})=>submit(g,DIR_HOST,'plan-publish',{topic,steps,title:'Bluebell '+topic,price:5,...more}).receipt;
assert(g.livingCoffee().ok);
publish('save');assert(!g.s.planShop);
assert(g.livingGarage(g.garageListings()[0].id).ok);
for(const topic in planTopics)assert.match(publish(topic),/Published/);
assert.match(publish('save'),/changed/);
assert.match(publish('save',{version:1,steps:'One line'}),/three different/);
assert.match(publish('save',{version:1,price:-1}),/whole price/);
assert.match(resolve(g,'webseek.net?q=Bluebell').body,/Bluebell save/);
assert(!resolve(g,shopURL).body.includes('Compare prices'));
assert(!resolve(g,shopURL).body.includes('plan-publish'));
const fields={slug:'river-ink',theme:'press',show:'plans',title:'Riverink',intro:'Independent guides',note:'<b>Sunday hours</b>'};
const edit=(more={},action='site-publish')=>submit(g,DIR_HOST,action,{...fields,...more}).receipt;
const url=DIR_HOST+'/sites/river-ink';
assert.match(edit({slug:'../escape'}),/3–30/);
assert.match(edit(),/published/);
assert.match(edit(),/changed/);
assert.match(resolve(g,url).body,/&lt;b&gt;Sunday/);
assert.match(resolve(g,url).body,/Bluebell save/);
assert(!resolve(g,url).body.includes('Compare prices'));
assert.match(resolve(g,'webseek.net?q=Riverink').body,/sites\/river-ink/);
const s=g.s.businessSite;
assert.equal(s.visits,0);
assert.match(resolve(g,DIR_HOST+'/orgs').body,/Riverink/);
assert.match(resolve(g,DIR_HOST+'/find?q=riverink').body,/Riverink/);
assert.match(resolve(g,url).body,/Share on Statusphere/);
const social='statusphere.net';
submit(g,social,'join',{bio:'Guides'});
const post=submit(g,social,'post',{body:'Read the new guides',reference:url});
assert.match(post.goto,/post\//);
assert.match(resolve(g,post.goto).body,/Riverink/);
const pcs=Object.values(g.world.nets).filter(n=>!n.player).flatMap(net=>net.machines.filter(m=>m.role==='home').map(m=>[net,m]));

for(let day=1;day<=3&&(!s.sales||!s.socialVisits);day++){
 g.clock.min=day*1440;g.economicStep(1);g.s.econ.day=day;
 for(let t=0;t<1440;t+=15){
  g.clock.min=day*1440+t;
  for(const [net,m] of pcs){
   const snap=g.npcRoutineSnapshot(net,m,g.clock.min);
   if(snap.app==='Browser')g.npcBrowserActivity(net,m,snap,g.clock.min);
  }
 }
}
assert(s.socialVisits>0);
assert(s.visits>=s.sales&&s.sales>0);
assert(g.s.planShop.sales.some(x=>x.via===url));
assert.match(edit({version:1,show:'none',title:'Riverhouse'}),/published/);
assert(!resolve(g,url).body.includes('Bluebell'));
assert(!resolve(g,'webseek.net?q=Riverink').body.includes('sites/river-ink'));
assert.match(resolve(g,url).body,/Riverhouse/);
assert.equal(g.s.businessSite.visits,0);
assert.match(edit({version:2},'site-close'),/offline/);
assert(!resolve(g,'webseek.net?q=Riverhouse').body.includes('sites/river-ink'));
assert.match(resolve(g,url).body,/offline/);
assert.match(resolve(g,post.goto).body,/currently unavailable/);
assert.match(submit(g,social,'post',{body:'Closed',reference:url}).goto,/err=/);
assert.match(resolve(g,'webseek.net?q=Bluebell').body,/Bluebell save/);
assert.match(edit({version:3}),/published/);
const restored=new Game(JSON.parse(JSON.stringify(g.s)));
assert.match(resolve(restored,url).body,/Riverink/);
console.log('M33 business page: publication, referrals, withdrawal and save passed',s.visits,s.sales);
