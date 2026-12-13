// Bounded private resident experience; no global RNG, public data or hidden target access.
import { DAY } from './clock.js';
const EVENT_CAP=24, VENDOR_CAP=12, RETENTION=60*DAY, PREFERENCE_TTL=30*DAY, RETRY_TTL=14*DAY;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function state(p){return p.experience??={events:[],vendors:[],observed:null};}
function event(p,minute,kind,detail=null){
 if(!Number.isFinite(minute))return;
 const s=state(p);
 s.events=s.events.filter(e=>e.minute>=minute-RETENTION);
 s.events.push({minute,kind,detail});
 if(s.events.length>EVENT_CAP)s.events.splice(0,s.events.length-EVENT_CAP);
}
// Compare actual observations, never invent experiences on first observation.
export function observeExperience(p,minute,stress){
 const s=state(p),before=s.observed;
 const now={employer:p.employer||null,salary:Number.isFinite(p.salary)?p.salary:0,strained:before?.strained?stress>.45:stress>=.7};
 if(before){
  if(before.employer!==now.employer){
   event(p,minute,now.employer?(before.employer?'changedJob':'foundJob'):'lostJob');
  }else if(now.employer&&now.salary>before.salary)event(p,minute,'raise');
  if(before.strained!==now.strained)event(p,minute,now.strained?'financialStrain':'financialRecovery');
 }
 s.observed=now;
}
export function rememberDecision(p,result){
 if(!result?.action||!['applied','blocked'].includes(result.outcome))return;
 event(p,result.minute,result.outcome==='applied'?'actionApplied':'actionBlocked',result.action);
}
// Keep player-related experience private and bounded. No case, employer,
// referral or financial details go into a writing prompt.
export function rememberIntroduction(p,minute,kind){
 if(!['openingReceived','placement','checkingIn','introduced','closedLead'].includes(kind))return;
 event(p,minute,kind);
 if(kind==='openingReceived'||kind==='checkingIn')p.correspondenceUntil=minute+DAY;
 else delete p.correspondenceUntil;
}
export function rememberAchievement(p,kind,minute){
 if(['save','payoff','employment','promotion','contact','upgradeCondition','upgradeRam'].includes(kind))event(p,minute,'achievement',kind);
}
export function experienceUtility(p,id,utility,minute){
 if(!(utility>0))return utility;
 // Essential withdrawals remain unaffected. Only recent failed repeat attempts
 // are penalized; eligibility and the original decision threshold still apply.
 if(!['borrow','contact','changeJob','findJob','upgradeHardware'].includes(id))return utility;
 const latest=p.experience?.events?.findLast(e=>e.detail===id&&['actionBlocked','actionApplied'].includes(e.kind)&&e.minute<=minute);
 if(latest?.kind!=='actionBlocked')return utility;
 const decay=clamp(1-(minute-latest.minute)/RETRY_TTL,0,1);
 return Math.max(0,utility-.08*decay);
}
export function rememberPurchase(p,org,satisfaction,minute,tx,switched=false){
 if(!p?.id||!org?.id||!tx?.id||!Number.isFinite(satisfaction)||!Number.isFinite(minute))return;
 if(['clinic','law','bank'].includes(org.kind))return;
 const s=state(p);
 if(tx.src===p.accChk&&tx.dst===org.accOp&&Number.isSafeInteger(tx.amount)&&tx.amount>0){
   s.lastPurchase={minute,merchant:org.name,amount:tx.amount,item:String(tx.desc||'').replace(/^Purchase: /,'').slice(0,80)};
 }
 s.vendors=s.vendors.filter(v=>v.minute>=minute-PREFERENCE_TTL);
 const i=s.vendors.findIndex(v=>v.org===org.id),old=i>=0?s.vendors.splice(i,1)[0]:null;
 const sat=clamp(satisfaction,0,1);
 // Recency-weighted satisfaction, bounded count and least-recent eviction.
 const score=old?old.score*.65+sat*.35:sat;
 const v={org:org.id,score,count:Math.min(255,(old?.count||0)+1),minute};
 // A good substitute can become a habit. A later poor purchase breaks it.
 if(switched&&sat>=.6)v.discovered=minute;
 else if(sat>=.4&&old?.discovered!=null&&minute-old.discovered<PREFERENCE_TTL)v.discovered=old.discovered;
 s.vendors.push(v);
 if(s.vendors.length>VENDOR_CAP)s.vendors.splice(0,s.vendors.length-VENDOR_CAP);
}
export function vendorAffinity(p,org,minute){
 const v=p.experience?.vendors?.find(x=>x.org===org.id);
 if(!v||v.minute>minute)return 1;
 const decay=clamp(1-(minute-v.minute)/PREFERENCE_TTL,0,1);
 const loyalty=v.discovered!=null&&minute>=v.discovered ? .16*clamp(1-(minute-v.discovered)/PREFERENCE_TTL,0,1):0;
 return 1+(clamp(v.score,0,1)-.5)*.24*decay+loyalty;
}
const notes={openingReceived:'Read the job listing and decide whether to apply.',placement:'Settle in and thank the person who sent the listing.',checkingIn:'Reply to a personal message.',introduced:'I put in a good word for someone.',closedLead:'Let someone know how things turned out.',lostJob:'Adjust plans following the loss of my job.',foundJob:'Settle into the new position.',changedJob:'Get organized after changing jobs.',raise:'Revisit my budget following the pay increase.',financialStrain:'Review expenses after a difficult financial period.',financialRecovery:'Keep the budget on track after recent financial strain.'};
const achievements={save:'Reached my savings target.',payoff:'Finished paying off outstanding loans.',employment:'Found employment.',promotion:'Reached my salary target.',contact:'Caught up with existing contacts.',upgradeCondition:'Improved my home computer reliability.',upgradeRam:'Reached my computer memory target.'};
export function recentExperienceNote(p,minute){
 const e=p.experience?.events?.findLast(x=>x.minute<=minute&&x.minute>=minute-RETENTION&&(Object.hasOwn(notes,x.kind)||x.kind==='achievement'));
 if(!e)return null;
 return e.kind==='achievement'?achievements[e.detail]||null:notes[e.kind];
}
