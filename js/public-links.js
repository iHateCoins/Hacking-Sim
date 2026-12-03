// Public cross-platform references. Resolve individual records without rebuilding the catalogue.
import { BLOG_HOST } from './blogs.js';
import { TECH_HOST } from './technical.js';
import { COMMUNITY_HOST } from './community.js';
import { hostingStatus } from './hosting-status.js';
const blogRef=(id,e)=>({url:BLOG_HOST+'/site/'+id+'/entry/'+e.id,title:e.title,kind:'article',minute:e.updated??e.minute,author:id});
const techRef=q=>({url:TECH_HOST+'/question/'+q.id,title:q.title,kind:'question',minute:q.minute,author:q.author});
const threadRef=t=>({url:COMMUNITY_HOST+'/thread/'+t.id,title:t.title,kind:'discussion',minute:t.minute,author:t.author.player?'self':t.author.personId});
const newsRef=(o,n)=>({url:o.domain+'/news?id='+n.id,title:n.title+' — '+o.name,kind:'business news',minute:n.minute});
export function publicReferences(g){
 const out=[],available=new Map();
 const online=host=>{if(!available.has(host))available.set(host,hostingStatus(g,host).ok);return available.get(host);};
 if(online(BLOG_HOST))for(const [id,s] of Object.entries(g.s.blogs?.sites||{})){
  if(id!=='self'&&!g.world.sim.people[id])continue;
  for(const e of s.entries)out.push(blogRef(id,e));
 }
 if(online(TECH_HOST))for(const q of g.s.technical?.questions||[])out.push(techRef(q));
 if(online(COMMUNITY_HOST))for(const t of g.s.community?.threads||[])out.push(threadRef(t));
 for(const o of Object.values(g.world.sim.orgs)){
  if(o.kind==='bank'||!online(o.domain))continue;
  for(const n of g.s.businessPublic?.orgs?.[o.id]?.news||[])out.push(newsRef(o,n));
 }
 return out;
}
export function publicReference(g,url){
 if(typeof url!=='string'||url.length>250)return null;
 const slash=url.indexOf('/');if(slash<0)return null;
 const host=url.slice(0,slash),path=url.slice(slash);
 if(!hostingStatus(g,host).ok)return null;
 if(host===BLOG_HOST){
  const m=path.match(/^\/site\/([\w-]+)\/entry\/(\d+)$/);
  if(!m||(m[1]!=='self'&&!Object.hasOwn(g.world.sim.people,m[1])))return null;
  const s=g.s.blogs?.sites;if(!s||!Object.hasOwn(s,m[1]))return null;
  const e=s[m[1]].entries.find(e=>String(e.id)===m[2]);return e?blogRef(m[1],e):null;
 }
 const q=path.match(/^\/question\/(\d+)$/);
 if(host===TECH_HOST&&q){const x=g.s.technical?.questions.find(x=>String(x.id)===q[1]);return x?techRef(x):null;}
 const t=path.match(/^\/thread\/(\d+)$/);
 if(host===COMMUNITY_HOST&&t){const x=g.s.community?.threads.find(x=>String(x.id)===t[1]);return x?threadRef(x):null;}
 const n=path.match(/^\/news\?id=(\d+)$/);
 if(!n)return null;
 const net=g.world.nets[g.world.domains[host]];
 const o=(net&&g.world.sim.orgs[net.orgId])||(!g.s.webHosting?Object.values(g.world.sim.orgs).find(x=>x.domain===host):null);
 if(!o||o.kind==='bank'||o.domain!==host)return null;
 const e=g.s.businessPublic?.orgs?.[o.id]?.news.find(e=>String(e.id)===n[1]);return e?newsRef(o,e):null;
}
