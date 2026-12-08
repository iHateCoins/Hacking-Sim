// Game-only credentials. Never use a real password. Fake hashes deliberately
// match the existing fictional NPC authentication model.
import {RNG,fakeHash} from './rng.js';
import {getNode,updateContent} from './fs.js';
export const validGamePassword=p=>typeof p==='string'&&p.length>=4&&p.length<=48&&!/[\s\x00-\x1f\x7f]/.test(p);
export function passwordStrength(p){
 if(typeof p!=='string'||p.length<6||/^(toor|password|123456|qwerty|admin|letmein)$/i.test(p))return 0;
 return Math.min(8,Math.max(1,Math.floor(p.length/3)+Number(/[0-9]/.test(p))+Number(/[A-Z]/.test(p))+Number(/[^a-z0-9]/i.test(p))));
}
export function registerDeviceCredentials(g,m){
 for(const user of m.users){const pw=m.pw[user];if(typeof pw==='string')g.world.sim.pw[fakeHash(pw)]={pw,s:passwordStrength(pw)};}
 const n=getNode(m.fs,'/etc/passwd');if(n?.t==='f')updateContent(n,m.users.map(u=>u+':'+fakeHash(m.pw[u])).join('\n'),g.clock.min);
 const d=g.s.defense?.devices?.[m.lan];if(d&&g.homeNet.machines.includes(m))d.weak=m.users.some(u=>passwordStrength(m.pw[u])<3);
}
export function deviceCredentials(g,tag,rootPassword=null){
 const r=new RNG('owned-credential:'+g.s.seed+':'+tag+':'+(g.s.rig?.revision||0)+':'+g.clock.min);
 return {root:rootPassword??'pc-'+r.hex(12),[g.p.user]:'user-'+r.hex(12)};
}

// The fictional device account table is authoritative. No host authentication.
export function authenticateVirtualAccount(m,user,password){
 return !!m&&typeof user==='string'&&typeof password==='string'&&m.users.includes(user)&&Object.hasOwn(m.pw,user)&&m.pw[user]===password;
}
export function cypherVirtualPassword(g,password){
 if(!validGamePassword(password))return null;
 const hash=fakeHash(password);
 const registry=g.world.sim.pw;
 if(Object.hasOwn(registry,hash)&&registry[hash].pw!==password)return null;
 registry[hash]??={pw:password,s:passwordStrength(password)};
 return hash;
}
function commitVirtualCredentials(g,m,next){
 const n=getNode(m.fs,'/etc/passwd');
 if(n?.t!=='f'||n.x||Object.keys(next).length!==m.users.length||m.users.some(u=>!Object.hasOwn(next,u)||typeof next[u]!=='string'))return false;
 const registry=g.world.sim.pw,rows=m.users.map(u=>[u,next[u],fakeHash(next[u])]),seen=new Map();
 for(const [,pw,hash] of rows){
  if(Object.hasOwn(registry,hash)&&registry[hash].pw!==pw||seen.has(hash)&&seen.get(hash)!==pw)return false;
  seen.set(hash,pw);
 }
 // No state changes until the entire replacement has been validated.
 for(const [,pw,hash] of rows)registry[hash]??={pw,s:passwordStrength(pw)};
 m.pw=Object.fromEntries(rows.map(([u,pw])=>[u,pw]));
 updateContent(n,rows.map(([u,,hash])=>u+':'+hash).join('\n'),g.clock.min);
 const d=g.s.defense?.devices?.[m.lan];
 if(d&&g.homeNet.machines.includes(m))d.weak=m.users.some(u=>passwordStrength(m.pw[u])<3);
 return true;
}
export function changeVirtualPassword(g,m,user,old,next){
 if(!authenticateVirtualAccount(m,user,old)||!validGamePassword(next))return false;
 return commitVirtualCredentials(g,m,{...m.pw,[user]:next});
}
export function replaceVirtualPasswords(g,m,next){
 return commitVirtualCredentials(g,m,next);
}
// Only registered game hashes can be resolved; a complete existing account
// set is required. Reject unknown, duplicate or malformed rows atomically.
export function applyVirtualPasswordRecord(g,m,content){
 if(typeof content!=='string'||content.length>16384)return false;
 const rows=content.trimEnd().split('\n'),next=Object.create(null);
 if(rows.length!==m.users.length)return false;
 for(const row of rows){
  const match=/^([^:\r\n]+):([0-9a-f]{32})$/.exec(row);
  if(!match)return false;
  const [,user,hash]=match;
  if(!m.users.includes(user)||Object.hasOwn(next,user))return false;
  const current=m.pw[user],registry=g.world.sim.pw,entry=Object.hasOwn(registry,hash)?registry[hash]:null;
  const pw=typeof current==='string'&&fakeHash(current)===hash?current:entry?.pw;
  if(typeof pw!=='string'||fakeHash(pw)!==hash)return false;
  next[user]=pw;
 }
 return commitVirtualCredentials(g,m,next);
}
