// Builds the internet from the society model (sim.js). Every machine traces
// back to a real person or organization: a workstation belongs to an employee
// and holds that employee's files; a home PC belongs to a household member; the
// bank's server lists the accounts of people who actually bank there. Passwords
// on a machine are that person's real password, so cracking one on their home PC
// may unlock their work login or email because careless people reuse them.
//
// Reachability is a subset of the model: not every one of the ~150 people has an
// online box, but everyone who does is consistent everywhere they appear.

import { dir, file, put, mkdirp, getNode } from './fs.js';
import { fakeHash, RNG } from './rng.js';
import { makePassword, roleLabel } from './sim.js';
import { organizationTemplate } from './organizations.js';
import * as D from './data.js';
import { ensureNpcEnvironment } from './npc-devices.js';
import { initDeviceSoftware } from './software-state.js';

// Native Prestige executables are inert data, never host binaries or scripts.
export const INTRO_TOOLS=Object.freeze(['scan','nmap','linklab']);
export const TEXT_TOOLS=Object.freeze(['sort','uniq','wc']);
export const DISK_TOOLS=Object.freeze(['du','tree','file','diff']);
export const SHELL_TOOLS=Object.freeze(['cut','nl','edit','free','top']);
export const BIN=Object.freeze([...SHELL_TOOLS,...DISK_TOOLS,...TEXT_TOOLS,'ls','cat','rm','mv','cp','mkdir','touch','whoami','ifconfig','nmap','ping','whois','ssh','scan','exploit','decipher','cypher','passwd','get','arp','linklab','stat','head','tail','grep','find','hostname','id','uname','ps','upload','wipelog']);
export const nativePayload=name=>'PRESTIGE-NATIVE/1:'+name;
export function nativeInstalled(fs,name,user='root'){
 const n=getNode(fs,'/bin/'+name);
 return BIN.includes(name)&&n?.t==='f'&&n.x===true&&(n.p||n.o===user||user==='root')&&n.c===nativePayload(name);
}
export function nativeAttachment(name){return {name,content:nativePayload(name),executable:true};}
export function restoreNative(fs,minute,includeIntro=false){
 let count=0;const bin=getNode(fs,'/bin');
 if(bin&&bin.t!=='d')return null;
 for(const name of BIN){
  if(!includeIntro&&INTRO_TOOLS.includes(name))continue;
  const n=getNode(fs,'/bin/'+name);
  if(n?.t==='d')continue;
  if(!nativeInstalled(fs,name)){put(fs,'/bin/'+name,file(nativePayload(name),'root',true,true),minute);count++;}
 }return count;
}

const cap = s => s[0].toUpperCase() + s.slice(1);
const ROOT_STRENGTH = [1, 1, 2, 4, 6, 8]; // by security level 0..5

export function publicIP(r, used) {
  let ip;
  do {
    let a = r.int(11, 223);
    if (a === 127 || a === 192 || a === 172 || a === 100) a += 1;
    ip = `${a}.${r.int(0, 255)}.${r.int(0, 255)}.${r.int(1, 254)}`;
  } while (used.has(ip) || ip === '198.51.100.73'); // reserved fictional Relay address
  used.add(ip);
  return ip;
}

// Older versions carry more holes; higher security skews newer.
export function pickVersion(r, sec) {
  const max = D.LIB_VERSIONS.length - 1;
  const bias = Math.min(max, Math.floor(r.next() * r.next() * (max + 1)) + (sec - 1));
  return D.LIB_VERSIONS[Math.min(max, bias)];
}

function reg(sim, p) { sim.pw[fakeHash(p.pw)] = { pw: p.pw, s: p.s }; return p.pw; }
function rootPw(sim, r, sec) { return reg(sim, makePassword(r, ROOT_STRENGTH[sec] ?? 2)); }

export function baseFS(m) {
  const root = dir();
  mkdirp(root, '/bin');
  for (const b of BIN) put(root, '/bin/' + b, file(nativePayload(b), 'root', true, true));
  put(root, '/etc/hostname', file(m.host));
  put(root, '/etc/passwd', file(m.users.map(u => `${u}:${fakeHash(m.pw[u])}`).join('\n'), 'root', false));
  mkdirp(root, '/lib');
  for (const s of m.services) put(root, '/lib/' + s.lib, file(`library ${s.lib}\nversion ${s.ver}`));
  if (m.isRouter) put(root, '/lib/' + D.ROUTER_LIB, file(`library ${D.ROUTER_LIB}\nversion ${m.routerVer}`));
  else put(root, '/lib/' + D.KERNEL_LIB, file(`library ${D.KERNEL_LIB}\nversion ${m.kernelVer}`));
  put(root, '/var/system.log', file('', 'root', true));
  mkdirp(root, '/root', 'root', false);
  mkdirp(root, '/home');
  mkdirp(root, '/home/guest', 'guest', true);
  for (const u of m.users) {
    if (u === 'root' || u === 'guest') continue;
    mkdirp(root, `/home/${u}/Desktop`, u, false);
    root.c.home.c[u].p = false;
  }
  initDeviceSoftware(m,root);
  return root;
}

