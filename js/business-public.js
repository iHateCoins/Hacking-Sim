import {hostingStatus} from './hosting-status.js';
import {book,bookReview,payCases,teamListing,sendInquiryMail} from './investigations.js';
import {shareCheckout} from './social.js';
import {rememberIntroduction} from './npc-memory.js';
import {recordPlayerContact,playerImpression,recordInvestigationImpression} from './relationships.js';
// Public business news and optional purchase-backed customer reviews.
// Published reports omit private balances, correspondence and ledger history.
import { DAY, fmt } from './clock.js';
const MAX_REVIEWS=24, MAX_NEWS=12;
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const roll=v=>hash(v)/4294967296;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function initBusinessPublic(g){
  if(!g.s.businessPublic)g.s.businessPublic={day:-1,nextId:1,orgs:{}};
}
function stateFor(g,id){
  initBusinessPublic(g);
  const s=g.s.businessPublic;
  if(!Object.hasOwn(s.orgs,id))s.orgs[id]={reviews:[],news:[]};
  return s.orgs[id];
}
export function businessPublic(g,id){
  return g.s.businessPublic?.orgs?.[id]||{reviews:[],news:[]};
}
export function reviewAverage(g,id){
  const reviews=businessPublic(g,id).reviews;
  return reviews.length?reviews.reduce((n,r)=>n+r.rating,0)/reviews.length:null;
}
const comments={
  1:['I was disappointed with the value. I would compare other options next time.','The purchase did not meet my expectations.'],
  2:['There is room for improvement, especially for the price.','I would consider alternatives before buying again.'],
  3:['Reasonable overall. I would still compare prices.','Adequate for what I needed. Nothing particularly stood out.'],
  4:['Good overall value for what I needed.','A positive experience. I would consider buying here again.'],
  5:['Very pleased with the overall value.','This met my expectations particularly well.']
};
export function recordPublicReview(g,buyer,org,product,satisfaction,tx){
  // A review is only generated at the successful purchase boundary.
  if(!tx?.id||!buyer?.id||!org?.id||org.kind==='clinic'||org.kind==='law'||org.kind==='bank')return;
  if(!g.world.sim.people[buyer.id]||!g.world.sim.orgs[org.id]||!Number.isFinite(satisfaction))return;
  const key=g.s.seed+'|review|'+tx.id;
  const sociability=Number.isFinite(buyer.persona?.sociability)?clamp(buyer.persona.sociability,0,1):.5;
  if(roll(key)>=.025+.075*sociability)return;
  const state=stateFor(g,org.id),day=Math.floor(g.clock.min/DAY);
  if(state.reviews.some(r=>r.author===buyer.id&&Math.floor(r.minute/DAY)>day-7))return;
  const rating=clamp(Math.round(satisfaction*4)+1,1,5),choices=comments[rating];
  state.reviews.unshift({id:g.s.businessPublic.nextId++,author:buyer.id,product:clean(product?.name,80),rating,body:choices[hash(key+'|text')%choices.length],minute:g.clock.min});
  if(state.reviews.length>MAX_REVIEWS)state.reviews.length=MAX_REVIEWS;
}
// A review consumes a settled storefront receipt once. The public record
// contains no account, receipt ID or customer identity.
export function reviewPurchase(g,org,fields){
  const receipt=g.p.receipts?.find(x=>x.org===org.id&&x.sale&&x.sale===fields.sale&&!x.reviewed);
  if(!receipt||org.kind!=='tech'||!org.commerce)return 'That purchase is unavailable or already reviewed.';
  const rating=Number(fields.rating),body=clean(fields.body,240);
  if(!Number.isInteger(rating)||rating<1||rating>5||!body)return 'Choose a rating and write a short review.';
  const state=stateFor(g,org.id);
  receipt.reviewed=true;
  state.reviews.unshift({id:g.s.businessPublic.nextId++,author:null,product:receipt.item,rating,body,minute:g.clock.min});
  if(state.reviews.length>MAX_REVIEWS)state.reviews.length=MAX_REVIEWS;
  // A single customer has a modest effect. Reputation follows the normal daily update.
  const c=org.commerce;
  c.satisfaction=c.satisfaction*.95+(rating-1)/4*.05;
  return 'Your review has been published.';
}
export function businessPublicStep(g){
  initBusinessPublic(g);
  const s=g.s.businessPublic,day=Math.floor(g.clock.min/DAY);
  if(s.day>=day)return;
  s.day=day;
  const orgs=g.world.sim.orgs;
  for(const id of Object.keys(s.orgs))if(!Object.hasOwn(orgs,id))delete s.orgs[id];
  const events=(g.s.events||[]).filter(e=>e.pub===true&&e.kind==='business'&&e.tags?.org&&orgs[e.tags.org]&&typeof e.text==='string'&&e.m>=Math.max(0,(day-1)*DAY)&&e.m<=g.clock.min);
  for(const e of events){
    const org=orgs[e.tags.org];
    if(org.kind==='bank')continue;
    const st=stateFor(g,org.id),key=e.m+'|'+e.text;
    if(st.news.some(n=>n.key===key))continue;
    // Public reports remain attributed, not represented as invented company statements.
    st.news.unshift({id:s.nextId++,title:'In the local news',body:clean(e.text,500),minute:e.m,key,source:'dispatch',...(e.id?{eventId:e.id}:{})});
    if(st.news.length>MAX_NEWS)st.news.length=MAX_NEWS;
  }
  // Official announcements derive from actual public-facing catalogue data.
  const eligible=Object.values(orgs).filter(o=>o.kind!=='bank'&&o.domain&&o.products?.length);
  if(!eligible.length)return;
  const sorted=eligible.slice().sort((a,b)=>hash(g.s.seed+'|business-news|'+day+'|'+a.id)-hash(g.s.seed+'|business-news|'+day+'|'+b.id));
  for(const org of sorted.slice(0,4)){
    const st=stateFor(g,org.id);
    if(st.news.some(n=>n.source==='company'&&n.minute>=g.clock.min-7*DAY))continue;
    const product=org.products[hash(g.s.seed+'|catalogue|'+day+'|'+org.id)%org.products.length];
    const price=g.priceOf(org,product);
    const body=clean(product.name,80)+' is currently listed at $'+price+'. Visit our shop page for the current catalogue and prices.';
    if(st.news.some(n=>n.source==='company'&&n.body===body))continue;
    st.news.unshift({id:s.nextId++,title:'Catalogue update',body,minute:g.clock.min,source:'company'});
    if(st.news.length>MAX_NEWS)st.news.length=MAX_NEWS;
  }
}

