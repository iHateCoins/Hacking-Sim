// Optional daily economy and public-profile probe, without opening the browser.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {DAY} from '../js/clock.js';
import {socialStep,socialProfile} from '../js/social.js';

const requested=process.argv.slice(2);
for(const seed of requested.length?requested:['pi','north','trade','quartz','m25-garage']){
 let g=Game.newGame('quill',seed);
 const authors=new Set();
 let total=0,moves=0;
 for(let day=1;day<=21;day++){
  const before=new Map(Object.keys(g.s.social.profiles).map(id=>[id,g.world.sim.people[id]?.employer]));
  g.clock.min=day*DAY;
  g.economicStep(1);
  g.s.econ.day=day;
  socialStep(g);
  const s=g.s.social;
  const posts=s.posts.filter(p=>p.minute===g.clock.min&&p.workUpdate);
  assert(posts.length<=2);
  assert.equal(new Set(posts.map(p=>p.author)).size,posts.length);
  for(const id of Object.keys(s.profiles)){
   const p=g.world.sim.people[id];
   if(!p)continue;
   const org=g.world.sim.orgs[p.employer];
   assert.equal(socialProfile(g,id).employer?.domain,org?.domain);
   if(org&&before.has(id)&&before.get(id)!==org.id)moves++;
   const history=s.profiles[id].updates||[];
   assert(history.length<=3);
   for(const entry of history)assert.deepEqual(Object.keys(entry).sort(),['minute','name','org','post']);
  }
  for(const post of posts){
   const person=g.world.sim.people[post.author];
   assert(before.has(post.author));
   assert.notEqual(before.get(post.author),person.employer);
   assert.equal(person.employer,post.orgId);
   assert.equal(s.profiles[post.author].updates[0].post,post.id);
   assert(!post.body.includes(person.email));
   authors.add(post.author);total++;
  }
  const count=s.nextId;
  socialStep(g);
  assert.equal(count,s.nextId);
  if(day===10)g=new Game(JSON.parse(JSON.stringify(g.s)));
 }
 console.log({seed,moves,announcements:total,authors:authors.size});
}
