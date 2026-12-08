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
  const orgN = Object.keys(sim.orgs).length;
  const wealth = game.residentWealth();
  const market = wealth.count
    ? `The typical resident holds about $${wealth.median.toLocaleString()} in checking and savings (median). The average is $${wealth.mean.toLocaleString()}, with the wealthiest 10% holding ${wealth.top10Share}% of resident bank balances. ${orgN} businesses are trading across town.`
    : 'Markets quiet.';
  items.push({ h: 'Town & Money', b: market });
  if (day.length === 0) items.unshift({ h: 'A quiet night in ' + sim.town, b: `No incidents reported to the ${sim.town} desk overnight.` });
  const ed = { idx, date: C.fmt(at).long, town: sim.town, items, read: false };
  game.s.news.unshift(ed);
  if (game.s.news.length > 10) game.s.news.length = 10;
  game.onMessage(`\n~ The ${sim.town} Dispatch is out (${C.fmt(at).date}). Read it: "news".`, 'accent');
  return ed;
}
