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
