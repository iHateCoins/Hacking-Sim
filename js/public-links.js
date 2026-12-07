// Public cross-platform references. Resolve individual records without rebuilding the catalogue.
import { hostingStatus } from './hosting-status.js';
const newsRef=(o,n)=>({url:o.domain+'/news?id='+n.id,title:n.title+' — '+o.name,kind:'business news',minute:n.minute});
export function publicReferences(g){
 const out=[],available=new Map();
 const online=host=>{if(!available.has(host))available.set(host,hostingStatus(g,host).ok);return available.get(host);};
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
 const n=path.match(/^\/news\?id=(\d+)$/);
 if(!n)return null;
 const net=g.world.nets[g.world.domains[host]];
 const o=(net&&g.world.sim.orgs[net.orgId])||(!g.s.webHosting?Object.values(g.world.sim.orgs).find(x=>x.domain===host):null);
 if(!o||o.kind==='bank'||o.domain!==host)return null;
 const e=g.s.businessPublic?.orgs?.[o.id]?.news.find(e=>String(e.id)===n[1]);return e?newsRef(o,e):null;
}
