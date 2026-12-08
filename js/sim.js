// The society model. Generated before any network exists, so the world has a
// coherent population: real people who hold jobs at real organizations, bank at
// real banks, know each other, and reuse passwords the way real people do.
// world.js then builds every machine from this model, so the same person shows
// up consistently on their home PC, their employer's server and the bank ledger.
//
// Everything is linked by id (p#, o#, h#) and derived from the seed, so a world
// rebuilds identically. New organization kinds or roles go in data.js, not here.

import { RNG, fakeHash } from './rng.js';
import * as D from './data.js';
import {makeGamePassword,passwordStars} from './credentials.js';

const cap = s => s[0].toUpperCase() + s.slice(1);

// Pay band by role (thousands/yr). Unknown roles fall back to a middling wage.
const PAY = {
  doctor: 120, lawyer: 110, ceo: 140, principal: 95, manager: 85, 'office manager': 66,
  engineer: 95, analyst: 80, loan_officer: 72, designer: 70, editor: 70, nurse: 70,
  counselor: 60, teacher: 58, reporter: 54, technician: 54, paralegal: 50,
  dispatcher: 48, photographer: 47, admin: 60, support: 46, teller: 45, driver: 45,
  clerk: 42, receptionist: 41, stock: 35, cashier: 34, principal_: 95,
};
const payFor = role => (PAY[role] || 50) * 1000;
const roleLabel = role => role.replace(/_/g, ' ');

function orgName(r, kind) {
  if (kind === 'bank') return `${r.pick(D.BANK_A)} ${r.pick(D.BANK_B)}`;
  if (kind === 'clinic') return `${r.pick(D.ORG_A)} ${r.pick(D.CLINIC_B)}`;
  if (kind === 'school') return `${r.pick(D.SCHOOL_PRE)} ${r.pick(D.SCHOOL_SUF)}`;
  const b = D.ORG_B[kind];
  return b ? `${r.pick(D.ORG_A)} ${r.pick(b)}` : `${r.pick(D.ORG_A)} Group`;
}

// One bank can serve up to 300 residents. Keep this independent of business density.
export const RESIDENTS_PER_BANK = 300;
export function bankLimit(population) { return Math.max(1, Math.ceil(population / RESIDENTS_PER_BANK)); }

// Create an organization, register it, and return it. Used both at world
// generation and at runtime when a new business is founded. IDs come from a
// monotonic counter (S.orgSeq) so a bankrupt firm's id is never reused — past
// events that reference it stay unambiguous.
export function buildOrg(S, r, kind) {
  const def = D.ORG_KINDS[kind];
  if (S.orgSeq == null) S.orgSeq = 0;
  const id = 'o' + (S.orgSeq++);
  const name = orgName(r, kind);
  const base = name.toLowerCase().replace(/[^a-z]+/g, '');
  let domain = `${base}.${def.tld}`, n = 2;
  const taken = new Set([...Object.values(S.orgs).map(o => o.domain),...D.MAIL_PROVIDERS,'webseek.net','citydirectory.net','statusphere.net','softwaredepot.net','rebyte.market','circuitdirect.shop','hushx.market','accomplice.hidden',String(S.town).toLowerCase().replace(/[^a-z0-9]+/g,'')+'.news']);
  while (taken.has(domain)) domain = `${base}${n++}.${def.tld}`;
  const org = {
    id, kind, label: def.label, name, domain,
    sec: r.int(def.sec[0], def.sec[1]),
    sizeTarget: r.int(def.size[0], def.size[1]),
    customers: !!def.customers, ledger: !!def.ledger, grades: !!def.grades,
    roles: def.roles, adminRole: def.adminRole,
    employees: [], openings: [], adminId: null, ownerId: null, ip: null,
    cash: 3000 + r.int(0, 5000), redDays: 0,
  };
  org.openings.push(def.adminRole);
  while (org.openings.length < org.sizeTarget) org.openings.push(weightedKey(r, def.roles));
  S.orgs[id] = org;
  if (kind === 'bank') S.banks.push(id);
  return org;
}

// Build a password whose guessability matches a person's habit strength (0 weak … 8 strong).
function makePassword(r, strength) {
  // Keep the original world RNG draw budget so password tuning doesn't
  // reshuffle residents, employers, service layouts or unrelated events.
  const draws=strength<=0?1:strength<=2?2:strength<=5?3:4;
  for(let i=0;i<draws;i++)r.next();
  return makeGamePassword(new RNG('game-credential:'+(r.s>>>0)+':'+strength),strength);
}

function weightedKey(r, obj, field) {
  const entries = Object.entries(obj);
  const total = entries.reduce((s, [, v]) => s + (field ? v[field] : v), 0);
  let x = r.next() * total;
  for (const [k, v] of entries) { if ((x -= (field ? v[field] : v)) < 0) return k; }
  return entries[0][0];
}