// Pick n services from a pool, versioned by security level.
function services(r, pool, n, sec) {
  return r.shuffle(pool).slice(0, n).map(name => {
    const s = D.SERVICES[name];
    return { name, port: s.port, lib: s.lib, ver: pickVersion(r, sec) };
  });
}

function router(sim, r, net) {
  const m = {
    lan: net.lanBase + '.1', isRouter: true, host: `${net.slug}-gw`,
    users: ['root'], pw: { root: rootPw(sim, r, net.sec) }, services: [],
    routerVer: pickVersion(r, net.sec), kernelVer: null, active: true,
    personId: null, orgId: net.orgId || null, role: 'router',
  };
  m.fs = baseFS(m);
  return m;
}

function workstation(sim, r, net, lanN, person, pw, role, servicePool) {
  const login = person.login;
  const m = {
    lan: `${net.lanBase}.${lanN}`, isRouter: false,
    host: `${login}-${role === 'server' ? 'srv' : 'pc'}`,
    users: ['root', login], pw: { root: rootPw(sim, r, net.sec), [login]: pw },
    services: services(r, servicePool, r.int(1, net.sec >= 3 ? 3 : 2), net.sec),
    routerVer: null, kernelVer: pickVersion(r, net.sec), active: r.chance(0.5),
    personId: person.id, orgId: net.orgId || null, role,
  };
  m.fs = baseFS(m);
  return m;
}

// Spread forwards across the LAN so each exposed port points at one machine.
function forward(r, net, biz) {
  const lan = net.machines.filter(m => !m.isRouter);
  for (const m of lan) for (const s of m.services) {
    if (!net.fwd[s.port] && r.chance(biz ? 0.8 : 0.6)) net.fwd[s.port] = m.lan;
  }
  if (!Object.keys(net.fwd).length && lan.length && lan[0].services.length) {
    net.fwd[lan[0].services[0].port] = lan[0].lan;
  }
}

// ---- file content from the model ----
function homeFiles(sim, r, m, p) {
  const h = `/home/${p.login}`;
  const org = p.employer ? sim.orgs[p.employer] : null;
  put(m.fs, `${h}/Desktop/notes.txt`, file(r.pick([
    `todo:\n- ${r.pick(['renew the car insurance', 'call the dentist', 'fix the back gate', 'book flights'])}\n- ${org ? `email ${roleLabel(org.adminRole)} about the vpn` : 'cancel the gym'}`,
    `${p.full}\n${org ? org.name + ' - ' + roleLabel(p.role) : 'between jobs'}\nphone ${r.int(200, 989)}-${r.int(1000, 9999)}`,
    `shopping:\n- ${r.pick(['milk', 'coffee', 'dog food'])}\n- ${r.pick(['batteries', 'light bulbs', 'tape'])}`,
  ]), p.login, false));
  // The reuse leak: a careless person keeps their password in a text file.
  if (r.chance(p.notesProb)) {
    put(m.fs, `${h}/passwords.txt`, file(`${p.email}\n${p.homePw}\n${p.employer ? `work: ${p.workPw}` : ''}`.trim(), p.login, false));
  }
  if (p.bank) {
    put(m.fs, `${h}/bank.txt`, file(`${sim.orgs[p.bank].name}\n${p.acct}\nbalance: $${p.balance.toLocaleString()}`, p.login, false));
  }
}

function workFiles(sim, r, m, p, org) {
  const h = `/home/${p.login}`;
  put(m.fs, `${h}/Desktop/notes.txt`, file(`${org.name} - ${roleLabel(p.role)}\n- ${r.pick(['status meeting 9am', 'quarterly review due', 'cover the front desk thu', 'inventory count'])}\n- badge #${r.int(1000, 9999)}`, p.login, false));
  if (/account|teller|loan|clerk|office/.test(p.role)) {
    put(m.fs, `${h}/ledger.txt`, file(Array.from({ length: r.int(3, 6) }, () =>
      `INV-${r.int(1000, 9999)}  $${r.int(200, 9000)}  ${r.pick(['paid', 'due', 'overdue'])}`).join('\n'), p.login, false));
  }
}

// The admin's box carries other employees' credentials: a juicy pivot.
function adminFiles(sim, r, m, org) {
  const creds = org.employees.slice(0, 5).map(id => {
    const e = sim.people[id];
    return `${e.login}  ${roleLabel(e.role)}  ${e.workPw}`;
  }).join('\n');
  put(m.fs, `/root/credentials.txt`, file(`${org.name} staff logins\n${creds}`, 'root', false));
}

