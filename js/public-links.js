// Public cross-platform references. Resolve individual records without rebuilding the catalogue.
import { hostingStatus } from './hosting-status.js';
const STATUS_HOST='statusphere.net';
const statusRef=(g,p)=>{const person=g.world.sim.people[p.author];return person&&g.s.social?.profiles?.[p.author]&&!p.reference?{url:STATUS_HOST+'/post/'+p.id,title:person.full+' — Statusphere post',kind:'status post',minute:p.minute,author:p.author}:null;};
const newsRef=(o,n)=>({url:o.domain+'/news?id='+n.id,title:n.title+' — '+o.name,kind:'business news',minute:n.minute});
export function publicReferences(g){
 const out=[],available=new Map();
 const online=host=>{if(!available.has(host))available.set(host,hostingStatus(g,host).ok);return available.get(host);};
 for(const o of Object.values(g.world.sim.orgs)){
  if(o.kind==='bank'||!online(o.domain))continue;
  for(const n of g.s.businessPublic?.orgs?.[o.id]?.news||[])out.push(newsRef(o,n));
 }
 if(online(STATUS_HOST))for(const p of g.s.social?.posts||[]){const ref=statusRef(g,p);if(ref)out.push(ref);}
 return out;
}
export function publicReference(g,url){
 if(typeof url!=='string'||url.length>250)return null;
 const slash=url.indexOf('/');if(slash<0)return null;
 const host=url.slice(0,slash),path=url.slice(slash);
 if(!hostingStatus(g,host).ok)return null;
 const site=g.s.businessSite;
 if(site?.live&&url==='citydirectory.net/sites/'+site.slug)
  return {url,title:site.title,kind:'business page',minute:site.posted};
 if(host===STATUS_HOST){const match=path.match(/^\/post\/(\d+)$/);const p=match&&g.s.social?.posts?.find(p=>String(p.id)===match[1]);return p?statusRef(g,p):null;}
 const n=path.match(/^\/news\?id=(\d+)$/);
 if(!n)return null;
 const net=g.world.nets[g.world.domains[host]];
 const o=(net&&g.world.sim.orgs[net.orgId])||(!g.s.webHosting?Object.values(g.world.sim.orgs).find(x=>x.domain===host):null);
 if(!o||o.kind==='bank'||o.domain!==host)return null;
 const e=g.s.businessPublic?.orgs?.[o.id]?.news.find(e=>String(e.id)===n[1]);return e?newsRef(o,e):null;
}
