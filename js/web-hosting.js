// Virtual hosting registry. DNS, port forwards, services and power are authoritative.
// Application records remain in their existing subsystems, not duplicate databases.
import { DAY } from './clock.js';
import { RNG, fakeHash } from './rng.js';
import { makePassword } from './sim.js';
import { baseFS, publicIP } from './netgen.js';
import { ensureNpcEnvironment } from './npc-devices.js';
import { file, put, getNode, stampTree } from './fs.js';
import { SERVICES, LIB_VERSIONS, MAIL_PROVIDERS } from './data.js';
import { COMMUNITY_HOST } from './community.js';
import { SOCIAL_HOST } from './social.js';
import { CLASSIFIED_HOST } from './classifieds.js';
import { BLOG_HOST } from './blogs.js';
import { TECH_HOST } from './technical.js';
import { CRYPTO } from './crypto.js';

const own=(o,k)=>Object.hasOwn(o,k);
const dispatch=g=>String(g.world.sim.town).toLowerCase().replace(/[^a-z0-9]+/g,'')+'.news';
function platforms(g){
 return [['greple.net','Greple','Public search index'],['greypages.net','GreyPages','Public directory'],
  [COMMUNITY_HOST,'TownSquare','Community discussions'],[SOCIAL_HOST,'Consensus','Social profiles and posts'],
  [CLASSIFIED_HOST,'LocalPost','Classified notices'],[BLOG_HOST,'OpenPages','Personal sites and journals'],
  [TECH_HOST,'Stackline','Technical questions and reference'],[dispatch(g),'The Dispatch','Retained newspaper editions'],
  ['rebyte.market','ReByte','Used hardware listings'],['circuitdirect.shop','CircuitDirect','Hardware catalogue'],
  [CRYPTO.exHost,'NullX','Exchange application'],...MAIL_PROVIDERS.map(h=>[h,h,'Authenticated webmail application'])];
}
function root(g,r){
 const p=makePassword(r,8);g.world.sim.pw[fakeHash(p.pw)]={pw:p.pw,s:p.s};return p.pw;
}
function machine(g,net,lan,router){
 const r=new RNG('web-host:'+g.s.seed+':'+net.ip+':'+lan);
 const ver=LIB_VERSIONS.at(-1);
 const m={lan,host:net.slug+(router?'-gw':'-web'),isRouter:router,users:['root'],pw:{root:root(g,r)},
  services:router?[]:[{name:'http',...SERVICES.http,ver}],routerVer:router?ver:null,kernelVer:router?null:ver,
  active:true,powered:true,personId:null,orgId:net.orgId||null,role:router?'router':'server',webDedicated:!router};
 m.fs=baseFS(m);stampTree(m.fs,g.clock.min);ensureNpcEnvironment(g.s.seed,net,m,null);return m;
}
function installManifest(g,m,host,label,description){
 const path='/srv/www/site.txt';
 // Never overwrite an existing file or a changed parent. Presence is part of deployment.
 if(!getNode(m.fs,path)&&!m.webManifest){
  const parent=getNode(m.fs,'/srv/www'),srv=getNode(m.fs,'/srv');
  if((parent&&parent.t!=='d')||(srv&&srv.t!=='d'))return null;
  put(m.fs,path,file(label+'\nDomain: '+host+'\nApplication: '+description+'\nRuntime: GreyOS HTTP\n','root',true),g.clock.min);
 }
 m.webManifest=true;return path;
}
export function initWebHosting(g){
 if(!g.s.webHosting)g.s.webHosting={day:-1,sites:{}};
}
export function hostingStep(g){
 initWebHosting(g);const s=g.s.webHosting,world=g.world,day=Math.floor(g.clock.min/DAY);
 if(s.day===day)return;s.day=day;
 const used=new Set([...(world.used||[]),...Object.keys(world.nets)]);
 for(const [host,label,description] of platforms(g)){
  if(own(s.sites,host))continue;
  // Never replace an existing world DNS record.
  if(own(world.domains,host))continue;
  const ip=publicIP(new RNG('platform:'+g.s.seed+':'+host),used);
  const net={ip,type:'hosting',name:label,domain:host,sec:4,slug:host.split('.')[0].slice(0,12),lanBase:'10.0.0',admin:{name:label+' Operations',email:'support@'+host},label:'Internet hosting',machines:[],fwd:{},player:false};
  const router=machine(g,net,'10.0.0.1',true),server=machine(g,net,'10.0.0.2',false);
  net.machines.push(router,server);net.fwd[80]=server.lan;
  world.nets[ip]=net;world.domains[host]=ip;
  const path=installManifest(g,server,host,label,description);
  s.sites[host]={ip,lan:server.lan,path,kind:'platform'};
 }
 for(const org of Object.values(world.sim.orgs)){
  const host=org.domain,net=world.nets[world.domains[host]];
  if(!net||net.orgId!==org.id||own(s.sites,host))continue;
  // Preserve existing forwards and their contract-dependent targets.
  let m=net.machines.find(m=>m.lan===net.fwd[80]&&m.services.some(x=>x.port===80));
  if(!m){
   let n=2;while(net.machines.some(x=>x.lan===net.lanBase+'.'+n))n++;
   m=machine(g,net,net.lanBase+'.'+n,false);net.machines.push(m);net.fwd[80]=m.lan;
  }
  const path=installManifest(g,m,host,org.name,'Organization website');
  s.sites[host]={ip:net.ip,lan:m.lan,path,kind:'organization',orgId:org.id};
 }
 for(const [host,spec] of Object.entries(s.sites)){
  if(spec.kind==='organization'&&(!world.sim.orgs[spec.orgId]||!world.nets[spec.ip]))delete s.sites[host];
 }
 world.used=[...used];
}
export function hostingStatus(g,host){
 const sites=g.s.webHosting?.sites;
 if(!sites)return {managed:false,ok:true}; // lightweight fixtures, not live saves
 const world=g.world;
 const canonical=own(sites,host)?host:world.nets[host]?.domain;
 if(!canonical||!own(sites,canonical))return {managed:false,ok:true};
 const spec=sites[canonical],net=world.nets[spec.ip],m=net?.machines.find(x=>x.lan===spec.lan);
 const router=net?.machines.find(x=>x.isRouter);
 const ok=!!(net&&m&&router&&world.domains[canonical]===spec.ip&&router.powered!==false&&m.powered!==false&&net.fwd[80]===m.lan&&m.services.some(x=>x.port===80&&x.name==='http')&&spec.path&&getNode(m.fs,spec.path)?.t==='f');
 return {managed:true,ok,host:canonical,net,m};
}
export function recordWebVisit(g,status){
 // Do not put URL queries, form values, passwords or session contents into logs.
 if(status.managed&&status.ok&&g.log)g.log(status.m,'HTTP page served · '+status.host);
}
