import { reconcileNpcPackages,clearResidentSoftware } from './software.js';
// The labour market and social graph: hiring, layoffs, poaching, raises, and
// relationships forming/fading — plus keeping each org's workstations, accounts
// and files in step with who actually works there. Mixed onto Game.prototype.

import { fakeHash } from './rng.js';
import { getNode, put, file, mkdirp, updateContent, markModified } from './fs.js';
import { payFor, roleLabel } from './sim.js';
import { relationshipStep } from './relationships.js';
import { recordEmploymentFact,resolveWorldIdentity } from './world-events.js';
import {publishInstitutionRecord} from './institution-records.js';
import {educationHiringPreference} from './education.js';

export const societyMethods = {

  // The town's labour market and social graph drift each day: people are hired,
  // laid off, poached and given raises, and acquaintances form and fade. This
  // keeps emergent contracts fresh (new rivalries, new ties) without rebuilding
  // the network — a workstation stays put; only the model's who-works-where moves.
  // Reusable employment operations (used by both the daily labour market and
  // NPC decisions, so who-works-where, desks, accounts, files and admin never
  // drift out of sync).
  reassignOrgAdmin(org) {
    const sim = this.world.sim;
    if (org.adminId && org.employees.includes(org.adminId)) return;
    org.adminId = org.employees[0] || null;
    const net = this.netOfOrg(org.id);
    if (net) {
      const a = org.adminId ? sim.people[org.adminId] : null;
      net.admin = { name: a ? a.full : 'IT', email: a ? a.email : `it@${org.domain}` };
    }
  },
  employPerson(person, org, r, preferredRole=null) {
    // Hiring and departure are the authoritative employment mutation boundary.
    // Transfers use the existing depart-then-hire sequence.
    if(!person||!org||person.employer!=null||org.employees.includes(person.id)||
       resolveWorldIdentity(this,{type:'person',id:person.id})!==person||
       resolveWorldIdentity(this,{type:'org',id:org.id})!==org)return false;
    const selected = preferredRole&&Object.hasOwn(org.roles||{},preferredRole)?preferredRole:r.pick(Object.keys(org.roles || { staff: 1 }));
    const {role,qualification}=educationHiringPreference(this,person,org,selected);
    person.employer = org.id; person.role = role;delete person.jobSearchUntil;
    person.salary = Math.round((payFor(role) * r.int(85, 120) / 100) / 500) * 500;
    if (!person.workPw) { person.workPw = person.homePw; person.workPwS = person.homePwS; }
    if (!org.employees.includes(person.id)) org.employees.push(person.id);
    this.reconcileOrg(org); // give them a desk if one's free
    const fact=recordEmploymentFact(this,person,org,'started',null,qualification);
    if(fact)publishInstitutionRecord(this,org,'employment',person.id,fact.id);
    return true;
  },
  unemployPerson(person) {
    if(!person||resolveWorldIdentity(this,{type:'person',id:person.id})!==person||person.employer==null)return false;
    const org = this.world.sim.orgs[person.employer];
    const previous={org:person.employer,role:person.role,salary:person.salary};
    person.employer = null; person.role = null; person.salary = 0;
    if (org) { org.employees = org.employees.filter(e => e !== person.id); this.reassignOrgAdmin(org); this.reconcileOrg(org); const fact=recordEmploymentFact(this,person,org,'ended',previous);if(fact)publishInstitutionRecord(this,org,'employment',person.id,fact.id); }
    return true;
  },

  socialStep(r) {
    const sim = this.world.sim;
    const orgs = Object.values(sim.orgs);
    const working = sim.order.map(id => sim.people[id]).filter(p => p.age >= 20 && p.age <= 67);
    const unemployed = working.filter(p => !p.employer&&(p.jobSearchUntil||0)<=this.s.clock.min);
    const employed = working.filter(p => p.employer);

    // Hiring: thriving/under-staffed firms pick up people looking for work.
    const hires=r.int(0,Math.max(2,Math.round(2*working.length/120)));
    for (let i = 0; i < hires && unemployed.length; i++) {
      const org = r.pick(orgs);
      if (org.employees.length >= org.sizeTarget * 1.5) continue;
      if ((org.cash || 0) < 0 && !r.chance(0.2)) continue; // broke firms rarely hire
      const person = unemployed.splice(r.int(0, unemployed.length - 1), 1)[0];
      this.employPerson(person, org, r);
      if (r.chance(0.25)) this.recordEvent('labor', 0, `${org.name} hired ${person.full} as ${person.role}.`, r.chance(0.3), { org: org.id });
    }
    // Poaching: someone moves to a different firm.
    if (employed.length && r.chance(0.5)) {
      const person = r.pick(employed);
      const dest = r.pick(orgs);
      if (dest.id !== person.employer && dest.employees.length < dest.sizeTarget * 1.5) {
        const fromName = sim.orgs[person.employer] ? sim.orgs[person.employer].name : 'their job';
        this.unemployPerson(person); this.employPerson(person, dest, r);
        if (r.chance(0.3)) this.recordEvent('labor', 0, `${person.full} left ${fromName} for ${dest.name}.`, false, { org: dest.id });
      }
    }
    // Layoffs: a firm in the red lets someone go.
    for (const org of orgs) {
      if ((org.cash || 0) >= 0 || org.employees.length <= 1 || !r.chance(0.3)) continue;
      const person = sim.people[r.pick(org.employees)];
      this.unemployPerson(person);person.jobSearchUntil=this.s.clock.min+r.int(7,21)*1440;
      this.recordEvent('labor', 1, `${org.name} laid off ${person.full}.`, true, { org: org.id });
    }
    // Occasional ordinary job transitions, with a temporary search interval.
    // Preserve owners, admins and single-person firms.
    for(const person of employed){
      const org=sim.orgs[person.employer];
      if(!org||org.employees.length<=1||org.ownerId===person.id||org.adminId===person.id||!r.chance(.003))continue;
      this.unemployPerson(person);person.jobSearchUntil=this.s.clock.min+r.int(7,21)*1440;
      if(r.chance(.2))this.recordEvent('labor',0,person.full+' is looking for a new position.',false,{org:org.id});
    }
    // Raises: slow wage drift for the employed.
    for (let i = 0; i < Math.max(3,Math.round(3*working.length/120)) && employed.length; i++) {
      const p = r.pick(employed);
      // Modest, occasional raises within the role's pay band, not endless compounding.
      if (p.employer&&r.chance(0.05) && p.salary < payFor(p.role) * 1.25) {
        const previous={org:p.employer,role:p.role,salary:p.salary};
        p.salary = Math.min(Math.round(payFor(p.role) * 1.25 / 500) * 500, Math.round((p.salary * (1 + r.next() * 0.04)) / 500) * 500);
        if(p.salary!==previous.salary){const org=sim.orgs[p.employer],fact=recordEmploymentFact(this,p,org,'salary',previous);if(fact)publishInstitutionRecord(this,org,'employment',p.id,fact.id);}
      }
    }
    // Social ties evolve from bounded contact history and shared workplaces.
    relationshipStep(this);
  },


  // ---- keeping the network in step with the society (issue 1) ----
  // A workstation belongs to the org it sits on. Its occupant (personId) must be
  // a current employee, and that employee's workIp must point back at it. When
  // employment changes we vacate desks whose occupant left and hand empty desks
  // to employees who have none — moving the account and files with them — so the
  // model, the machines, the logins and the files never contradict each other.
  netOfOrg(orgId) { return Object.values(this.world.nets).find(n => n.orgId === orgId) || null; },


  vacateWorkstation(net, m) {
    const sim = this.world.sim;
    const p = m.personId != null ? sim.people[m.personId] : null;
    if (p) {
      m.users = m.users.filter(u => u !== p.login);
      delete m.pw[p.login];
      const home = getNode(m.fs, '/home');
      if(home&&home.c[p.login]){delete home.c[p.login];markModified(home,this.clock.min);}
      if (p.workIp === net.ip) p.workIp = null;
      if(p.npcSoftwareRelease?.ip===net.ip&&p.npcSoftwareRelease.lan===m.lan)delete p.npcSoftwareRelease;
    }
    clearResidentSoftware(m);
    m.personId = null;
    const pw = getNode(m.fs, '/etc/passwd');
    if(pw)updateContent(pw,m.users.map(u=>`${u}:${fakeHash(m.pw[u])}`).join('\n'),this.clock.min);
  },


  assignWorkstation(net, m, person) {
    const sim = this.world.sim;
    if (!person.workPw) { person.workPw = person.homePw; person.workPwS = person.homePwS; }
    const login = person.login;
    if (!m.users.includes(login)) m.users.push(login);
    m.pw[login] = person.workPw;
    sim.pw[fakeHash(person.workPw)] = { pw: person.workPw, s: person.workPwS ?? 2 };
    const base = `/home/${login}`;
    if (!getNode(m.fs, base)) mkdirp(m.fs,base+'/Desktop',login,false,this.clock.min);
    const org = net.orgId ? sim.orgs[net.orgId] : null;
    put(m.fs, `${base}/Desktop/notes.txt`, file(`${person.full}\n${org ? org.name : ''} - ${roleLabel(person.role || 'staff')}`, login, false),this.clock.min);
    m.personId = person.id;
    person.workIp = net.ip;
    reconcileNpcPackages(m,person);
    const pw = getNode(m.fs, '/etc/passwd');
    if(pw)updateContent(pw,m.users.map(u=>`${u}:${fakeHash(m.pw[u])}`).join('\n'),this.clock.min);
  },


  // A contract can deliberately pin a departed employee's account. Once
  // the last contract ends, reconcile that desk before it is offered again.
  reconcileReleasedDesks(){
    const sim=this.world.sim;
    const pins=new Set(this.s.jobs.open.concat(this.s.jobs.active).map(j=>j.ip+'|'+j.lan));
    for(const net of Object.values(this.world.nets)){
      const org=sim.orgs[net.orgId];if(!org||net.player)continue;
      if(net.machines.some(m=>!m.isRouter&&m.personId!=null&&!org.employees.includes(m.personId)&&!pins.has(net.ip+'|'+m.lan)))this.reconcileOrg(org);
    }
  },

  reconcileOrg(org) {
    const net = this.netOfOrg(org.id);
    if (!net) return;
    const sim = this.world.sim;
    const current = new Set(org.employees);
    const hasJob = (m) => this.s.jobs.open.concat(this.s.jobs.active).some(j => j.ip === net.ip && j.lan === m.lan);
    // Vacate desks whose occupant no longer works here — but never one a live
    // contract depends on (that would void the contract behind the player's back).
    for (const m of net.machines) {
      if (m.isRouter || m.personId == null) continue;
      if (!current.has(m.personId) && !hasJob(m)) this.vacateWorkstation(net, m);
    }
    // Hand empty desks to employees who have none.
    const occupied = new Set(net.machines.filter(m => !m.isRouter && m.personId != null).map(m => m.personId));
    const needy = org.employees.filter(id => !occupied.has(id) && !sim.people[id].workIp);
    let ni = 0;
    for (const m of net.machines) {
      if (m.isRouter || m.webDedicated || m.personId != null || ni >= needy.length) continue;
      this.assignWorkstation(net, m, sim.people[needy[ni++]]);
    }
  }
};
