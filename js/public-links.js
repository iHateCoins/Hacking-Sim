// Public cross-platform citations; accept only live, enumerated public records.
import { BLOG_HOST } from './blogs.js';
import { TECH_HOST } from './technical.js';
import { COMMUNITY_HOST } from './community.js';
export function publicReferences(g){
 const out=[];
 for(const [id,s] of Object.entries(g.s.blogs?.sites||{})){
  if(id!=='self'&&!g.world.sim.people[id])continue;
  for(const e of s.entries)out.push({url:BLOG_HOST+'/site/'+id+'/entry/'+e.id,title:e.title,kind:'article',minute:e.updated??e.minute,author:id});
 }
 for(const q of g.s.technical?.questions||[])out.push({url:TECH_HOST+'/question/'+q.id,title:q.title,kind:'question',minute:q.minute,author:q.author});
 for(const t of g.s.community?.threads||[])out.push({url:COMMUNITY_HOST+'/thread/'+t.id,title:t.title,kind:'discussion',minute:t.minute,author:t.author.player?'self':t.author.personId});
 for(const o of Object.values(g.world.sim.orgs)){
  for(const n of g.s.businessPublic?.orgs?.[o.id]?.news||[])out.push({url:o.domain+'/news?id='+n.id,title:n.title+' — '+o.name,kind:'business news',minute:n.minute});
 }
 return out;
}
export function publicReference(g,url){
 if(typeof url!=='string'||url.length>250)return null;
 return publicReferences(g).find(x=>x.url===url)||null;
}
