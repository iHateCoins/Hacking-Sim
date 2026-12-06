// Owner decisions based on actual operating cash and obligations.
// Uses the existing economy and supplier ledger; no parallel budget or money.
import { DAY } from './clock.js';
import { hostingStatus } from './hosting-status.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function reviewBusiness(g,org,overheadPerHead,overheadRent){
 if(org.kind==='bank'||!org.ownerId||!g.world.sim.people[org.ownerId])return null;
 const owner=g.world.sim.people[org.ownerId],day=Math.floor(g.clock.min/DAY);
 if(org.operatingPlan?.day===day&&org.operatingPlan.owner===owner.id)return org.operatingPlan;
 const payroll=org.employees.reduce((n,id)=>n+Math.max(0,g.world.sim.people[id]?.salary||0)/365,0);
 const daily=payroll+org.employees.length*overheadPerHead+overheadRent;
 const cautious=clamp(owner.persona?.frugality??.5,0,1);
 const reserve=Math.ceil(daily*(10+8*cautious)),cash=g.acctBalance(org.accOp);
 const mode=cash<reserve?'conserve':cash>=reserve*2?'stable':'monitor';
 const prior=org.operatingPlan;
 org.operatingPlan={day,owner:owner.id,reserve,mode,lastOrder:prior?.lastOrder||null};
 return org.operatingPlan;
}
export function ownerDrawLimit(org,proposed,cash){
 const p=org.operatingPlan;if(!p)return proposed;
 return Math.max(0,Math.min(proposed,Math.floor(cash-p.reserve)));
}
export function supplierWeight(buyer,supplier){
 return (buyer.suppliers||[]).includes(supplier.id)?1.15:1;
}
export function businessOrder(g,buyer,supplier,product,amount,tx){
 if(!tx?.id)return false;
 buyer.suppliers=Array.from(new Set([...(buyer.suppliers||[]).filter(x=>x!==supplier.id),supplier.id])).slice(-6);
 if(buyer.operatingPlan)buyer.operatingPlan.lastOrder={minute:g.clock.min,supplier:supplier.id,product:product.name,amount};
 return true;
}
export function businessPriority(org,p){
 const plan=org?.operatingPlan;
 if(!plan||p?.id!==plan.owner)return null;
 return plan.mode==='conserve'?'Retain operating cash for wages and expenses.':plan.mode==='monitor'?'Review operating reserves and upcoming supplier commitments.':'Review supplier performance and maintain operating reserves.';
}

// Only a small portion of ordinary external revenue depends on a managed
// public website. No lost consumer spending is fabricated or redistributed.
export function businessAvailability(g,org){
 if(org.kind==='bank'||!org.domain||!g.s.webHosting?.sites?.[org.domain])return 1;
 const host=hostingStatus(g,org.domain);
 return host.managed&&!host.ok?.95:1;
}
