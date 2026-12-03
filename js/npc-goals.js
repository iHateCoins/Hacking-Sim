// Private persistent resident objectives. Observations come from authoritative state.
// Four bounded goal slots; goals retain their targets across changing circumstances.
import { DAY } from './clock.js';
import { activePurpose } from './npc-tasks.js';
export const DOMAINS=Object.freeze(['finance','career','social','technology']);
const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
const trait=(p,k)=>clamp(p.persona?.[k]??.5);
const working=p=>p.age>=20&&p.age<=67;
const homeHardware=(g,p)=>{
 const net=g.world.nets[p.homeIp];
 if(!net||net.player)return null;
 const m=net.machines.find(m=>m.role==='home'&&m.personId===p.id&&m.users.includes(p.login));
 return m?.environment?.hardware||null;
};
function goal(kind,minute,target,base=0){
 return {kind,created:minute,target,base,progress:0,status:'active',updated:minute};
}
function finish(o,status,minute){
 o.status=status;o.updated=minute;o.finished=minute;
}
function facts(g,p){
 const h=homeHardware(g,p),need=Math.max(300,g._monthlyNeed(p)),sav=Math.max(0,g.acctBalance(p.accSav)||0);
 const loans=g.loansOf(p.id).length,stress=clamp(g._financialStress(p));
 return {h,need,sav,loans,stress,employed:!!p.employer,salary:p.salary||0,contacts:(p.contacts||[]).some(id=>!!g.world.sim.people[id]?.email)};
}
function init(p,minute,f){
 if(p.intent)return p.intent;
 const s=p.intent={priorities:{},goals:{},focus:null,updated:minute};
 const old=p.goal;
 if(old?.kind==='save'&&Number.isFinite(old.target)&&old.target>0)s.goals.finance=goal('save',minute,old.target);
 if(old?.kind==='payoff')s.goals.finance=goal('payoff',minute,0,f.loans);
 if(old?.kind==='promotion'&&Number.isFinite(old.base)&&old.base>0)s.goals.career=goal('promotion',minute,Math.ceil(old.base*1.1+1),old.base);
 return s;
}
function priorities(p,f){
 return {
  finance:clamp(.25+.65*f.stress+.15*trait(p,'frugality')+(f.loans?.12:0)),
  career:working(p)?clamp(trait(p,'ambition')*(f.employed?.35+.55*(1-clamp(p.satisfaction??.5)):1)):0,
  social:f.contacts?clamp(.15+.7*trait(p,'sociability')-.4*f.stress):0,
  technology:f.h?clamp(.15+.35*(1-clamp(f.h.condition/100))+(f.h.ram<=8?.25:0)+(/admin|engineer|developer|technician|design/i.test(p.role||'')?.2:0)-.35*f.stress):0
 };
}
function nextGoal(domain,p,f,minute){
 if(domain==='finance'){
  if(f.loans)return goal('payoff',minute,0,f.loans);
  if(f.sav<f.need*3)return goal('save',minute,Math.round(f.need*4));
 }
 if(domain==='career'&&working(p)){
  if(!f.employed)return goal('employment',minute,1);
  if(trait(p,'ambition')>=.5&&f.salary>0)return goal('promotion',minute,Math.ceil(f.salary*1.1+1),f.salary);
 }
 if(domain==='social'&&p.age>=18&&f.contacts&&trait(p,'sociability')>=.45)return goal('contact',minute,2);
 if(domain==='technology'&&p.age>=18&&f.h){
  if(f.h.condition<70)return goal('upgradeCondition',minute,80,f.h.condition);
  if(f.h.ram<=8&&/admin|engineer|developer|technician|design/i.test(p.role||''))return goal('upgradeRam',minute,16,f.h.ram);
 }
 return null;
}
function observe(o,p,f,minute){
 if(!['active','paused'].includes(o.status))return false;
 let done=false,paused=false;
 switch(o.kind){
  case 'payoff':o.progress=f.loans;done=f.loans===0;break;
  case 'save':o.progress=f.sav;done=f.sav>=o.target;paused=!done&&f.stress>.65;break;
  case 'employment':o.progress=Number(f.employed);done=f.employed;if(!working(p)&&!done){finish(o,'superseded',minute);return false;}break;
  case 'promotion':
   if(!working(p)||!f.employed){finish(o,'superseded',minute);return false;}
   o.progress=f.salary;done=f.salary>=o.target;break;
  case 'contact':done=o.progress>=o.target;paused=!done&&(!f.contacts||f.stress>.75);break;
  case 'upgradeCondition':case 'upgradeRam':
   if(!f.h){paused=true;break;}
   o.progress=o.kind==='upgradeCondition'?f.h.condition:f.h.ram;
   done=o.progress>=o.target;paused=!done&&f.stress>.5;break;
  default:finish(o,'superseded',minute);return false;
 }
 o.updated=minute;
 if(done){finish(o,'completed',minute);return true;}
 o.status=paused?'paused':'active';return false;
}
export function updateIntent(g,p,allowNew=true){
 const minute=g.clock.min,f=facts(g,p),s=init(p,minute,f);
 s.priorities=priorities(p,f);s.updated=minute;
 const completed=[];
 for(const domain of DOMAINS){
  let o=s.goals[domain];
  // A debt obligation or loss of employment can supersede a longer-term goal.
  if(allowNew&&o&&['active','paused'].includes(o.status)){
   if(domain==='finance'&&o.kind==='save'&&f.loans)finish(o,'superseded',minute);
   if(domain==='career'&&o.kind==='promotion'&&!f.employed)finish(o,'superseded',minute);
  }
  if(o&&observe(o,p,f,minute))completed.push(o.kind);
  if(allowNew&&(!o||o.status==='superseded'||(o.status==='completed'&&minute-o.finished>=7*DAY))){
   const fresh=nextGoal(domain,p,f,minute);
   if(fresh){s.goals[domain]=o=fresh;observe(o,p,f,minute);}
  }
 }
 s.focus=DOMAINS.filter(d=>s.goals[d]?.status==='active').sort((a,b)=>s.priorities[b]-s.priorities[a])[0]||null;
 // Legacy consumers retain the original goal shape. Other objectives remain in intent.
 const legacy=[s.focus,...DOMAINS].map(d=>s.goals[d]).find(o=>o&&['active','paused'].includes(o.status)&&['save','payoff','promotion'].includes(o.kind));
 p.goal=legacy?{kind:legacy.kind,...(legacy.kind==='save'?{target:legacy.target}:legacy.kind==='promotion'?{base:legacy.base}:{})}:null;
 return completed;
}
export function objectiveUtility(p,id,utility){
 if(!(utility>0)||!p.intent)return utility;
 const s=p.intent;
 const domain={save:'finance',withdraw:'finance',cutSpending:'finance',findJob:'career',changeJob:'career',contact:'social'}[id];
 if(!domain)return utility;
 const o=s.goals[domain],priority=s.priorities[domain]||0;
 const aligned=domain==='finance'?(id==='save'?o?.kind==='save'&&o.status==='active':priority>.65):
 domain==='career'?o?.status==='active'&&(id==='findJob'?o.kind==='employment':o.kind==='promotion'):o?.kind==='contact'&&o.status==='active';
 return utility+(aligned?.10*priority:0);
}
export function recordIntentOutcome(p,result){
 const o=p.intent?.goals.social;
 if(o?.status==='active'&&result?.action==='contact'&&result.outcome==='applied')o.progress=Math.min(o.target,o.progress+1);
}
export function personalPriority(p,minute=Infinity){
 const o=activePurpose(p,minute);
 if(o?.status==='active')return {
  save:'Build emergency savings toward the planned target.',
  payoff:'Review outstanding debt and scheduled payments.',
  employment:'Look for suitable employment.',
  promotion:'Review career development and advancement opportunities.',
  contact:'Make time to catch up with existing contacts.',
  upgradeCondition:'Research options for improving home computer reliability.',
  upgradeRam:'Research a home computer memory upgrade.'
 }[o.kind]||null;
 return null;
}
