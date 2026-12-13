// The town newspaper. A self-contained module: given the game state at a 5am
// paper boundary, it compiles the previous day's public events into an edition.
// Extracted from game.js as the first step of separating subsystems; it reads
// game state and the society model but owns no state of its own.

import * as C from './clock.js';

// Short section header a headline sits under, by event kind.
function headline(e) {
  if (e.kind === 'incident') return 'Crime';
  if (e.kind === 'business') return 'Business';
  if (e.kind === 'labor') return 'Jobs';
  if (e.kind === 'crypto') return 'Markets';
  if (e.kind === 'finance') return 'Money';
  return 'Town';
}

function responseTiming(delay){
 if(delay==='none')return 'No response time was recorded.';
 const n=Number(delay);
 if(n===0)return 'A response was logged in the same minute.';
 const times=[[Math.floor(n/C.DAY),'day'],[Math.floor(n% C.DAY/60),'hour'],[n%60,'minute']];
 const elapsed=times.filter(([v])=>v).map(([v,unit])=>v+' '+unit+(v===1?'':'s')).join(' ');
 return 'A response was logged '+elapsed+' later.';
}

// Commission an available local reporter for the records column. Publication
// still works under the desk byline in towns without a working reporter.
function publishTimelines(game,idx,at,items){
 const desk=game.s.investigations;
 if(!desk?.pressQueue?.length)return;
 const due=desk.pressQueue.filter(x=>x.submitted<at);
 if(!due.length)return;
 desk.pressQueue=desk.pressQueue.filter(x=>x.submitted>=at);
 const sim=game.world.sim;
 const staff=sim.order.map(id=>sim.people[id]).filter(p=>p?.role==='reporter'&&
  sim.orgs[p.employer]?.employees.includes(p.id)&&p.email&&game.personByEmail(p.email)?.personId===p.id);
 const writer=staff[idx%Math.max(1,staff.length)];
 const byline=writer?writer.full+' · '+sim.orgs[writer.employer].name:'Dispatch records desk';
 for(const r of due){
  const timing=responseTiming(r.delay);
  items.push({h:'On the record · '+r.ref,b:r.headline+' '+timing+' The records do not establish who was responsible. — '+byline});
  const c=game.s.civic?.cases?.[r.ref];
  if(c?.citation?.route==='dispatch')c.citation.edition=idx;
 }
 if(writer)game.sendEmail(writer.email,game.p.email,'In this morning’s Dispatch · '+due[0].ref,
  'I used your timeline in the records column. I left your name out and kept the attribution open. Thanks for checking the times.\n\n'+byline);
}

// Build and file the edition for paper index `idx`, returning it.
export function publishEdition(game, idx) {
  const at = idx * C.DAY + C.PAPER_MIN;
  const from = at - C.DAY;
  const sim = game.world.sim;
  const day = game.s.events.filter(e => e.pub && e.m >= from && e.m < at);
  const items = [];
  for (const e of day.sort((a, b) => b.sev - a.sev).slice(0, 5)) {
    items.push({ h: headline(e), b: e.text, ...(e.id?{eventId:e.id}:{}) });
  }
  publishTimelines(game,idx,at,items);
  const orgN = Object.keys(sim.orgs).length;
  const wealth = game.residentWealth();
  const market = wealth.count
    ? `The typical resident holds about $${wealth.median.toLocaleString()} in checking and savings (median). The average is $${wealth.mean.toLocaleString()}, with the wealthiest 10% holding ${wealth.top10Share}% of resident bank balances. ${orgN} businesses are trading across town.`
    : 'Markets quiet.';
  items.push({ h: 'Town & Money', b: market });
  if (items.length === 1) items.unshift({ h: 'A quiet night in ' + sim.town, b: `No incidents reported to the ${sim.town} desk overnight.` });
  const ed = { idx, date: C.fmt(at).long, town: sim.town, items, read: false };
  game.s.news.unshift(ed);
  if (game.s.news.length > 10) game.s.news.length = 10;
  game.onMessage(`\n~ The ${sim.town} Dispatch is out (${C.fmt(at).date}). Read it: "news".`, 'accent');
  return ed;
}
