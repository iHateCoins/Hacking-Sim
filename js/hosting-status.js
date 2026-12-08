// Read-only hosting resolution, independent of application modules.
import { getNode } from './fs.js';
import { serviceOperational } from './software-state.js';
export function hostingStatus(g,host){
 const sites=g.s.webHosting?.sites;
 if(!sites)return {managed:false,ok:true}; // isolated application fixtures
 if(host==='rentals.prestige'||host==='accomplice.hidden'||host==='198.51.100.73')return {managed:false,ok:true};
 const world=g.world;
 const canonical=Object.hasOwn(sites,host)?host:world.nets[host]?.domain;
 if(!canonical||!Object.hasOwn(sites,canonical))return {managed:false,ok:false};
 const spec=sites[canonical],net=world.nets[spec.ip],m=net?.machines.find(x=>x.lan===spec.lan);
 const router=net?.machines.find(x=>x.isRouter);
 const orgLive=spec.kind!=='organization'||(world.sim.orgs[spec.orgId]?.domain===canonical&&net?.orgId===spec.orgId);
 const ok=!!(orgLive&&net&&m&&router&&world.domains[canonical]===spec.ip&&router.powered!==false&&m.powered!==false&&net.fwd[80]===m.lan&&m.services.some(x=>x.port===80&&x.name==='http'&&serviceOperational(m,x))&&spec.path&&m.fs&&getNode(m.fs,spec.path)?.t==='f');
 return {managed:true,ok,host:canonical,net,m};
}