function serverDB(sim, r, m, org) {
  if (org.ledger) {
    const holders = Object.values(sim.people).filter(p => p.bank === org.id).slice(0, 16);
    put(m.fs, '/srv/ledger/accounts.db', file(holders.map(p =>
      `${p.acct}  ${cap(p.last)}  $${p.balance.toLocaleString()}`).join('\n') || '(no accounts)', 'root', false));
  }
  if (org.grades) {
    const students = sim.order.map(id => sim.people[id]).filter(p => p.age <= 24).slice(0, 14);
    // Preserve the old generator's RNG draw budget, but do not invent grades.
    for(const p of students)r.pick(['A', 'A-', 'B+', 'B', 'C', 'D', 'F']);
    put(m.fs, '/srv/db/grades.db', file('Student assessments are filed in /srv/records/education/. No grades are assigned before an assessment.', 'root', false));
  }
  if (org.customers) {
    const clients = sim.order.map(id => sim.people[id]).filter(() => r.chance(0.12)).slice(0, 14);
    put(m.fs, '/srv/data/clients.db', file(clients.map(p =>
      `${p.full},${p.acct || 'C' + r.int(1000, 9999)},${p.employer ? sim.orgs[p.employer].name : 'n/a'}`).join('\n') || '(empty)', 'root', false));
  }
}

// Bring a newly founded organization online: build its network and register it.
export function addOrgNetwork(world, sim, org, seed) {
  const used = new Set(Object.keys(world.nets));
  const r = new RNG(`found:${seed}:${org.id}`);
  const net = orgNet(sim, r, org, used);
  for(const m of net.machines)ensureNpcEnvironment(seed,net,m,sim.people[m.personId]);
  world.nets[net.ip] = net;
  if (net.domain) world.domains[net.domain] = net.ip;
  return net;
}

// ---- organization network ----
function orgNet(sim, r, org, used) {
  const template=organizationTemplate(org);
  const ip = publicIP(r, used);
  const type = org.kind === 'bank' ? 'bank' : org.kind === 'school' ? 'university' : 'business';
  const admin = org.adminId ? sim.people[org.adminId] : null;
  const net = {
    ip, type, orgId: org.id, name: org.name, domain: org.domain, sec: org.sec,
    slug: org.domain.split('.')[0].slice(0, 12),
    lanBase: r.pick(['10.0.0', '10.0.1', '192.168.10', '172.16.4']),
    admin: { name: admin ? admin.full : 'IT', email: admin ? admin.email : `it@${org.domain}` },
    label: org.label, machines: [], fwd: {}, player: false,
  };
  org.ip = ip;
  net.machines.push(router(sim, r, net));
  // Notable employees get workstations: admin first, then a sample.
  const roster = org.employees.slice();
  const ordered = [];
  if (org.adminId) ordered.push(org.adminId);
  for (const id of r.shuffle(roster)) if (!ordered.includes(id) && ordered.length < template.devices.staffLimit) ordered.push(id);
  const bizPool = template.devices.staffServices;
  let lanN = 2;
  for (const id of ordered) {
    const p = sim.people[id];
    p.workIp = ip;
    const ws = workstation(sim, r, net, lanN++, p, p.workPw, 'staff', bizPool);
    workFiles(sim, r, ws, p, org);
    if (id === org.adminId) adminFiles(sim, r, ws, org);
    net.machines.push(ws);
  }
  // A server for orgs that keep records (needs at least one employee to own it).
  const keeper = admin || (org.employees.length ? sim.people[org.employees[0]] : null);
  if (template.devices.recordServer && keeper) {
    const srv = workstation(sim, r, net, lanN++, keeper, keeper.workPw, 'server', template.devices.recordServices);
    srv.host = `${net.slug}-db`;
    serverDB(sim, r, srv, org);
    net.machines.push(srv);
  }
  forward(r, net, true);
  return net;
}

// ---- home network ----
function homeNet(sim, r, hh, used) {
  const adults = hh.members.map(id => sim.people[id]).filter(p => p.age >= 18);
  if (!adults.length) return null;
  const ip = publicIP(r, used);
  const sec = r.int(1, 2);
  const net = {
    ip, type: 'home', householdId: hh.id, name: `${cap(hh.surname)} residence`, domain: null, sec,
    slug: hh.surname.slice(0, 10),
    lanBase: r.pick(['192.168.0', '192.168.1', '192.168.2']),
    admin: { name: adults[0].full, email: adults[0].email },
    label: 'Home', machines: [], fwd: {}, player: false,
  };
  hh.ip = ip;
  net.machines.push(router(sim, r, net));
  let lanN = 2;
  // One or two home devices, owned by household adults.
  const owners = r.shuffle(adults).slice(0, r.int(1, Math.min(2, adults.length)));
  for (const p of owners) {
    p.homeIp = ip;
    const pc = workstation(sim, r, net, lanN++, p, p.homePw, 'home', ['ssh', 'ftp', 'http']);
    homeFiles(sim, r, pc, p);
    net.machines.push(pc);
  }
  forward(r, net, false);
  return net;
}

// ---- entry point ----
export function buildNetworks(sim, seed, r) {
  const nets = {}, domains = {};
  const used = new Set();
  for (const org of Object.values(sim.orgs)) {
    const net = orgNet(sim, r, org, used);
    nets[net.ip] = net;
    domains[org.domain] = net.ip;
  }
  for (const hh of Object.values(sim.households)) {
    const net = homeNet(sim, r, hh, used);
    if (net) nets[net.ip] = net;
  }
  return { nets, domains, used };
}
