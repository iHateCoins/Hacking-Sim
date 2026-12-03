import assert from 'node:assert/strict';
import {communityStep, communityPost} from '../js/community.js';
import {resolve} from '../js/web.js';
const make=()=>({s:{seed:'m19-test',events:[{pub:true,m:1,kind:'business',text:'Public opening'},{pub:false,m:2,kind:'business',text:'PRIVATE SECRET'}]},clock:{min:1440},world:{domains:{},nets:{},sim:{order:['p1','p2'],people:{p1:{id:'p1',full:'Ada <A>',employer:'o1'},p2:{id:'p2',full:'Ben'}},orgs:{o1:{id:'o1',name:'Tech Shop',domain:'tech.shop',kind:'tech'}},town:'Town'}},p:{user:'Player'},livingOnline:()=>true});
const a=make(),b=make();communityStep(a);communityStep(b);
assert.deepEqual(a.s.community,b.s.community);
assert.equal(a.s.community.threads.length,3);
assert(!JSON.stringify(a.s.community).includes('PRIVATE SECRET'));
const before=JSON.stringify(a.s.community);communityStep(a);assert.equal(JSON.stringify(a.s.community),before);
assert.equal(communityPost(a,{board:'constructor',title:'x',body:'x'}).ok,undefined);
const result=communityPost(a,{board:'tech',title:'<script>',body:'<img src=x>'});assert(result.ok);
const html=resolve(a,'townsquare.net/thread/'+result.id).body;
assert(html.includes('&lt;script&gt;'));assert(!html.includes('<img src=x>'));
assert(communityPost(a,{thread:result.id,body:'Reply'}).ok);
assert(!communityPost(a,{thread:999,body:'Reply'}).ok);
a.clock.min+=1440;communityStep(a);
assert(a.s.community.threads.some(t=>t.replies.some(r=>!r.author.player)));
for(let i=0;i<100;i++){a.clock.min+=1440;communityStep(a);}
assert(a.s.community.threads.length<=80);assert(a.s.community.threads.every(t=>t.replies.length<=20));
assert(resolve(a,'townsquare.net').ok);
console.log('M19 community tests passed');

import {blogStep,blogAction,blogSites} from '../js/blogs.js';
import {socialStep,socialAction} from '../js/social.js';
import {classifiedStep,classifiedAction,classifiedListings} from '../js/classifieds.js';
const fixture=()=>{
  const g=make(),sim=g.world.sim;
  sim.people={};sim.order=[];g.world.domains={};g.world.nets={};
  g.p.email='player@mailbox.net';
  for(let i=0;i<80;i++){const id='p'+i;sim.order.push(id);sim.people[id]={id,full:'Resident '+i,email:id+'@mailbox.net',employer:'o1',persona:{sociability:.8,frugality:.7},contacts:[],mail:[{body:'PRIVATE MAIL'}]};}
  g.rigListings=()=>[{id:'used1-0',model:'board0',seller:'p0',price:50,condition:7000}];
  g.rigBuy=(used,id)=>{assert(used);assert.equal(id,'used1-0');return {ok:true};};
  g.save=()=>Promise.resolve(true);
  return g;
};
const c=fixture(),d=fixture();
for(const g of [c,d]){communityStep(g);socialStep(g);classifiedStep(g);blogStep(g);}
assert.deepEqual(c.s.social,d.s.social);
assert.deepEqual(c.s.classifieds,d.s.classifieds);
assert.deepEqual(c.s.blogs,d.s.blogs);
assert(blogSites(c).length>0);
assert(!JSON.stringify([c.s.social,c.s.classifieds,c.s.blogs]).includes('PRIVATE MAIL'));
assert(!JSON.stringify([c.s.social,c.s.classifieds,c.s.blogs]).includes('PRIVATE SECRET'));
assert.equal(socialAction(c,'post',{body:'not joined'}).ok,undefined);
assert(socialAction(c,'join',{bio:'Public profile'}).ok);
assert(socialAction(c,'post',{body:'Public update'}).ok);
assert(classifiedAction(c,'post',{category:'wanted',title:'Wanted',body:'Advice'}).ok);
assert(classifiedListings(c).some(n=>n.hardware));
assert(classifiedAction(c,'buy',{id:'used1-0'}).ok);
assert(blogAction(c,'create',{title:'My <site>',about:'Public notes'}).ok);
const pub=blogAction(c,'publish',{title:'<script>',body:'<img src=x>'});
assert(pub.ok);
const rendered=resolve(c,'openpages.net'+pub.path).body;
assert(rendered.includes('&lt;script&gt;')&&!rendered.includes('<img src=x>'));
assert(!blogAction(c,'edit',{id:'999999',title:'x',body:'y'}).ok);
const pid=c.s.blogs.sites.self.entries[0].id;
assert(blogAction(c,'edit',{id:pid,title:'Updated article',body:'Updated content'}).ok);
assert(resolve(c,'openpages.net'+pub.path).body.includes('Updated article'));
assert(blogAction(c,'delete',{id:pid}).ok);
assert(!resolve(c,'openpages.net'+pub.path).ok);
const same=JSON.stringify(c.s.blogs);blogStep(c);assert.equal(JSON.stringify(c.s.blogs),same);
for(let i=0;i<60;i++){c.clock.min+=1440;socialStep(c);classifiedStep(c);blogStep(c);}
assert(c.s.social.posts.length<=180);
assert(c.s.classifieds.notices.every(n=>n.expires>Math.floor(c.clock.min/1440)));
assert(blogSites(c).filter(s=>s.id!=='self').every(s=>s.entries.length<=12));
assert(blogSites(c).length<=121);
console.log('M19 social, classified and blog tests passed');
