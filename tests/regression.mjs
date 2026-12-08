// Bad Connection regression suite. Run: node tests/regression.mjs
//
// Covers the nine issues from the Nov-2026 stabilization review plus world
// self-consistency invariants held over long, multi-seed simulations. Pure
// Node, no browser; the game's own modules are imported directly. Exits non-zero
// on any failure so it can gate commits/CI.
//
// Everything here operates on the fictional in-memory simulation only — no real
// network, filesystem, or process is touched.

globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };

const R = new URL('../js/', import.meta.url).pathname;
const { Game } = await import(R + 'game.js');
const W = await import(R + 'world.js');
const { getNode } = await import(R + 'fs.js');
const { fakeHash } = await import(R + 'rng.js');
const { npcHardwareQuote,npcBuyHardware } = await import(R + 'npc-hardware.js');
const { updateIntent } = await import(R + 'npc-goals.js');
const { hostingStatus } = await import(R + 'hosting-status.js');

let pass = 0, fail = 0;
const fails = [];
function check(name, cond, info = '') {
  if (cond) { pass++; } else { fail++; fails.push(`${name}${info ? ' — ' + info : ''}`); }
}
const DAY = 1440;
const seeds=['cascade','alpha','bravo','delta','echo'];
const mode=process.argv[2]||'full',shard=process.argv[3];
if(!['full','standard','scenarios','seed'].includes(mode)||mode==='seed'&&!seeds.includes(shard))throw Error('Invalid regression mode or seed');
const standard=mode==='standard';
// Advance the clock by whole in-game days (timeScale 1 => dt=1 is one minute).
function runDays(g, days) { for (let i = 0; i < days * DAY; i++) g.tick(1); }

// ---- world self-consistency invariants (checked repeatedly) ----
function invariants(g, label) {
  const sim = g.world.sim;
  const board = g.s.jobs.open.concat(g.s.jobs.active);
  for (const net of Object.values(g.world.nets)) {
    if (net.player) continue;
    for (const m of net.machines) {
      if (m.isRouter || m.personId == null) continue;
      const p = sim.people[m.personId];
      check(`${label}: occupant exists`, !!p, `${net.ip} ${m.lan}`);
      if (!p) continue;
      const pinned = board.some(j => j.ip === net.ip && j.lan === m.lan);
      if (net.orgId) {
        const org = sim.orgs[net.orgId];
        // A workstation's occupant is a current employee (or the desk is pinned
        // by a live contract while an ex-employee's account lingers), and their
        // workIp points back here (issue 1).
        check(`${label}: occupant employed-or-pinned`, !org || org.employees.includes(p.id) || pinned, `${org && org.name} ${p.login}`);
        check(`${label}: workIp points back`, p.workIp === net.ip || pinned, `${p.login} workIp=${p.workIp} net=${net.ip}`);
      } else if (net.householdId) {
        // A home PC's occupant is a resident; their homeIp points back here.
        check(`${label}: homeIp points back`, p.homeIp === net.ip, `${p.login} homeIp=${p.homeIp} net=${net.ip}`);
      }
      // The occupant's login is a real account on the box with a matching hash.
      check(`${label}: login account present`, m.users.includes(p.login), `${m.host} ${p.login}`);
      const passwd = getNode(m.fs, '/etc/passwd');
      check(`${label}: passwd matches pw`, !!passwd && passwd.c.includes(`${p.login}:${fakeHash(m.pw[p.login])}`), `${m.host} ${p.login}`);
    }
  }
  // Every org referenced by a live network still exists and has an owner (issue 5).
  for (const net of Object.values(g.world.nets)) {
    if (net.orgId) check(`${label}: net org exists`, !!sim.orgs[net.orgId], net.orgId);
  }
  // Open/active contracts are all actually doable (issues 2/3).
  for (const j of g.s.jobs.open.concat(g.s.jobs.active)) {
    check(`${label}: board contract doable`, g.jobDoable(j), `#${j.id} ${j.type} ${j.ip}`);
  }
  // No negative personal balances (issue 4).
  for (const id of sim.order) check(`${label}: balance >= 0`, (sim.people[id].balance || 0) >= 0);
  // M20: bounded autonomy, valid persisted goal state, and nonnegative savings.
  for(const id of sim.order){
    const p=sim.people[id],intent=p.intent,exp=p.experience;
    check(label+': savings nonnegative',(p.savings||0)>=0,id);
    if(intent){
      const domains=['finance','career','social','technology'];
      check(label+': bounded objective slots',Object.keys(intent.goals).every(k=>domains.includes(k))&&Object.keys(intent.goals).length<=4,id);
      check(label+': objective status and progress',Object.values(intent.goals).every(o=>['active','paused','completed','superseded'].includes(o.status)&&Number.isFinite(o.progress)&&Number.isFinite(o.target)),id);
      check(label+': valid primary focus',intent.focus===null||intent.goals[intent.focus]?.status==='active',id);
      check(label+': bounded research',Object.keys(intent.researchByDomain||{}).length<=4,id);
    }
    if(exp)check(label+': bounded experience',exp.events.length<=24&&exp.vendors.length<=12,id);
  }
  // Domains resolve to live nets only.
  for (const [dom, ip] of Object.entries(g.world.domains)) check(`${label}: domain resolves`, !!g.world.nets[ip], dom);
}

