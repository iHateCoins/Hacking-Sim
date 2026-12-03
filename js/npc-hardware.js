// NPC-owned home computer improvements, paid through the existing ledger.
import { HARDWARE } from './data.js';
import { hostingStatus } from './hosting-status.js';
import { rememberPurchase } from './npc-memory.js';
import { recordPublicReview } from './business-public.js';
import { DAY } from './clock.js';
import { researchFor } from './npc-tasks.js';
const owned=(g,id,type,owner)=>{const a=g.acct(id);return a?.owner?.type===type&&a.owner.id===owner;};
export function npcHardwareQuote(g,p){
 const o=p.intent?.goals?.technology,minute=g.clock.min;
 if(g.world.sim.people[p.id]!==p||p.age<18||o?.status!=='active'||!['upgradeCondition','upgradeRam'].includes(o.kind)||g._financialStress(p)>.35)return null;
 const net=g.world.nets[p.homeIp],m=net&&!net.player&&net.machines.find(x=>x.role==='home'&&x.personId===p.id&&x.users.includes(p.login));
 const h=m?.environment?.hardware;
 if(!h||m.powered===false||!owned(g,p.accChk,'person',p.id)||!owned(g,p.accSav,'person',p.id))return null;
 if(m.environment.lastUpgrade!=null&&minute-m.environment.lastUpgrade<14*DAY)return null;
 const repair=o.kind==='upgradeCondition';
 if(repair&&h.condition>=o.target||!repair&&h.ram>=o.target)return null;
 const need=Math.max(300,g._monthlyNeed(p)),checking=g.acctBalance(p.accChk),savings=g.acctBalance(p.accSav);
 if(!Number.isFinite(checking)||!Number.isFinite(savings))return null;
 // Retain two months in checking and six months of liquid reserves in total.
 const budget=Math.min(checking-2*need,checking+savings-6*need);
 if(budget<=0)return null;
 const tier=HARDWARE.ram.tiers.find(x=>x.name===o.target+' GB');
 if(!repair&&(!tier||!tier.price||!hostingStatus(g,'circuitdirect.shop').ok))return null;
 // CircuitDirect sells new memory at the shared catalogue price and routes
 // revenue to the first live tech retailer, exactly as the new-parts shop does.
 const retailer=!repair?Object.values(g.world.sim.orgs).find(o=>o.kind==='tech'&&o.accOp):null;
 const offers=[];
 for(const org of Object.values(g.world.sim.orgs)){
  if(org.kind!=='tech'||!org.commerce||!owned(g,org.accOp,'org',org.id)||!hostingStatus(g,org.domain).ok||(!repair&&org!==retailer))continue;
  const prod=g.productByCat(org,'repair');if(repair&&!prod)continue;
  const price=repair?g.priceOf(org,prod):tier.price;
  if(!Number.isFinite(price)||price<=0||price>budget)continue;
  offers.push({org,prod:repair?prod:{name:tier.name+' memory',quality:.8},price});
 }
 offers.sort((a,b)=>a.price-b.price||a.org.id.localeCompare(b.org.id));
 if(!offers.length)return null;
 const {org,prod,price}=offers[0];
 const researched=!!researchFor(p,o,minute);
 return {kind:o.kind,created:o.created,orgId:org.id,price,lan:m.lan,ip:net.ip,target:o.target,researched:!!researched,product:prod.name};
}
export function npcBuyHardware(g,p,quote){
 const q=npcHardwareQuote(g,p);
 if(!q||!quote||['kind','created','orgId','price','lan','ip','target'].some(k=>q[k]!==quote[k]))return false;
 const org=g.world.sim.orgs[q.orgId],net=g.world.nets[q.ip],m=net.machines.find(x=>x.lan===q.lan),h=m.environment.hardware;
 const tx=g.tx(p.accChk,org.accOp,q.price,'Computer: '+q.product);
 if(!tx)return false;
 if(q.kind==='upgradeCondition')h.condition=100;else h.ram=q.target;
 m.environment.lastUpgrade=g.clock.min;
 p.intent.lastHardwarePurchase={minute:g.clock.min,kind:q.kind,price:q.price,org:q.orgId};
 const prod=q.kind==='upgradeCondition'?g.productByCat(org,'repair'):{name:q.product,quality:.8};
 const sat=g._recordSale(org,q.price,prod.quality,p.persona?.frugality??.5);
 rememberPurchase(p,org,sat,g.clock.min,tx);
 recordPublicReview(g,p,org,prod,sat,tx);
 g.log?.(m,'Hardware serviced · '+(q.kind==='upgradeCondition'?'System condition restored':'Memory installed: '+q.target+' GB'));
 return true;
}
