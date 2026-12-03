// M20 purposeful activity. Read current private objectives; no new scheduling or fake visits.
const PURPOSES=Object.freeze({
 save:{apps:{'Personal Planner':3,Notepad:2,Browser:2},sites:['greple.net','localpost.net']},
 payoff:{apps:{'Personal Planner':3,Notepad:2,Browser:2},sites:['greple.net']},
 employment:{apps:{Browser:4,'Personal Planner':2,Mail:2,Notepad:1},sites:['greple.net','greypages.net','localpost.net']},
 promotion:{apps:{Browser:2,'Personal Planner':2,'Developer Studio':2,Notepad:1},sites:['stackline.net','greypages.net']},
 contact:{apps:{Mail:4,Browser:2,'Personal Planner':1},sites:['consensus.net','townsquare.net']},
 upgradeCondition:{apps:{Browser:4,Notepad:2,'Personal Planner':2},sites:['rebyte.market','circuitdirect.shop','localpost.net','stackline.net']},
 upgradeRam:{apps:{Browser:4,Notepad:2,'Personal Planner':2},sites:['rebyte.market','circuitdirect.shop','localpost.net','stackline.net']}
});
export function activePurpose(p,minute){
 const s=p?.intent,o=s?.goals?.[s.focus];
 if(!o||o.status!=='active'||!Object.hasOwn(PURPOSES,o.kind)||!Number.isFinite(s.updated)||s.updated>minute)return null;
 return o;
}
export function purposeAppBonus(name,p,staff,minute){
 if(staff)return 0;
 const o=activePurpose(p,minute);
 return o?(PURPOSES[o.kind].apps[name]||0):0;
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
 // One observation per resident, tied to the actual objective instance.
 p.intent.research={kind:o.kind,created:o.created,minute,host};
 return true;
}
export function researchNote(p,minute){
 const o=activePurpose(p,minute),r=p?.intent?.research;
 if(!o||!r||r.kind!==o.kind||r.created!==o.created||r.minute>minute)return null;
 return 'Recently reviewed: '+r.host+'.';
}