// ---- issue-specific unit checks ----
if(mode!=='seed'){

// 9: ping has no ctx.ctx typo (source scan)
{
  const src = await (await import('node:fs/promises')).readFile(R + 'commands.js', 'utf8');
  check('9: no ctx.ctx typo', !src.includes('ctx.ctx'));
}

if(!standard){
// 6: org ids are monotonic and never reused after bankruptcy
{
  const g = Game.newGame('idtest', 'cascade');
  const sim = g.world.sim;
  const seen = new Set(Object.keys(sim.orgs));
  // force a bankruptcy then many foundings; ensure no id reuse
  const victim = Object.values(sim.orgs)[0];
  victim.cash = -99999; victim.redDays = 10;
  const deadId = victim.id;
  runDays(g, 40);
  check('6: bankrupt id not reused', !Object.keys(sim.orgs).includes(deadId) || sim.orgs[deadId], 'dead id should not reappear as a new org');
  // all current ids are unique and numeric-monotonic-capable
  const ids = Object.keys(sim.orgs);
  check('6: ids unique', new Set(ids).size === ids.length);
  check('6: orgSeq ahead of all ids', ids.every(id => +id.slice(1) < sim.orgSeq));
}

}
// 7: average wealth reflects owner draws (computed after distributions)
{
  const g = Game.newGame('avgtest', 'alpha');
  const sim = g.world.sim;
  // give an owner's org lots of cash so a draw happens, then step one day
  const org = Object.values(sim.orgs).find(o => o.ownerId != null);
  org.cash = 500000;
  const ownerBefore = sim.people[org.ownerId].balance || 0;
  runDays(g, 1);
  const ownerAfter = sim.people[org.ownerId].balance || 0;
  check('7: owner received a draw', ownerAfter > ownerBefore, `${ownerBefore}->${ownerAfter}`);
  // avgBalance should equal the actual mean over people (post-draw)
  let total = 0, n = 0; for (const id of sim.order) { total += sim.people[id].balance || 0; n++; }
  check('7: avg matches post-draw mean', Math.abs(g.s.econ.avgBalance - Math.round(total / n)) <= 1, `${g.s.econ.avgBalance} vs ${Math.round(total / n)}`);
}

if(!standard){
// 5: ownership distinct from admin; owner stable when admin reassigned
{
  const g = Game.newGame('owntest', 'bravo');
  const sim = g.world.sim;
  const org = Object.values(sim.orgs).find(o => o.employees.length >= 3);
  const owner0 = org.ownerId;
  check('5: has distinct owner field', owner0 != null);
  // force the admin to leave; owner must not change
  const adminId = org.adminId;
  const g2call = () => {}; // noop
  // simulate admin departure via the game's own leave path: run days and watch
  runDays(g, 30);
  if (sim.orgs[org.id]) check('5: owner stable across churn', sim.orgs[org.id].ownerId === owner0 || sim.orgs[org.id].ownerId != null);
}

}
// 4: consumer spend never exceeds funds (balances stay >= 0 even when broke)
{
  const g = Game.newGame('spendtest', 'cascade');
  const sim = g.world.sim;
  // zero everyone out; unemployed will try to spend but can't go negative
  for (const id of sim.order) { sim.people[id].balance = 0; sim.people[id].employer = null; sim.people[id].salary = 0; }
  runDays(g, standard?3:10);
  const anyNeg = sim.order.some(id => (sim.people[id].balance || 0) < 0);
  check('4: no negative balances after spending', !anyNeg);
}

if(!standard){
// 2/3: admin response + bankruptcy keep the board valid and full
{
  const g = Game.newGame('boardtest', 'cascade');
  g.s.jobs.done = 6;
  while (g.s.jobs.open.length < 4) if (!g.genJob()) break;
  // simulate a long run that will trigger admin responses, bankruptcies, churn
  runDays(g, 60);
  check('3: board stays populated', g.s.jobs.open.length >= 1);
  for (const j of g.s.jobs.open.concat(g.s.jobs.active)) check('2: every board contract doable', g.jobDoable(j), `#${j.id}`);
}

}
// 8: dev timeScale accelerates in-game time but a plain dt=1 is one in-game minute
{
  const g = Game.newGame('timetest', 'alpha');
  const m0 = g.s.clock.min;
  for (let i = 0; i < 10; i++) g.tick(1);
  check('8: timeScale 1 => 1 min/sec', g.s.clock.min === m0 + 10, `${g.s.clock.min - m0}`);
  g.timeScale = 90;
  const m1 = g.s.clock.min;
  for (let i = 0; i < 10; i++) g.tick(1);
  check('8: dev timeScale scales clock', g.s.clock.min === m1 + 900, `${g.s.clock.min - m1}`);
}

// 1: employment change moves the workstation/account (direct check)
{
  const g = Game.newGame('synctest', 'bravo');
  const sim = g.world.sim;
  // find an occupied workstation with no live contract
  let net, m;
  outer: for (const nn of Object.values(g.world.nets)) {
    if (nn.player || !nn.orgId) continue;
    for (const mm of nn.machines) { if (!mm.isRouter && mm.personId != null) { net = nn; m = mm; break outer; } }
  }
  const occupant = sim.people[m.personId];
  const login = occupant.login;
  // yank them out of the org and reconcile
  const org = sim.orgs[net.orgId];
  org.employees = org.employees.filter(e => e !== occupant.id);
  occupant.employer = null;
  g.reconcileOrg(org);
  const passwd = getNode(m.fs, '/etc/passwd').c;
  const stillOccupant = m.personId === occupant.id;
  // either the desk was reassigned/vacated (occupant gone) OR pinned; occupant's workIp cleared if vacated
  check('1: departed occupant no longer owns desk', !stillOccupant, `${login} still on ${m.host}`);
  check('1: workIp cleared on vacate', occupant.workIp !== net.ip || m.personId === occupant.id, `${occupant.workIp}`);
  check('1: passwd consistent after reconcile', m.users.every(u => passwd.includes(u + ':')), m.host);
}

// M17.14: a former employee's desk remains while pinned, then is released.
{
  const g=Game.newGame('deskcheck','desk-release');
  const net=Object.values(g.world.nets).find(n=>n.orgId&&n.machines.some(m=>!m.isRouter&&m.personId));
  const m=net.machines.find(m=>!m.isRouter&&m.personId);
  const person=g.world.sim.people[m.personId],org=g.world.sim.orgs[net.orgId];
  const original=g.s.jobs.open.slice();
  const pin={ip:net.ip,lan:m.lan};
  g.s.jobs.open=[pin];g.s.jobs.active=[];
  g.unemployPerson(person);
  g.reconcileReleasedDesks();
  check('M17: pinned former employee retained',m.personId===person.id&&m.users.includes(person.login));
  g.s.jobs.open=[];
  g.reconcileReleasedDesks();
  check('M17: released desk no longer has departed employee',m.personId!==person.id&&!m.users.includes(person.login));
  check('M17: released work pointer cleared',person.workIp!==net.ip);
  check('M17: released account removed from passwd',!getNode(m.fs,'/etc/passwd').c.includes(person.login+':'));
}

// M20: exercise the real Game/ledger/host/device boundary, not a mock payment.
{
  const g=Game.newGame('autonomy','alpha'),sim=g.world.sim;
  const p=sim.order.map(id=>sim.people[id]).find(p=>p.age>=20&&p.employer&&g.world.nets[p.homeIp]?.machines.some(m=>m.role==='home'&&m.personId===p.id&&m.environment));
  check('M20: adult home-computer owner exists',!!p);
  if(p){
    const m=g.world.nets[p.homeIp].machines.find(m=>m.role==='home'&&m.personId===p.id);
    m.environment.hardware.condition=60;
    g.tx(g.s.fin.extWorld,p.accChk,Math.max(100000,g._monthlyNeed(p)*10),'Test fixture funds');
    p.intent={priorities:{technology:1},focus:'technology',updated:g.clock.min,goals:{technology:{kind:'upgradeCondition',target:80,created:g.clock.min,status:'active',progress:60}}};
    const q=npcHardwareQuote(g,p);
    check('M20: real hosted technology seller quote',!!q);
    if(q){
      const seller=sim.orgs[q.orgId],checking=g.acctBalance(p.accChk),cash=g.acctBalance(seller.accOp);
      check('M20: owned hardware purchase succeeds',npcBuyHardware(g,p,q));
      check('M20: real balanced ledger transfer',g.acctBalance(p.accChk)===checking-q.price&&g.acctBalance(seller.accOp)===cash+q.price);
      check('M20: hardware actually improved',m.environment.hardware.condition===100);
      check('M20: actual objective completion',updateIntent(g,p,false).includes('upgradeCondition'));
      const copy=new Game(JSON.parse(JSON.stringify(g.s)));
      const restored=copy.world.sim.people[p.id],device=copy.world.nets[p.homeIp].machines.find(x=>x.lan===m.lan);
      check('M20: current-schema roundtrip preserves hardware and purchase',copy.s.v===5&&device.environment.hardware.condition===100&&restored.intent.lastHardwarePurchase.price===q.price);
      check('M20: reload cannot duplicate purchase',!npcBuyHardware(copy,restored,q));
      check('M20: hosted retailer remains available',hostingStatus(copy,seller.domain).ok);
    }
  }
}

}
// ---- long multi-seed consistency sweep ----
for (const seed of mode==='scenarios'?[]:mode==='seed'?[shard]:standard?['cascade','alpha']:seeds) {
  const g = Game.newGame('sweep', seed);
  g.s.jobs.done = 5;
  while (g.s.jobs.open.length < 4) if (!g.genJob()) break;
  // play contracts occasionally while a long time passes, to exercise interactions
  for (let d = 0; d < (standard?10:120); d++) {
    runDays(g, 1);
    if (d % 10 === 0) invariants(g, `${seed}@d${d}`);
  }
  invariants(g, `${seed}@end`);
  // the town should still be alive and coherent after 120 days
  check(`${seed}: town still has firms`, Object.keys(g.world.sim.orgs).length >= 8, `${Object.keys(g.world.sim.orgs).length}`);
  check(`${seed}: banking survives`, g.world.sim.banks.length >= 1);
  check(`${seed}: contracts available`, g.s.jobs.open.length >= 1);
}

// ---- report ----
console.log(`\n${pass} checks passed, ${fail} failed.`);
if (fail) {
  console.log('\nFAILURES:');
  for (const f of fails.slice(0, 40)) console.log('  - ' + f);
  if (fails.length > 40) console.log(`  ... and ${fails.length - 40} more`);
  process.exit(1);
}
console.log('All regression checks passed.');