export function generateSociety(seed, opts = {}) {
  const r = new RNG('sim:' + seed);
  const peopleN = opts.people ?? r.int(D.WORLD_SIZE.people[0], D.WORLD_SIZE.people[1]);
  const orgsN = opts.orgs ?? r.int(D.WORLD_SIZE.orgs[0], D.WORLD_SIZE.orgs[1]);
  const town = r.pick(D.TOWN_NAMES);
  const pwReg = {}; // hash -> { pw, s } for the whole world
  const register = ({ pw, s }) => { pwReg[fakeHash(pw)] = { pw, s }; return pw; };

  const S = { seed, town, people: {}, orgs: {}, households: {}, banks: [], pw: pwReg, order: [], orgSeq: 0 };
  let pid = 0, hid = 0;

  // ---- 1. organizations ----
  const kinds = Object.keys(D.ORG_KINDS).filter(k => k !== 'bank');
  // Reserve explicit bank slots; do not roll for extra banks.
  const bankN = Math.min(bankLimit(peopleN), Math.max(1, orgsN - 1));
  const plan = [...Array(bankN).fill('bank'), 'school'];
  while (plan.length < orgsN) plan.push(r.pick(kinds));
  for (const kind of r.shuffle(plan)) buildOrg(S, r, kind);

  // ---- 2. people ----
  const usedLogins = new Set(), usedFullNames=new Set(), firstCounts=new Map(), nameRng=new RNG('resident-names:'+seed);
  const loginFor = (first, last) => {
    let base = first, cand = base, n = 2;
    if (usedLogins.has(cand)) cand = first + last[0];
    while (usedLogins.has(cand)) cand = first + last[0] + n++;
    usedLogins.add(cand);
    return cand;
  };
  for (let i = 0; i < peopleN; i++) {
    const id = 'p' + pid++;
    let first=r.pick(D.FIRST_NAMES),last=r.pick(D.LAST_NAMES);
    // Prefer variety without making repeated first names impossible.
    for(let attempt=0;attempt<8&&(firstCounts.get(first)||0)>0;attempt++){
      if((firstCounts.get(first)||0)===1&&nameRng.chance(.12))break;
      first=nameRng.pick(D.FIRST_NAMES);
    }
    while(usedFullNames.has(first+' '+last))last=nameRng.pick(D.LAST_NAMES);
    usedFullNames.add(first+' '+last);firstCounts.set(first,(firstCounts.get(first)||0)+1);
    const trait = weightedKey(r, D.TRAITS, 'weight');
    const t = D.TRAITS[trait];
    const login = loginFor(first, last);
    const strength = Math.max(0, Math.min(8, t.strength + r.int(-1, 1)));
    const home = makePassword(r, strength);
    const person = {
      id, first, last, full: `${cap(first)} ${cap(last)}`, login,
      age: r.int(19, 72), trait, reuse: t.reuse, notesProb: t.notes,
      passwordPolicy:strength, securityStance:passwordStars(strength),
      homePw: register(home), homePwS: home.s,
      email: null, emailPw: null, emailPwS: 0,
      bank: null, acct: null, balance: 0,
      employer: null, role: null, salary: 0, workPw: null, workPwS: 0,
      household: null, homeIp: null, workIp: null,
      contacts: [], mail: [],
    };
    // Email: reuse the home password or a fresh one, by habit.
    const mailPw = r.chance(person.reuse) ? home : makePassword(r, strength);
    person.email = `${login}@${r.pick(D.MAIL_PROVIDERS)}`;
    person.emailPw = register(mailPw); person.emailPwS = mailPw.s;
    S.people[id] = person;
    S.order.push(id);
  }

  // ---- 3. households ----
  const singles = r.shuffle(S.order.slice());
  while (singles.length) {
    const head = S.people[singles.shift()];
    const id = 'h' + hid++;
    const surname = head.last;
    const hh = { id, surname, members: [head.id], ip: null };
    head.household = id;
    // Pull a few same-ish people into the household (partners, kids, roommates).
    const want = r.int(0, 3);
    for (let k = 0; k < want && singles.length; k++) {
      const m = S.people[singles.shift()];
      hh.members.push(m.id);
      m.household = id;
    }
    S.households[id] = hh;
  }

  // ---- 4. employment ----
  // Breadth-first: fill each org's first opening before anyone's second, so the
  // workforce spreads across organizations instead of starving the later ones.
  const eligible = r.shuffle(S.order.filter(id => S.people[id].age >= 20 && S.people[id].age <= 67));
  // A small pool is between jobs at world creation; no permanent unemployed class.
  const workers = eligible.slice(0,Math.floor(eligible.length*.95));
  for(const id of eligible.slice(workers.length))S.people[id].jobSearchUntil=r.int(5,21)*1440;
  let orgList = Object.values(S.orgs);
  const maxOpen = Math.max(0, ...orgList.map(o => o.openings.length));
  let wi = 0;
  const hire = (org, role) => {
    const person = S.people[workers[wi++]];
    person.employer = org.id;
    person.role = role;
    person.salary = Math.round((payFor(role) * r.int(85, 120) / 100) / 500) * 500;
    if (r.chance(person.reuse)) { person.workPw = person.homePw; person.workPwS = person.homePwS; }
    else { const w = makePassword(r, person.passwordPolicy??person.homePwS); person.workPw = register(w); person.workPwS = w.s; }
    org.employees.push(person.id);
    if (role === org.adminRole && !org.adminId) org.adminId = person.id;
  };
  for (let slot = 0; slot < maxOpen && wi < workers.length; slot++) {
    for (const org of orgList) {
      if (wi >= workers.length) break;
      const role = org.openings[slot];
      if (role !== undefined) hire(org, role);
    }
  }
  for (const org of orgList) if (!org.adminId && org.employees.length) org.adminId = org.employees[0];
  // Ownership is distinct from the IT admin: the owner is the proprietor (first
  // hire), the admin is whoever holds the admin-role seat. They may be the same
  // person, but ownership does not move when the admin seat is reassigned.
  for (const org of orgList) if (org.employees.length) org.ownerId = org.employees[0];

  // ---- 4b. weed out organizations that ended up with no staff ----
  for (const org of orgList) {
    if (org.employees.length) continue;
    delete S.orgs[org.id];
    const bi = S.banks.indexOf(org.id);
    if (bi >= 0) S.banks.splice(bi, 1);
  }
  orgList = Object.values(S.orgs);

  // ---- 5. bank accounts ----
  for (const id of S.order) {
    const p = S.people[id];
    if (!S.banks.length) break;
    p.bank = r.pick(S.banks);
    p.acct = 'ACC' + r.int(100000, 999999);
    const base = p.salary ? p.salary / 12 : r.int(400, 2500);
    p.balance = Math.max(0, Math.round(base * r.int(1, 36) / 100) * 10);
  }

  // ---- 6. relationships ----
  const addContact = (a, b) => { if (a !== b && !S.people[a].contacts.includes(b)) S.people[a].contacts.push(b); };
  for (const hh of Object.values(S.households)) {
    for (const a of hh.members) for (const b of hh.members) addContact(a, b);
  }
  for (const org of orgList) {
    const e = org.employees;
    for (const a of e) {
      for (const b of r.shuffle(e).slice(0, 4)) addContact(a, b);
    }
  }
  // A few cross-town friendships.
  for (const id of S.order) {
    for (let k = 0; k < r.int(0, 2); k++) { const f = r.pick(S.order); addContact(id, f); addContact(f, id); }
  }

  // ---- 7. mail ----
  for (const id of S.order) {
    const p = S.people[id];
    const n = r.int(0, 3);
    for (let k = 0; k < n && p.contacts.length; k++) {
      const other = S.people[r.pick(p.contacts)];
      p.mail.push(mailBetween(r, other, p));
    }
    // A careless person sometimes mails themselves a password reminder.
    if (r.chance(p.notesProb * 0.5)) {
      p.mail.push({ from: p.email, subj: 'don\'t forget', body: `${p.email}\n${p.homePw}` });
    }
  }

  return S;
}