// A view over published reports only. No second event queue or background polling.
export function cityBulletin(g,following=false){
  const rows=[],ids=g.p.followedBusinesses||[];
  for(const org of Object.values(g.world.sim.orgs)){
    if(!org.domain||org.kind==='bank'||(following&&!ids.includes(org.id)))continue;
    const pub=businessPublic(g,org.id);
    for(const report of pub.news){
      if(report.minute>g.clock.min||report.minute<g.clock.min-7*DAY)continue;
      rows.push({org:org.id,name:org.name,url:report.caseId?'citydirectory.net/work?id='+report.caseId:org.domain+'/news?id='+report.id,
        minute:report.minute,source:report.caseId?'Checkout':report.source==='monitoring'?'Monitoring':report.source==='company'?'Catalogue':'Dispatch',text:report.body});
    }
    for(const r of pub.reviews){
      if(r.minute>g.clock.min||r.minute<g.clock.min-7*DAY)continue;
      rows.push({org:org.id,name:org.name,url:org.domain+'/reviews',minute:r.minute,
        source:'Review',text:r.product+' · '+r.rating+'/5 · '+r.body});
    }
  }
  return rows.sort((a,b)=>b.minute-a.minute||a.name.localeCompare(b.name)).slice(0,30);
}
export function followBusiness(g,id,follow){
  const org=Object.hasOwn(g.world.sim.orgs,id)?g.world.sim.orgs[id]:null;
  if(!org?.domain||org.kind==='bank')return 'Listing unavailable.';
  const ids=g.p.followedBusinesses??=[];
  if(!follow){
    g.p.followedBusinesses=ids.filter(x=>x!==org.id);
    return 'Removed '+org.name+' from Following.';
  }
  if(!ids.includes(org.id)){
    if(ids.length>=24)return 'You can follow up to 24 businesses.';
    ids.push(org.id);
  }
  return 'Following '+org.name+'.';
}

