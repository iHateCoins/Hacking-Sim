// Player-observed fictional topology. All observations come from successful
// sessions, never from public searches, hidden credentials or global scans.
import {isLan} from './world.js';
export const deviceKey=(g,net,m)=>net===g.homeNet&&m===g.homeNet.machines[1]?'home':JSON.stringify([net.ip,m.lan]);
const state=g=>g.s.discoveredNetwork??={revision:0,nodes:{},links:{}};
const own=(o,k)=>Object.hasOwn(o,k);
const homeNode=g=>({id:'home',host:g.homeNet.machines[1].host,router:false,local:true});
const MAX_NODES=2000;
function observe(g,net,m,connected=false,user=null){
 const s=state(g),id=deviceKey(g,net,m);if(id==='home')return id;
 if(!own(s.nodes,id)&&Object.keys(s.nodes).length>=MAX_NODES)return null;
 const n=s.nodes[id]??={id,ip:net.ip,lan:m.lan,host:m.host,router:!!m.isRouter,users:[],firstSeen:g.clock.min};
 // Hostnames and service information are snapshots, not live lookups.
 n.host=m.host;n.router=!!m.isRouter;n.lastSeen=g.clock.min;
 if(connected){n.connectedAt=g.clock.min;if(user&&!n.users.includes(user))n.users.push(user);}
 s.revision++;return id;
}
function link(g,a,b,kind){
 if(!a||!b||a===b)return;
 const s=state(g),key=JSON.stringify([a,b,kind]);
 if(!own(s.links,key)){s.links[key]={a,b,kind};s.revision++;}
}
export function recordConnection(g,source,dest){
 if(!g?.s||!dest?.net||!dest?.m||g.s.busted)return;
 const a=source?.local?'home':source?deviceKey(g,source.net,source.m):'home';
 const b=observe(g,dest.net,dest.m,true,dest.user);link(g,a,b,'connection');
 if(dest.m.isRouter&&b){
  for(const m of dest.net.machines){
   if(m===dest.m)continue;
   const id=observe(g,dest.net,m);link(g,b,id,'lan');
  }
 }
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
 const same=sh.networkView()?.publicIp===n.ip;
 const address=same?n.lan:n.login.address;
 if(!same&&isLan(address))return {err:'This LAN address is not reachable from the current network. Connect to its router or enter a known public route.'};
 return {ok:true,id,user:n.login.user,password:n.login.password,address,port:n.login.port};
}
export function discoveryRevision(g,sh){
 return (g.s.discoveredNetwork?.revision||0)+'|'+(sh?.sessions||[]).map(s=>s.local?'home':deviceKey(g,s.net,s.m)).join('>');
}
export function buildDiscoveredGraph(g,sh){
 const state=g.s.discoveredNetwork||{nodes:{},links:{}};
 const active=(sh?.sessions||[]).map(s=>s.local?'home':deviceKey(g,s.net,s.m));
 const nodes=[homeNode(g),...Object.values(state.nodes)].map(n=>({id:n.id,host:n.host,label:n.host,ip:n.ip,lan:n.lan,router:n.router,local:!!n.local,lastSeen:n.lastSeen,connectedAt:n.connectedAt,users:(n.users||[]).slice(),login:n.login?{...n.login}:null,active:active.includes(n.id),current:active.at(-1)===n.id,size:n.router?15:12,x:0,y:0}));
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
