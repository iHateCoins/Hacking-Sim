// Game-only credentials. Never use a real password. Fake hashes deliberately
// match the existing fictional NPC authentication model.
import {RNG,fakeHash} from './rng.js';
import {getNode,updateContent} from './fs.js';
import {WORDS,WEAK_PW} from './data.js';
export const validGamePassword=p=>typeof p==='string'&&p.length>=4&&p.length<=48&&!/[\s\x00-\x1f\x7f]/.test(p);
// Fictional gameplay scoring, not a real password audit or cracking model.
// Identical game passwords always receive identical complexity, regardless
// of who created them or where the hash is encountered.
export const PASSWORD_WORK=Object.freeze([2,5,15,35,90,180,420,900,1800]);
export const passwordStars=tier=>Math.min(5,1+Math.floor(Math.max(0,Number(tier)||0)/2));
const common=new Set([...WEAK_PW,'toor']);
const words=new Set(WORDS);
export function passwordStrength(p){
 if(typeof p!=='string'||p.length<6||common.has(p.toLowerCase()))return 0;
 const lower=p.toLowerCase();
 if(/^(.{1,3})\1+$/.test(lower))return 0;
 const commonStem=lower.replace(/[0-9!@#$%&*]+$/,'');
 if(common.has(commonStem))return 1;
 const word=lower.replace(/[0-9]+$/,'');
 // Recognize only the game's own deliberately predictable word templates.
 if(words.has(word)){
  const suffix=p.length-word.length;
  return suffix<3?1:/[A-Z]/.test(p)?3:2;
 }
 const classes=Number(/[a-z]/.test(p))+Number(/[A-Z]/.test(p))+Number(/[0-9]/.test(p))+Number(/[^a-zA-Z0-9]/.test(p));
 const score=p.length+2*Math.max(0,classes-1);
 const tier=[8,11,14,17,20,23,27].findIndex(max=>score<=max);
 return tier<0?8:tier+1;
}
export function makeGamePassword(r,target){
 const tier=Math.max(0,Math.min(8,Math.round(Number(target)||0)));
 let pw;
 if(tier===0)pw=r.pick(WEAK_PW);
 else if(tier<=3){
  const word=r.pick(WORDS);
  pw=(tier===3?word[0].toUpperCase()+word.slice(1):word)+String(tier===1?r.int(1,99):r.int(100,999));
 }else{
  const groups=['abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ','0123456789','!@#$%&*'];
  const [min,max]=[[10,11],[12,14],[15,17],[18,21],[22,24]][tier-4];
  const length=r.int(min,max),all=groups.join('');
  const chars=groups.map(group=>r.pick(group));
  while(chars.length<length)chars.push(r.pick(all));
  pw=r.shuffle(chars).join('');
 }
 return {pw,s:passwordStrength(pw)};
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