// Checkout incidents are stored on the commerce ledger. Only anonymous order
// slips and aggregate outcomes are published. The source payments do not move.
export function checkoutCases(g){return g.s.commerce?.checkouts||[];}
export function openCheckout(g){
  const c=checkoutCases(g)[0];
  return c&&!c.resolution&&g.world.sim.orgs[c.org]?c:null;
}
function checkoutNews(g,c,title,body){
  const st=stateFor(g,c.org);
  st.news.unshift({id:g.s.businessPublic.nextId++,minute:g.clock.min,source:'checkout',caseId:c.id,title,body});
  if(st.news.length>MAX_NEWS)st.news.length=MAX_NEWS;
}
function closeCheckout(g,c,how){
  c.resolution=how;c.closed=g.clock.min;
  const subject=how==='contract'?'A local contractor':'Store staff';
  checkoutNews(g,c,'Checkout reopened',subject+' reconciled the duplicate order. Checkout is open again. '+c.diverted+' purchases went to other stores during the interruption.');
}
// The economic pass is synchronous. Temporary till buffers never enter a save.
const buffers=new WeakMap();
export function checkoutDay(g){
  const day=Math.floor(g.clock.min/DAY),c=checkoutCases(g)[0];
  buffers.delete(g);
  if(c&&!c.resolution){
    if(!g.world.sim.orgs[c.org]){c.resolution='withdrawn';c.closed=g.clock.min;}
    else if(g.clock.min>=c.deadline)closeCheckout(g,c,'staff');
    else if(c.diverted&&c.reported!==c.diverted){
      c.reported=c.diverted;
      checkoutNews(g,c,'Checkout still on hold',c.diverted+' purchases have moved to other stores. The order batch still needs review.');
    }
  }
  if(!c||c.resolution&&c.closed<(day-1)*DAY)buffers.set(g,new Map());
}
export function recordCheckout(g,org,tx){
  if(org.kind!=='retail'||!org.domain||!tx?.id||tx.dst!==org.accOp||!org.employees?.length)return;
  const history=checkoutCases(g);
  const prior=history.find(c=>c.org===org.id);
  if(prior?.resolution&&!prior.resumed&&prior.resolution!=='withdrawn'){
    prior.resumed=g.clock.min;
    checkoutNews(g,prior,'Orders moving again','The first purchase since reopening has cleared the register.');
  }
  sampleSales(g,org,tx,history);
  if(org.checkedUntil>g.clock.min)return;
  const tills=buffers.get(g);
  if(!tills||g.acctBalance(org.accOp)<250)return;
  // A repaired till has extra headroom. A contractor's reconciliation
  // preserves the larger batch setting for two weeks instead of one.
  if(prior&&g.clock.min-prior.closed<(prior.resolution==='contract'?14:7)*DAY)return;
  const orders=tills.get(org.id)||[];
  orders.push(tx.amount);tills.set(org.id,orders);
  const day=Math.floor(g.clock.min/DAY),seed=g.s.seed+'|till|'+org.id+'|'+day;
  const capacity=history.length?10+Math.min(3,Math.floor(org.employees.length/3))+hash(seed)%6:6+hash(seed)%5;
  if(orders.length<capacity)return;
  buffers.delete(g);
  // An overloaded register repeats one slip in the export, never the charge.
  const slips=orders.map((amount,i)=>({ref:'R'+(100+i),amount}));
  const copy=slips[hash(seed+'|repeat')%slips.length];
  slips.splice((slips.indexOf(copy)+3)%slips.length,0,{...copy});
  const c={id:'Q'+day,org:org.id,name:org.name,opened:g.clock.min,deadline:(day+2)*DAY,
    fee:24,slips,diverted:0,rivals:[],resolution:null};
  const cases=g.s.commerce.checkouts??=[];
  cases.unshift(c);if(cases.length>6)cases.length=6;
  checkoutNews(g,c,'Checkout on hold','A duplicate order slip has paused checkout. We’re offering $'+c.fee+' to reconcile the batch before staff take over. No customer was charged twice.');
}
export function recordDiversion(g,c,org,tx,buyer,satisfaction){
  if(!tx?.id||tx.dst!==org.accOp||c!==openCheckout(g)||org.id===c.org)return;
  c.diverted++;
  if(buyer&&tx.src===buyer.accChk&&g.world.sim.people[buyer.id]===buyer)shareCheckout(g,c,buyer,org,satisfaction);
  let rival=c.rivals.find(r=>r.id===org.id);
  if(!rival&&c.rivals.length<16){rival={id:org.id,name:org.name,count:0};c.rivals.push(rival);}
  if(rival)rival.count++;
}
export function reconcileCheckout(g,id,ref,total){
  if(g.s.busted||g.saveDisabled||!g.livingFullInternet())return 'Connect to the city network to submit work.';
  const task=clientOrders(g).find(a=>a.id===id);
  if(task)return settleAudit(g,task,ref,total);
  const c=openCheckout(g);
  if(!c||c.id!==id||g.clock.min>=c.deadline)return 'This work order is closed.';
  const unique=new Map();let repeated;
  for(const slip of c.slips){
    if(unique.has(slip.ref))repeated=slip.ref;
    unique.set(slip.ref,slip.amount);
  }
  const correct=[...unique.values()].reduce((a,b)=>a+b,0);
  if(String(ref).trim().toUpperCase()!==repeated||String(total).trim()!==String(correct))
    return 'The batch still does not balance. Count each order reference once.';
  const org=g.world.sim.orgs[c.org];
  if(!org.accOp||g.acctBalance(org.accOp)<c.fee||!g.tx(org.accOp,g.p.accChk,c.fee,'Checkout reconciliation · '+org.name))
    return 'Payment unavailable. The work order remains open.';
  closeCheckout(g,c,'contract');
  const audit=beginAudit(g,c,org);
  if(audit){
    c.audit=audit;
    recordPlayerContact(g,audit.client,'commerce','received');
  }
  return 'Checkout reopened at '+org.name+'. $'+c.fee+' deposited into checking.';
}

