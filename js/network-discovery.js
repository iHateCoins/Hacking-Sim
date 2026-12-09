// Player-observed fictional topology. Sessions and explicit virtual LAN
// scans supply observations; no hidden credentials or global discovery.
import {isLan} from './world.js';
import {sessionLive} from './file-access.js';
import {serviceOperational} from './software-state.js';
import {recordObservation} from './program-observations.js';
export const deviceKey=(g,net,m)=>net===g.homeNet&&m===g.homeNet.machines[1]?'home':JSON.stringify([net.ip,m.lan]);
const state=g=>g.s.discoveredNetwork??={revision:0,nodes:{},links:{}};
const own=(o,k)=>Object.hasOwn(o,k);
const homeNode=g=>({id:'home',host:g.homeNet.machines[1].host,router:false,type:'Workstation',local:true});
const deviceType=m=>m.isRouter?'Router':m.role==='server'?'Server':'Workstation';
const MAX_NODES=2000,MAX_LINKS=6000;
function observe(g,net,m,connected=false,user=null){
 const s=state(g),id=deviceKey(g,net,m);if(id==='home')return id;
 if(!own(s.nodes,id)&&Object.keys(s.nodes).length>=MAX_NODES)return null;
 const n=s.nodes[id]??={id,ip:net.ip,lan:m.lan,host:m.host,router:!!m.isRouter,users:[],firstSeen:g.clock.min};
 // Hostnames and service information are snapshots, not live lookups.
 n.host=m.host;n.router=!!m.isRouter;n.type=deviceType(m);n.lastSeen=g.clock.min;
 if(connected){n.connectedAt=g.clock.min;if(user&&!n.users.includes(user))n.users.push(user);}
 s.revision++;return id;
}
function link(g,a,b,kind){
 if(!a||!b||a===b)return;
 const s=state(g),key=JSON.stringify([a,b,kind]);
 if(!own(s.links,key)&&Object.keys(s.links).length<MAX_LINKS){s.links[key]={a,b,kind};s.revision++;}
}
export function recordConnection(g,source,dest,view=null){
 if(!g?.s||!dest?.net||!dest?.m||g.s.busted)return;
 const a=source?.local?'home':source?deviceKey(g,source.net,source.m):'home';
 const b=observe(g,dest.net,dest.m,true,dest.user);link(g,a,b,'connection');
 if(dest.m.isRouter&&b&&view?.net===dest.net)recordLanView(g,view,false);
}
function recordLanView(g,view,services){
 const ids=[],gateway=view.rows.find(x=>x.isRouter&&x.lan===view.gateway);
 const gatewayId=gateway?observe(g,gateway.net,gateway.m):null;
 for(const row of view.rows){
  const id=observe(g,row.net,row.m);
  if(!id)continue;
  ids.push(id);
  if(id!=='home'&&row.segment)state(g).nodes[id].segment=row.segment;
  if(gatewayId&&id!==gatewayId)link(g,gatewayId,id,row.routed?'route':'lan');
  if(services&&id!=='home'){
   const n=state(g).nodes[id];
   n.services=(row.m.services||[]).filter(s=>serviceOperational(row.m,s)).map(s=>({port:s.port,name:s.name,version:s.ver}));
   n.servicesSeen=g.clock.min;
  }
 }
 return ids;
}
// ScanLAN takes its scope from the same live virtual interface as terminal
// address resolution. The journal is also available to player programs.
export function scanCurrentLan(g,sh){
 if(!g.hasItem('scanlan'))return {err:'Purchase ScanLAN through Accomplice.'};
 if(!sh?.sess||sh.sess.kind!=='shell'||!sessionLive(g,sh.sess)||g.s.busted)return {err:'A live virtual shell is required.'};
 const view=sh.networkView();if(!view)return {err:'No connected LAN.'};
 const ids=recordLanView(g,view,true);
 recordObservation(g,'lan',view.publicIp,view.rows.map(row=>({address:row.lan,host:row.host,router:row.isRouter,self:row.self})));
 return {ok:true,count:ids.length,network:view.publicIp,ids};
}
// Nmap updates service observations on already-known devices only; a public
// port result does not reveal the rest of a hidden network or a new hostname.
export function recordKnownServices(g,loc,rows){
 const s=state(g),groups=new Map();
 for(const [port,name,version,lan] of rows){
  const id=JSON.stringify([loc.net.ip,lan]);if(!own(s.nodes,id))continue;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push({port:Number(port),name,version});
 }
 if(loc.m){const id=deviceKey(g,loc.net,loc.m);if(own(s.nodes,id)&&!groups.has(id))groups.set(id,[]);}
 for(const [id,services] of groups){s.nodes[id].services=services;s.nodes[id].servicesSeen=g.clock.min;s.revision++;}
}
function reachableIds(g,sh){
 const view=sh?.networkView?.();if(!view)return [];
 const known=g.s.discoveredNetwork?.nodes||{};
 return view.rows.map(r=>deviceKey(g,r.net,r.m)).filter(id=>id==='home'||own(known,id)).sort();
}
export function recordUser(g,s){
 if(!s?.local)observe(g,s.net,s.m,true,s.user);
}
export function saveLogin(g,id,credentials){
 const s=state(g),n=s.nodes[id];if(!n||n.router)return {err:'Choose a discovered computer with SSH access.'};
 const user=String(credentials?.user||'').trim(),password=String(credentials?.password||''),address=String(credentials?.address||'').trim(),port=Number(credentials?.port||22);
 if(!user||!password||!address||user.length>64||password.length>128||address.length>128||/[\r\n@\s]/.test(user)||/[\r\n\s]/.test(address)||/[\r\n]/.test(password)||!Number.isInteger(port)||port<1||port>65535)return {err:'Enter a valid virtual username, password, address and port.'};
 if(isLan(address)&&address!==n.lan)return {err:'LAN address must match the discovered computer.'};
 n.login={user,password,address,port};s.revision++;return {ok:true};
}
export function rememberLogin(g,session,user,password,address,port){
 const id=deviceKey(g,session.net,session.m);
 const prior=g.s.discoveredNetwork?.nodes?.[id]?.login;
 if(prior&&!isLan(prior.address)&&isLan(address)&&prior.port===port)address=prior.address;
 return saveLogin(g,id,{user,password,address,port});
}
export function forgetLogin(g,id){
 const s=state(g),n=s.nodes[id];if(n?.login){delete n.login;s.revision++;}return {ok:true};
}
export function mapLogin(g,sh,id){
 const n=g.s.discoveredNetwork?.nodes?.[id];
 if(!n||n.router||!n.login)return {err:'No saved login for this discovered computer.'};
 if(!sh||sh.sess.kind!=='shell')return {err:'A shell session is required.'};
 if(deviceKey(g,sh.sess.net,sh.sess.m)===id)return {err:'Already connected to this computer.'};
 const view=sh.networkView();
 const reachable=view?.rows?.some(row=>deviceKey(g,row.net,row.m)===id);
 const address=reachable?n.lan:n.login.address;
 if(!reachable&&isLan(address))return {err:'This LAN address is not reachable from the current network. Connect to its router or enter a known public route.'};
 return {ok:true,id,user:n.login.user,password:n.login.password,address,port:n.login.port};
}
export function discoveryRevision(g,sh){
 return (g.s.discoveredNetwork?.revision||0)+'|'+(sh?.sessions||[]).map(s=>s.local?'home':deviceKey(g,s.net,s.m)).join('>')+'|'+reachableIds(g,sh).join('>');
}
export function buildDiscoveredGraph(g,sh){
 const state=g.s.discoveredNetwork||{nodes:{},links:{}};
 const active=(sh?.sessions||[]).map(s=>s.local?'home':deviceKey(g,s.net,s.m));
 const reachable=new Set(reachableIds(g,sh));
 const nodes=[homeNode(g),...Object.values(state.nodes)].map(n=>({id:n.id,host:n.host,label:n.host,ip:n.ip,lan:n.lan,router:n.router,type:n.type||(n.router?'Router':'Computer'),segment:n.segment||null,local:!!n.local,lastSeen:n.lastSeen,connectedAt:n.connectedAt,services:(n.services||[]).map(s=>({...s})),servicesSeen:n.servicesSeen,users:(n.users||[]).slice(),login:n.login?{...n.login}:null,active:active.includes(n.id),current:active.at(-1)===n.id,reachable:reachable.has(n.id),size:n.router?15:12,x:0,y:0}));
 const index=new Map(nodes.map((n,i)=>[n.id,i])),edges=[],adj=nodes.map(()=>[]),seen=new Set();
 const add=(a,b,kind,live=false)=>{
  const s=index.get(a),t=index.get(b);if(s==null||t==null||s===t)return;
  const k=[Math.min(s,t),Math.max(s,t)].join(':');
  if(seen.has(k)){if(live){const old=edges.find(e=>e.key===k);old.live=true;}return;}
  seen.add(k);edges.push({s,t,kind,live,key:k});adj[s].push({n:t,kind});adj[t].push({n:s,kind});
 };
 for(const e of Object.values(state.links))add(e.a,e.b,e.kind);
 for(let i=1;i<active.length;i++)add(active[i-1],active[i],'connection',true);
 // Deterministic radial graph: original node-link visual style without the
 // old all-pairs force-layout cost or any hidden city data.
 const levels=[[0]],visited=new Set([0]);
 for(let d=0;d<levels.length;d++){
  const next=[];for(const i of levels[d])for(const e of adj[i])if(!visited.has(e.n)){visited.add(e.n);next.push(e.n);}
  if(next.length)levels.push(next);
 }
 const isolated=nodes.map((_,i)=>i).filter(i=>!visited.has(i));if(isolated.length)levels.push(isolated);
 let radius=0;
 for(let d=1;d<levels.length;d++){const ring=levels[d];radius=Math.max(radius+125,ring.length*28/(2*Math.PI));ring.forEach((i,k)=>{const a=-Math.PI/2+2*Math.PI*k/ring.length;nodes[i].x=Math.cos(a)*radius;nodes[i].y=Math.sin(a)*radius;});}
 const extent=Math.max(120,radius+55);for(const n of nodes){n.x+=extent;n.y+=extent;}
 return {nodes,edges,adj,w:extent*2,h:extent*2};
}


// Only observations from this explicit scan, never the whole historical map.
export function buildCurrentLanGraph(g,sh,ids=[]){
 const full=buildDiscoveredGraph(g,sh),wanted=new Set(ids),nodes=[],index=new Map();
 for(const [i,n] of full.nodes.entries())if(wanted.has(n.id)&&n.reachable){index.set(i,nodes.length);nodes.push({...n});}
 const edges=[],adj=nodes.map(()=>[]);
 for(const e of full.edges){const s=index.get(e.s),t=index.get(e.t);if(s==null||t==null)continue;edges.push({...e,s,t});adj[s].push({n:t,kind:e.kind});adj[t].push({n:s,kind:e.kind});}
 const center=nodes.findIndex(n=>n.current),radius=Math.max(115,nodes.length*25/(2*Math.PI)),extent=radius+70;
 let k=0;for(const [i,n] of nodes.entries()){const a=-Math.PI/2+2*Math.PI*k/Math.max(1,nodes.length-(center>=0?1:0));n.x=extent+(i===center?0:Math.cos(a)*radius);n.y=extent+(i===center?0:Math.sin(a)*radius);if(i!==center)k++;}
 return {nodes,edges,adj,w:extent*2,h:extent*2};
}