function mailBetween(r, from, to) {
  const t = r.pick([
    { subj: 'this weekend?', body: `hey, still on for ${r.pick(['saturday', 'sunday', 'friday night'])}? let me know.` },
    { subj: 're: the files', body: `can you send me those ${r.pick(['Q3 numbers', 'photos', 'contracts', 'invoices'])} when you get a sec?` },
    { subj: 'wifi', body: `the new wifi password is "${r.pick(D.WORDS)}${r.int(10, 99)}" if you need it.` },
    { subj: 'that charge', body: `did you see the ${r.pick(['double charge', 'weird fee', 'late payment'])} on the account? might need to call the bank.` },
    { subj: 'lunch', body: `${r.pick(['noodles', 'the usual spot', 'tacos'])} at noon?` },
    { subj: 'heads up', body: `${r.pick(['IT is rotating passwords friday', 'new badge readers next week', 'server maintenance tonight'])}.` },
  ]);
  return { from: from.email, subj: t.subj, body: t.body };
}

// ---- lookups used by the rest of the game ----
export function personByLogin(sim, login) {
  for (const id of sim.order) if (sim.people[id].login === login) return sim.people[id];
  return null;
}
export function orgOf(sim, person) { return person.employer ? sim.orgs[person.employer] : null; }

// Relationship between two people, for contract flavour.
export function relationLabel(sim, aId, bId) {
  const a = sim.people[aId], b = sim.people[bId];
  if (!a || !b) return 'acquaintance';
  if (a.household && a.household === b.household) return a.age >= 18 && b.age >= 18 ? 'partner' : 'family';
  if (a.employer && a.employer === b.employer) return 'coworker';
  return 'acquaintance';
}

export { roleLabel, makePassword, payFor };