// Private client work stays with its originating case. New batches contain
// only local reference numbers and amounts from settled individual sales.
function client(g,order){
  const org=g.world.sim.orgs[order.org],owner=g.world.sim.people[order.client];
  if(!org||!owner?.email||org.ownerId!==owner.id||g.personByEmail(owner.email)?.personId!==owner.id)return null;
  return owner;
}
function beginAudit(g,c,org,introduction=false){
  const a={id:c.id+(introduction?'B':'A'),org:org.id,name:org.name,client:org.ownerId,
    fee:introduction?18:12,requested:g.clock.min,slips:[],introduced:introduction};
  if(client(g,a))return a;
}
export function clientOrders(g){
  return checkoutCases(g).flatMap(c=>[c.intro,c.audit].filter(a=>a?.opened!=null));
}
export function auditStatus(g,a){
  if(a.paid!=null)return 'Paid';
  if(!client(g,a)||g.clock.min>=a.deadline)return 'Closed';
  return 'Open';
}
function sampleSales(g,org,tx,history){
  for(const c of history){
    for(const a of [c.audit,c.intro]){
      if(!a||a.org!==org.id||a.opened!=null||g.clock.min-a.requested>=5*DAY)continue;
      const owner=client(g,a);
      if(!owner||a.slips.length>=4||g.acctBalance(org.accOp)<a.fee)continue;
      a.slips.push({ref:'S'+(101+a.slips.length),amount:tx.amount});
      if(a.slips.length!==4)continue;
      const start=a.introduced?c.audit.by+' recommended you after the register trouble at '+c.name+'.':
        'We’re taking orders again at '+a.name+'. Thanks for getting us through that.';
      const body=start+'\n\nCould you check the first four sales in this batch? Send the largest amount and the combined total within three days. I can pay $'+a.fee+'.\n\ncitydirectory.net/work?id='+a.id+'\n\n'+owner.full;
      if(g.sendEmail(owner.email,g.p.email,a.name+' · Batch check '+a.id,body).ok){
        a.opened=g.clock.min;a.deadline=a.opened+3*DAY;a.by=owner.full;
        recordPlayerContact(g,owner.id,'commerce','answered');
      }
    }
  }
}
export function referralChoices(g,c){
  if(c.audit?.paid==null||c.intro||!client(g,c.audit)||g.clock.min>=c.audit.paid+3*DAY)return [];
  return c.rivals.filter(r=>{
    const o=g.world.sim.orgs[r.id];
    return o&&o.ownerId!==c.audit.client&&client(g,{org:o.id,client:o.ownerId})&&r.count>0;
  });
}
export function requestIntroduction(g,id,target){
  const c=checkoutCases(g).find(x=>x.audit?.id===id);
  if(!c||g.s.busted||g.saveDisabled||!g.livingFullInternet()||!referralChoices(g,c).some(r=>r.id===target))return 'Introduction unavailable.';
  const a=beginAudit(g,c,g.world.sim.orgs[target],true);
  const sender=client(g,c.audit),recipient=client(g,a);
  if(!g.sendEmail(sender.email,recipient.email,'Register checks at '+c.name,
    'Our register is back in service. The contractor who fixed it also checked our first batch. If you need a second pair of eyes, contact '+g.p.email+'.\n\n'+sender.full).ok)return 'Introduction could not be delivered.';
  c.intro=a;
  recordPlayerContact(g,a.client,'commerce','received');
  return 'Introduction sent to '+a.name+'. Watch Mail for a request once four new purchases clear.';
}
function settleAudit(g,a,largest,total){
  if(auditStatus(g,a)!=='Open')return 'This batch is closed.';
  const amounts=a.slips.map(s=>s.amount);
  if(String(largest).trim()!==String(Math.max(...amounts))||String(total).trim()!==String(amounts.reduce((x,y)=>x+y,0)))
    return 'Check the largest amount and the sum of all four sales.';
  const org=g.world.sim.orgs[a.org];
  if(!org.accOp||g.acctBalance(org.accOp)<a.fee||!g.tx(org.accOp,g.p.accChk,a.fee,'Batch check · '+org.name))
    return 'Payment unavailable. The batch remains open.';
  a.paid=g.clock.min;
  recordPlayerContact(g,a.client,'commerce','received');
  // Extend the original repair by a week. A referral gets its own week
  // of preventive cover. Never shorten a longer existing setting.
  const base=a.introduced?g.clock.min:Math.max(g.clock.min,a.requested+14*DAY);
  org.checkedUntil=Math.max(org.checkedUntil||0,base+7*DAY);
  return 'Batch verified. $'+a.fee+' deposited into checking. '+(a.introduced?'Preventive cover is active for seven days.':'The original repair now covers 21 days.');
}

