// M20 purposeful activity. Read current private objectives; no new scheduling or fake visits.
import { hashStr } from './rng.js';
const PURPOSES=Object.freeze({
 save:{apps:{'Personal Planner':3,Notepad:2,Browser:2},sites:['greple.net','localpost.net']},
 payoff:{apps:{'Personal Planner':3,Notepad:2,Browser:2},sites:['greple.net']},
 employment:{apps:{Browser:4,'Personal Planner':2,Mail:2,Notepad:1},sites:['greple.net','greypages.net','localpost.net']},
 promotion:{apps:{Browser:2,'Personal Planner':2,'Developer Studio':2,Notepad:1},sites:['stackline.net','greypages.net']},
 contact:{apps:{Mail:4,Browser:2,'Personal Planner':1},sites:['consensus.net','townsquare.net']},
 upgradeCondition:{apps:{Browser:4,Notepad:2,'Personal Planner':2},sites:['rebyte.market','circuitdirect.shop','localpost.net','stackline.net']},
 upgradeRam:{apps:{Browser:4,Notepad:2,'Personal Planner':2},sites:['rebyte.market','circuitdirect.shop','localpost.net','stackline.net']}
});
const goalDomain=kind=>({save:'finance',payoff:'finance',employment:'career',promotion:'career',contact:'social',upgradeRam:'technology',upgradeCondition:'technology'})[kind];
const validGoal=o=>o?.status==='active'&&Object.hasOwn(PURPOSES,o.kind);
export function activePurpose(p,minute){
 const s=p?.intent,o=s?.goals?.[s.focus];
 if(!s||!Number.isFinite(s.updated)||s.updated>minute)return null;
 const primary=validGoal(o)?o:null;
 const other=Object.entries(s.goals||{}).filter(([d,g])=>d!==s.focus&&validGoal(g)).map(([,g])=>g);
 if(!other.length)return primary;
 if(!Number.isFinite(minute))return primary||other[0];
 // A stable minority of hourly activity slots serves secondary objectives.
 // The underlying goal focus and financial decision scores are unchanged.
 const slot=Math.floor(minute/60)+hashStr(String(p.id||p.login||'resident'))%97;
 if(!primary||slot%3===0)return other[Math.floor(slot/3)%other.length];
 return primary;
}
export function researchFor(p,o,minute){
 if(!o)return null;
 const domain=goalDomain(o.kind),s=p?.intent;
 const r=s?.researchByDomain?.[domain]||s?.research;
 if(!r||r.kind!==o.kind||r.created!==o.created||r.minute>minute||minute-r.minute>30*1440)return null;
 return r;
}
export function purposeAppBonus(name,p,staff,minute){
 if(staff)return 0;
 const o=activePurpose(p,minute);
 return o?(name==='Task Board'?2:(PURPOSES[o.kind].apps[name]||0)):0;
}
export function purposeHosts(p,minute,sim){
 const o=activePurpose(p,minute);if(!o)return [];
 const hosts=PURPOSES[o.kind].sites.slice();
 if(['save','payoff'].includes(o.kind)&&sim.orgs[p.bank]?.domain)hosts.unshift(sim.orgs[p.bank].domain);
 if(o.kind==='promotion'&&sim.orgs[p.employer]?.domain)hosts.unshift(sim.orgs[p.employer].domain);
 return [...new Set(hosts)];
}
export function rememberResearch(p,minute,host){
 const o=activePurpose(p,minute);
 if(!o||typeof host!=='string'||!host)return false;
 // Four bounded domain slots retain secondary research when focus changes.
 const domain=goalDomain(o.kind);if(!domain)return false;
 const s=p.intent,records=s.researchByDomain??={};
 const legacy=s.research,oldDomain=goalDomain(legacy?.kind);
 if(oldDomain&&!records[oldDomain])records[oldDomain]=legacy;
 const record={kind:o.kind,created:o.created,minute,host};
 records[domain]=record;s.research=record;
 return true;
}
export function researchNote(p,minute){
 const r=researchFor(p,activePurpose(p,minute),minute);
 return r?'Recently reviewed: '+r.host+'.':null;
}

export function purposeFinanceApp(p,minute,app){
 const o=activePurpose(p,minute);
 return o&&['save','payoff'].includes(o.kind)&&['Personal Planner','Task Board'].includes(app)?'Personal Budget':null;
}
export function purposeChecklist(p,minute){
 const o=activePurpose(p,minute);
 if(!o)return null;
 return ({
  save:['Review savings progress','Compare upcoming expenses','Update savings plan'],
  payoff:['Review outstanding debt','Check scheduled payments','Update repayment plan'],
  employment:['Review current opportunities','Prepare application notes','Follow up on applications'],
  promotion:['Review career goals','Prepare development notes','Research useful technical skills'],
  contact:['Review correspondence','Plan a follow-up','Catch up with existing contacts'],
  upgradeRam:['Compare memory options','Review hardware compatibility','Check purchase budget'],
  upgradeCondition:['Compare servicing options','Review computer condition','Check purchase budget']
 })[o.kind]||null;
}