// Seven-day monitoring agreements. Only public customer ratings enter the brief.
export const coverageSlots=mbps=>Math.min(8,Math.floor(Math.max(0,mbps)/25));
export function coverageCapacity(g){
 return g.livingFullInternet()&&g.livingWired()?coverageSlots(g.resourceNetworkCapacity()):0;
}
const coverageDay=g=>Math.floor(g.clock.min/DAY);
function recipient(g,o){
 const p=g.world.sim.people[o.ownerId];
 return p?.email&&g.personByEmail(p.email)?.personId===p.id?p.email:null;
}
export function coverageOffers(g,publicOnly=false){
 const active=g.s.coverage?.active||[],market=g.s.coverage?.market;
 const offers=Object.values(g.world.sim.orgs).flatMap(o=>{
  const pub=businessPublic(g,o.id);
  if(!pub.reviews.length||!o.accOp||active.some(c=>c.org===o.id)||market?.running.some(c=>c.org===o.id)||o.kind==='bank')return [];
  const recent=pub.reviews.filter(r=>r.minute<=g.clock.min&&r.minute>g.clock.min-7*DAY);
  if(!recent.length||!recipient(g,o)||g.acctBalance(o.accOp)<500||!hostingStatus(g,o.domain).ok)return [];
  const bid=market?.pending.find(c=>c.org===o.id);
  return [{org:o.id,name:o.name,domain:o.domain,count:recent.length,fee:bid?.fee??(18+Math.min(12,recent.length*2)),...(bid?{bidder:bid.person,decision:bid.decision}:{})}];
 }).sort((a,b)=>(a.decision??Infinity)-(b.decision??Infinity)||b.fee-a.fee||a.name.localeCompare(b.name));
 const regular=offers.slice(0,12);
 if(publicOnly)return regular;
 const direct=offers.filter(q=>{
  const r=g.s.coverage?.introductions?.find(x=>x.org===q.org&&x.domain===q.domain&&x.until>g.clock.min);
  return r&&g.world.sim.orgs[q.org]?.ownerId===r.owner;
 });
 return [...direct.map(q=>({...q,introduced:true})),...regular.filter(q=>!direct.includes(q))];
}
export function changeCoverage(g,action,f){
 if(g.s.busted||g.saveDisabled||!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return 'City Directory unavailable.';
 const s=g.s.coverage??={active:[],history:[],version:0};
 if(String(f.version)!==String(s.version))return 'Contracts changed. Refresh the page.';
 const index=s.active.findIndex(x=>x.org===f.org);
 if(action==='coverage-start'){
  if(s.active.length>=coverageCapacity(g))return 'No free capacity. Each client requires 25 Mbps wired.';
  const q=coverageOffers(g).find(x=>x.org===f.org);
  if(!q||String(q.fee)!==String(f.fee))return 'Offer changed. Check the latest rate.';
  const start=coverageDay(g);
  if(q.bidder){
   s.market.pending=s.market.pending.filter(c=>c.org!==q.org);
   marketNotice(g,q,'Agreement awarded',q.name+' chose an independent practice before the review deadline. Reports start tomorrow.');
  }
  s.active.push({...q,start,end:start+7,paid:0,last:start,status:'Starts tomorrow'});
  s.introductions=s.introductions?.filter(x=>x.org!==q.org);
  for(const row of payCases(g)){
   const r=row.contact;
   if(r?.org===q.org&&r.rows&&!r.closed)r.closed='Provider selected';
  }
  s.version++;
  return q.name+' signed for seven days at $'+q.fee+' per delivered report.';
 }
 if(index<0)return 'Agreement no longer active.';
 if(['coverage-save','coverage-retry','coverage-send'].includes(action)){
  const c=s.active[index],o=g.world.sim.orgs[c.org],day=coverageDay(g);
  if(!o||o.domain!==c.domain||day>c.end)return 'Agreement unavailable.';
  if(index>=coverageCapacity(g))return 'Restore wired capacity for this agreement first.';
  if(action==='coverage-save'){
   if(!hostingStatus(g,o.domain).ok)return 'Review page unavailable.';
   c.snapshot={minute:g.clock.min,brief:reviewBrief(g,o)};
   s.version++;
   return 'Saved a dated summary for '+c.name+'. It expires in 24 hours.';
  }
  if(c.outageDay!==day||c.last!==day||String(f.day)!==String(day))return 'No outstanding outage for that day.';
  const backup=action==='coverage-send';
  if(backup&&!usableSummary(g,c))return 'No saved summary from the last 24 hours.';
  const result=deliverCoverage(g,c,null,backup);
  if(!result.startsWith('Delivered'))return result;
  c.status=result;
  delete c.outageDay;
  s.version++;
  return result;
 }
 if(action==='coverage-first'){
  s.active.unshift(...s.active.splice(index,1));s.version++;
  return 'First priority · '+s.active[0].name;
 }
 if(action==='coverage-end'){
  const [c]=s.active.splice(index,1);
  endCoverage(s,c,'Ended early');
  if(c.bidder)marketNotice(g,c,'Agreement ended',c.name+' ended its monitoring agreement early.');
  return 'Stopped monitoring '+c.name+'.';
 }
 return 'Unknown agreement.';
}
function endCoverage(s,c,reason){
 s.history.unshift({...c,reason});
 s.history.length=Math.min(12,s.history.length);s.version++;
}
function reviewBrief(g,o){
 const rows=businessPublic(g,o.id).reviews.filter(r=>r.minute<=g.clock.min&&r.minute>g.clock.min-7*DAY);
 const low=rows.filter(r=>r.rating<=2).length;
 const average=rows.length?(rows.reduce((a,r)=>a+r.rating,0)/rows.length).toFixed(1)+'/5':'No ratings';
 return 'Last seven days · '+rows.length+' public reviews · '+average+' · '+low+' rated two stars or less';
}
export function usableSummary(g,c){
 const age=g.clock.min-c.snapshot?.minute;
 return age>=0&&age<DAY&&!!c.snapshot.brief;
}
function deliverCoverage(g,c,provider=null,backup=false){
 const o=g.world.sim.orgs[c.org];
 if(!o||o.domain!==c.domain)return 'Business closed';
 if(!backup&&!hostingStatus(g,o.domain).ok)return 'Review page unavailable';
 const address=recipient(g,o),fee=backup?Math.floor(c.fee/2):c.fee;
 if(!address||!o.accOp||g.acctBalance(o.accOp)<fee)return 'Client unavailable';
 const at=backup&&fmt(c.snapshot.minute);
 const brief=backup?'Saved '+at.long+' '+at.time+' · '+c.snapshot.brief:reviewBrief(g,o);
 if(!g.sendEmail(provider?.email??g.p.email,address,'Review brief · '+c.name,brief+'\n\n'+o.domain+'/reviews').ok)return 'Delivery unavailable';
 const tx=g.tx(o.accOp,provider?.accChk??g.p.accChk,fee,'Review monitoring · '+c.name);
 if(!tx)return 'Payment unavailable';
 if(!provider)book(g,tx,'income',(backup?'Saved report · ':'Monitoring · ')+c.name);
 c.paid+=tx.amount;c.brief=brief;
 c.reports=(c.reports??Math.round((c.paid-fee)/c.fee))+1;
 if(backup){
  delete c.snapshot;
  g.sendEmail(address,g.p.email,'Re: Review brief · '+c.name,'Thanks for marking when you saved these ratings. I can use them for planning. I’ve sent $'+fee+' for today’s summary. Please resume live reporting tomorrow.');
 }
 return 'Delivered · $'+tx.amount+(backup?' · saved summary':'');
}
// A private introduction is attached to a completed placement review.
// The company only sees the player's business address and a public ratings brief.
function otherProvider(g,org){
 return g.s.coverage?.market?.running.some(x=>x.org===org)||g.s.coverage?.active?.some(x=>x.org===org);
}
export function contactStatus(g,c){
 const r=c.contact;
 if(!r)return '';
 if(r.closed)return r.closed;
 if(g.clock.min>=r.until)return 'Expired';
 if(r.rows){
  const o=g.world.sim.orgs[r.org];
  if(!o||o.domain!==r.domain||o.ownerId!==r.owner)return 'Company changed';
  if(otherProvider(g,r.org))return 'Provider selected';
  return 'Brief requested';
 }
 return r.sent==null?'Check in':'Waiting for reply';
}
export function contactAction(g,f){
 if(g.s.busted||g.saveDisabled||!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return 'City Directory unavailable.';
 const c=payCases(g).find(x=>x.id===f.id);
 if(!c?.contact||c.paid==null||!c.repeat)return 'No invitation on file.';
 const r=c.contact,status=contactStatus(g,c),p=g.world.sim.people[c.person],o=g.world.sim.orgs[r.org];
 if(f.action==='checkin'){
  if(status!=='Check in'||!p||g.personByEmail(p.email)?.personId!==p.id)return 'This invitation is no longer open.';
  if(!sendInquiryMail(g,c.id,g.p.email,p.email,'How’s the new job?','How have things been since we last spoke? If anyone needs help reviewing public listings or customer feedback, you can pass along my business email.').ok)return 'Mail delivery failed.';
  r.sent=g.clock.min;
  r.until=g.clock.min+2*DAY;
  rememberIntroduction(p,g.clock.min,'checkingIn');
  return 'Message sent. Look for a reply in Mail tomorrow.';
 }
 if(f.action!=='brief'||status!=='Brief requested')return 'No open brief for this case.';
 const team=r.kind==='team';
 const first=team?r.rows.find(x=>!c.openingTeam.some(y=>x.ref===y.ref)):r.rows.reduce((a,b)=>b.rating<a.rating?b:a);
 const count=team?r.rows.filter(x=>!c.openingTeam.some(y=>x.ref===y.ref)).length:r.rows.filter(x=>x.rating<=2).length;
 if(!first||String(f.ref).trim().toUpperCase()!==first.ref||String(f.low??'').trim()!==String(count))
  return team?'Compare the references. Use the first addition in the newer list and count all additions.':'Check the lowest rating. For a tie use the first listed. Count all ratings of two stars or less.';
 const address=recipient(g,o);
 if(!address||!o.accOp||g.acctBalance(o.accOp)<r.fee)return 'Company payment unavailable. Try again before the deadline.';
 const tx=g.tx(o.accOp,g.p.accChk,r.fee,(team?'Team listing brief · ':'Customer feedback brief · ')+o.name);
 if(!tx)return 'Payment unavailable.';
 r.closed='Brief paid';r.paid=tx.t;
 bookReview(g,tx,'Client brief · '+o.name,c.id);
 recordInvestigationImpression(g,o.ownerId,true);
 const desk=g.s.coverage??={active:[],history:[],version:0};
 desk.introductions=[{org:o.id,owner:o.ownerId,domain:o.domain,until:g.clock.min+7*DAY},
  ...(desk.introductions||[]).filter(x=>x.org!==o.id&&x.until>g.clock.min)].slice(0,8);
 desk.version++;
 const summary=team?'First new directory reference: '+first.ref+'. New listings: '+count+'.':
  'First lowest rating: '+first.ref+' · '+first.product+' · '+first.rating+'/5. Two stars or less: '+count+' of '+r.rows.length+'.';
 sendInquiryMail(g,c.id,g.p.email,address,(team?'Team listing':'Customer feedback')+' brief · '+o.name,summary);
 sendInquiryMail(g,c.id,address,g.p.email,'Brief accepted · '+o.name,'We received your findings and transferred $'+tx.amount+'. Thanks for checking the records.'+(['clinic','law'].includes(o.kind)?'':' For the next week, you’ll see our monitoring offer directly whenever we’re hiring. Another provider can still sign first.\n\ncitydirectory.net/coverage'));
 return 'Brief paid. $'+tx.amount+' deposited into checking.';
}
function contactRound(g){
 for(const c of payCases(g)){
  const r=c.contact;
  if(!r||r.closed||r.sent==null)continue;
  if(r.rows){
   const status=contactStatus(g,c);
   if(status!=='Brief requested'){
    r.closed=status;
    sendInquiryMail(g,c.id,'requests@citydirectory.net',g.p.email,'Brief closed · '+r.name,status+'. The request has closed without payment.');
   }
   continue;
  }
  if(Math.floor(r.sent/DAY)>=coverageDay(g))continue;
  const p=g.world.sim.people[c.person],o=g.world.sim.orgs[r.org];
  r.closed='Expired';
  if(!p||g.personByEmail(p.email)?.personId!==p.id||g.clock.min>=r.until)continue;
  const employed=o&&p.employer===o.id&&o.employees.includes(p.id);
  const trusted=(playerImpression(g,p.id)?.trust||0)>=4;
  const owner=employed&&recipient(g,o);
  const recent=employed?businessPublic(g,o.id).reviews.filter(x=>x.minute<=g.clock.min&&x.minute>g.clock.min-7*DAY).slice(0,12):[];
  const busy=otherProvider(g,r.org)||payCases(g).some(x=>x!==c&&x.contact?.org===r.org&&x.contact.rows&&g.clock.min-x.contact.offered<7*DAY);
  const team=employed&&recent.length<2&&c.openingTeam?.length?teamListing(g,o):null;
  const additions=team?.some(x=>!c.openingTeam.some(y=>x.ref===y.ref));
  const offer=trusted&&owner&&o.ownerId!==p.id&&o.kind!=='bank'&&(recent.length>=2||additions)&&!busy&&o.accOp&&g.acctBalance(o.accOp)>=500;
  const lead=employed?'I’m still at '+o.name+'. '+(p.persona?.sociability>.55?'It’s good to hear from you again! ':'Thanks for checking in. '):'I’ve moved on since that first paycheck. ';
  const answer=offer?'I passed your address to the owner. They want a second pair of eyes on '+(team?'the public staff listings.':'the customer ratings.'):
   !employed?'I can’t make an introduction there now.':busy?'Someone is already covering the customer reviews.':'I don’t have a lead for you just now.';
  if(!sendInquiryMail(g,c.id,p.email,g.p.email,'Re: How’s the new job?',lead+answer+'\n\n'+p.full).ok)continue;
  r.closed='Replied';
  rememberIntroduction(p,g.clock.min,offer?'introduced':'closedLead');
  if(!offer)continue;
  const fee=team?34:42;
  const task=team?'Compare our two public staff lists. Find the first new reference and count the additions.':'Find the lowest rating and count the reviews at two stars or below.';
  if(!sendInquiryMail(g,c.id,owner,g.p.email,(team?'Team listing':'Customer feedback')+' · '+o.name,'We can pay $'+fee+' for a one-time review. '+task+' We’ll close the request if we sign a monitoring provider first.\n\ncitydirectory.net/inquiries?id='+c.id).ok)continue;
  Object.assign(r,{closed:null,name:o.name,domain:o.domain,owner:o.ownerId,fee,offered:g.clock.min,until:g.clock.min+2*DAY,
   kind:team?'team':'ratings',rows:team||recent.map(x=>({ref:'R'+x.id,product:x.product,rating:x.rating,minute:x.minute}))});
 }
}
export function coverageRound(g){
 if(g.s.busted||g.saveDisabled)return;
 const s=g.s.coverage??={active:[],history:[],version:0};
 marketRound(g,s);
 contactRound(g);
 if(!s.active.length)return;
 const day=coverageDay(g),slots=coverageCapacity(g);
 // A time jump cannot replay reports for days whose connection was not observed.
 const keep=[];
 for(const [i,c] of s.active.entries()){
  if(day<=c.last){keep.push(c);continue;}
  c.last=day;
  delete c.outageDay;
  if(day<=c.end)c.status=i<slots?deliverCoverage(g,c):'Paused · wired capacity';
  if(day<=c.end&&c.status==='Review page unavailable'){
   c.outageDay=day;
   g.sendEmail('requests@citydirectory.net',g.p.email,'Report on hold · '+c.name,'The review page was unavailable. Retry before midnight for $'+c.fee+'. '+(usableSummary(g,c)?'You can also send your saved summary for $'+Math.floor(c.fee/2)+' before it expires. ':'')+'Only one report can be paid today.\n\ncitydirectory.net/coverage');
   keep.push(c);continue;
  }
  if(day>=c.end||c.status==='Business closed'){
   if(c.bidder)marketNotice(g,c,'Agreement complete',c.name+' closed its independent monitoring agreement after '+(c.reports??c.paid/c.fee)+' reports.');
   endCoverage(s,c,c.status==='Business closed'?c.status:'Term complete');
   g.sendEmail('requests@citydirectory.net',g.p.email,'Monitoring ended · '+c.name,'Total received $'+c.paid+'. Review your agreements at citydirectory.net/coverage.');
  }else keep.push(c);
 }
 s.active=keep;
}

// One new bid per economic day. Never reserve a player slot or settle on a page read.
function marketNotice(g,c,title,body){
 const org=g.world.sim.orgs[c.org];
 if(!org||org.domain!==c.domain)return;
 const st=stateFor(g,c.org);
 st.news.unshift({id:g.s.businessPublic.nextId++,minute:g.clock.min,title,body,source:'monitoring'});
 st.news.length=Math.min(st.news.length,MAX_NEWS);
 if(g.p.followedBusinesses?.includes(c.org))
  g.sendEmail('updates@citydirectory.net',g.p.email,title+' · '+org.name,body+'\n\ncitydirectory.net/coverage');
}
function canReport(g,p,o){
 const office=g.s.investigations?.office;
 if(!p||!o||p.age<20||p.age>67||p.id===o.ownerId||p.employer===o.id||
    p.id===office?.worker||p.id===office?.coordinator?.worker||!p.accChk||!g.acct(p.accChk)||
    !p.email||g.personByEmail(p.email)?.personId!==p.id)return false;
 const net=g.world.nets[p.homeIp];
 if(!net||net.player||!net.machines.some(m=>m.isRouter&&m.powered!==false))return false;
 const pc=net.machines.find(m=>m.role==='home'&&m.personId===p.id&&m.powered!==false&&m.users?.includes(p.login));
 const apps=pc?.environment?.packages;
 return !!(apps?.includes('Browser')&&apps.includes('Mail'));
}
function marketRound(g,s){
 const day=coverageDay(g),m=s.market??={last:-1,pending:[],running:[],past:[]};
 if(day<=m.last)return;
 m.last=day;
 const sim=g.world.sim,remaining=[];
 for(const c of m.running){
  const p=sim.people[c.person],o=sim.orgs[c.org];
  // Count observed consecutive service failures, never gaps in the game clock.
  const eligible=o&&o.domain===c.domain&&day<=c.end;
  const available=eligible&&canReport(g,p,o);
  if(available){
   const before=c.paid;
   deliverCoverage(g,c,p);
   if(before!==c.paid&&before===0)marketNotice(g,c,'First report received',c.name+' received its first ratings report from '+p.full+'.');
  }
  // The provider isn't accountable for client outages or insufficient funds.
  const missed=eligible&&!available&&hostingStatus(g,o.domain).ok&&o.accOp&&g.acctBalance(o.accOp)>=c.fee&&recipient(g,o);
  const released=!!missed&&c.missed===day-1&&day<c.end;
  c.missed=missed?day:null;
  if(released||day>=c.end||!o||o.domain!==c.domain){
   const reports=c.paid/c.fee;
   if(released)marketNotice(g,c,'Provider change',c.name+' ended its agreement with '+c.by+' after two missed reports. Check the Review Desk for availability.');
   else marketNotice(g,c,'Agreement complete',c.name+' closed its agreement with '+c.by+' after '+reports+' reports.');
   m.past.unshift({org:c.org,name:c.name,person:c.person,by:c.by,reports,closed:day,released});
   m.past.length=Math.min(m.past.length,12);
  }else remaining.push(c);
 }
 m.running=remaining;
 const open=coverageOffers(g,true);
 const waiting=[];
 for(const bid of m.pending){
  if(day<bid.decision){waiting.push(bid);continue;}
  const o=sim.orgs[bid.org],p=sim.people[bid.person];
  if(!open.some(x=>x.org===bid.org&&x.domain===bid.domain)||!canReport(g,p,o)||
     !hostingStatus(g,'citydirectory.net').ok){
   marketNotice(g,bid,'Proposal closed',bid.name+' closed its review without an award.');
   continue;
  }
  s.introductions=s.introductions?.filter(x=>x.org!==bid.org);
  m.running.push({...bid,start:day,end:day+7,paid:0});
  marketNotice(g,bid,'Agreement awarded',bid.name+' selected '+p.full+' for seven days of review monitoring. Reports start tomorrow.');
 }
 m.pending=waiting;
 if(m.running.length+m.pending.length>=3||!hostingStatus(g,'citydirectory.net').ok)return;
 const q=open.find(x=>!x.bidder&&!m.past.some(y=>y.org===x.org&&day-y.closed<(y.released?2:1)));
 if(!q)return;
 const o=sim.orgs[q.org],busy=new Set([...m.running,...m.pending].map(c=>c.person));
 // A small recurring pool of ambitious residents, with a preference for those seeking work.
 const ranked=sim.order.map(id=>sim.people[id]).filter(p=>p?.age>=20&&p.age<=67&&!busy.has(p.id)&&p.persona?.ambition>=.65)
  .map(p=>({p,score:p.persona.ambition+(p.employer?0:.15)+roll(g.s.seed+'|desk|'+p.id)*.25}))
  .sort((a,b)=>b.score-a.score);
 const p=ranked.find(x=>canReport(g,x.p,o)&&!m.past.some(y=>y.released&&y.org===q.org&&y.person===x.p.id&&day-y.closed<7))?.p;
 if(!p)return;
 const decision=day+2;
 m.pending.push({...q,person:p.id,by:p.full,decision});
 marketNotice(g,q,'Monitoring proposal',p.full+' submitted a proposal to '+q.name+'. Other providers can sign before '+fmt(decision*DAY).long+'.');
}
// Do not expose the rival's payment history, mail or internal eligibility checks.
export function coverageMarket(g){
 const m=g.s.coverage?.market;
 return (m?.running||[]).map(c=>({org:c.org,name:c.name,by:c.by,person:c.person,end:c.end,reports:c.paid/c.fee}));
}
