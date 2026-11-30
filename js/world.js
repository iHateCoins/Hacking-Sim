// Procedural internet. A world is a set of public networks; each network has
// a router and a LAN of machines. Library vulnerabilities are derived from
// (world seed, library, version) so the same version always has the same holes,
// which means knowledge you gather carries over between targets.

import { RNG, fakeHash, hashStr } from './rng.js';
import { dir, file, put, mkdirp } from './fs.js';
import * as D from './data.js';

const BIN = ['ls','cd','cat','rm','mv','cp','mkdir','touch','pwd','whoami','ifconfig','nmap','ping','whois','ssh','scan','exploit','decipher','get','arp'];

function publicIP(r, used) {
  let ip;
  do {
    let a = r.int(11, 223);
    if (a === 127 || a === 192 || a === 172 || a === 100) a += 1;
    ip = `${a}.${r.int(0, 255)}.${r.int(0, 255)}.${r.int(1, 254)}`;
  } while (used.has(ip));
  used.add(ip);
  return ip;
}

function weightedType(r) {
  const entries = Object.entries(D.NET_TYPES);
  let total = entries.reduce((s, [, v]) => s + v.weight, 0);
  let x = r.next() * total;
  for (const [k, v] of entries) { if ((x -= v.weight) < 0) return k; }
  return 'home';
}

// Older versions weighted more heavily so the early game has targets.
function pickVersion(r, sec) {
  const max = D.LIB_VERSIONS.length - 1;
  const bias = Math.min(max, Math.floor(r.next() * r.next() * (max + 1)) + (sec - 1));
  return D.LIB_VERSIONS[Math.min(max, bias)];
}

function baseFS(m) {
  const root = dir();
  mkdirp(root, '/bin');
  for (const b of BIN) put(root, '/bin/' + b, file('ELF 64-bit executable', 'root', true, true));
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
    if (u === 'root') continue;
    mkdirp(root, `/home/${u}/Desktop`, u, false);
    root.c.home.c[u].p = false;
  }
  return root;
}

function makeMachine(r, net, lan, isRouter) {
  const users = ['root'];
  const pw = { root: r.pick(D.PASSWORDS.slice(Math.min(20, net.sec * 6))) };
  if (!isRouter) {
    const n = r.int(1, 3);
    for (let i = 0; i < n; i++) {
      const u = r.pick(D.FIRST_NAMES);
      if (!users.includes(u)) { users.push(u); pw[u] = r.pick(D.PASSWORDS); }
    }
  }
  const services = [];
  if (!isRouter) {
    const pool = r.shuffle(Object.keys(D.SERVICES));
    const count = r.int(1, net.type === 'home' ? 2 : 3);
    for (const name of pool.slice(0, count)) {
      const s = D.SERVICES[name];
      services.push({ name, port: s.port, lib: s.lib, ver: pickVersion(r, net.sec) });
    }
  }
  const m = {
    lan, isRouter,
    host: isRouter ? `${net.slug}-gw` : `${r.pick(D.HOSTNAMES)}-${r.int(10, 99)}`,
    users, pw, services,
    routerVer: isRouter ? pickVersion(r, net.sec) : null,
    kernelVer: isRouter ? null : pickVersion(r, net.sec),
    active: r.chance(0.5),
  };
  m.fs = baseFS(m);
  return m;
}

function fillFiles(r, net, m) {
  if (m.isRouter) return;
  const people = m.users.filter(u => u !== 'root');
  for (const u of people) {
    const h = `/home/${u}`;
    const full = `${u[0].toUpperCase() + u.slice(1)} ${r.pick(D.LAST_NAMES)}`;
    put(m.fs, `${h}/Desktop/notes.txt`, file(r.pick([
      `todo:\n- renew domain\n- ask IT about the slow ${r.pick(['vpn', 'printer', 'mail server'])}\n- call mom`,
      `reminder: password rotation is due. I keep forgetting.`,
      `${full}\nshift: ${r.pick(['days', 'nights', 'weekends'])}\nlocker ${r.int(100, 999)}`,
    ]), u, false));
    if (r.chance(0.35)) {
      put(m.fs, `${h}/Desktop/passwords.txt`, file(`email: ${u}@${net.domain || 'mailbox.net'}\npass: ${m.pw[u]}`, u, false));
    }
    if (r.chance(0.5)) {
      put(m.fs, `${h}/bank.txt`, file(`account holder: ${full}\nbalance: $${r.int(200, 40000)}`, u, false));
    }
  }
  if (net.type === 'business') {
    put(m.fs, `/srv/data/clients.db`, file(Array.from({ length: 6 }, () => `${r.pick(D.FIRST_NAMES)} ${r.pick(D.LAST_NAMES)},${r.int(1000, 9999)}`).join('\n'), 'root', false));
  }
  if (net.type === 'university') {
    put(m.fs, `/var/db/grades.db`, file(Array.from({ length: 8 }, () => `${r.pick(D.FIRST_NAMES)}_${r.pick(D.LAST_NAMES)}: ${r.pick(['A', 'B', 'C', 'D', 'F'])}`).join('\n'), 'root', false));
  }
  if (net.type === 'bank') {
    put(m.fs, `/srv/ledger/accounts.db`, file(Array.from({ length: 8 }, () => `ACC${r.int(100000, 999999)} ${r.pick(D.LAST_NAMES)} $${r.int(1000, 900000)}`).join('\n'), 'root', false));
  }
}

export function generateWorld(seed, netCount = 36) {
  const r = new RNG('world:' + seed);
  const used = new Set();
  const world = { seed, nets: {}, domains: {} };

  for (let i = 0; i < netCount; i++) {
    const type = i === 0 ? 'home' : weightedType(r);
    const cfg = D.NET_TYPES[type];
    const ip = publicIP(r, used);
    let name, domain = null;
    if (type === 'home') name = `${r.pick(D.FIRST_NAMES)} ${r.pick(D.LAST_NAMES)}`;
    else if (type === 'university') name = `${r.pick(D.UNI_NAMES)} University`;
    else if (type === 'bank') name = `${r.pick(D.COMPANY_A)} ${r.pick(['Bank', 'Savings', 'Trust'])}`;
    else name = `${r.pick(D.COMPANY_A)} ${r.pick(D.COMPANY_B)}`;
    if (type !== 'home') {
      domain = name.toLowerCase().replace(/[^a-z]+/g, '') + '.' + (type === 'university' ? 'edu' : r.pick(D.TLDS));
      if (world.domains[domain]) domain = r.int(2, 9) + domain;
      world.domains[domain] = ip;
    }
    const sec = r.int(cfg.sec[0], cfg.sec[1]);
    const net = {
      ip, type, name, domain, sec,
      slug: (domain || name).split('.')[0].replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10),
      lanBase: r.pick(['192.168.0', '192.168.1', '10.0.0', '172.16.4']),
      admin: { name: `${r.pick(D.FIRST_NAMES)} ${r.pick(D.LAST_NAMES)}` },
      machines: [], fwd: {},
    };
    net.admin.email = `${net.admin.name.split(' ')[0]}@${domain || 'homemail.net'}`;
    net.machines.push(makeMachine(r, net, net.lanBase + '.1', true));
    const lanCount = r.int(cfg.lan[0], cfg.lan[1]);
    for (let j = 0; j < lanCount; j++) net.machines.push(makeMachine(r, net, `${net.lanBase}.${j + 2}`, false));
    for (const m of net.machines) fillFiles(r, net, m);
    // Port forwarding: one LAN machine per port.
    for (const m of net.machines) {
      for (const s of m.services) {
        if (!net.fwd[s.port] && r.chance(type === 'home' ? 0.6 : 0.75)) net.fwd[s.port] = m.lan;
      }
    }
    world.nets[ip] = net;
  }
  return world;
}

// Turn the first network into the player's home.
export function setupPlayer(world, user) {
  const ip = Object.keys(world.nets)[0];
  const net = world.nets[ip];
  net.name = user;
  net.player = true;
  net.fwd = {};
  net.machines = net.machines.slice(0, 2);
  const m = net.machines[1];
  m.host = 'greybox';
  m.users = ['root', user];
  m.pw = { root: 'toor', [user]: 'toor' };
  m.services = [];
  m.active = true;
  m.fs = baseFS(m);
  const h = `/home/${user}`;
  mkdirp(m.fs, h + '/Downloads', user, false);
  put(m.fs, h + '/README.txt', file(
`Welcome to GreyOS.

You're on your own box. Your public IP is ${ip}.
Type "help" for every command, or "tutorial" for a walkthrough.

The short version:
  1. "jobs" lists contracts. "jobs accept 1" takes one.
  2. "nmap <ip>" shows which ports a target exposes.
  3. "scan <ip> <port>" finds memory holes in the service behind a port.
  4. "exploit <ip> <port> <address> <key>" fires one. You may get a shell.
  5. Inside a shell you can read files, "get" them, "rm" them.
  6. "exit" closes the shell. Logs remember your IP. Clean up.`, user, false));
  return { ip, net, machine: m };
}

// ---- lookups ----

export function findNetByLan(world, net, lanIP) {
  return net.machines.find(m => m.lan === lanIP) || null;
}

export function isLan(ip) { return /^(192\.168|10\.|172\.16)/.test(ip); }

export function resolveHost(world, host) {
  if (world.nets[host]) return host;
  if (world.domains[host.toLowerCase()]) return world.domains[host.toLowerCase()];
  return null;
}

// ---- vulnerabilities ----

const RESULTS = [
  { result: 'shell', level: 'root',  w: 1 },
  { result: 'shell', level: 'user',  w: 3 },
  { result: 'shell', level: 'guest', w: 3 },
  { result: 'file',  level: 'root',  w: 2 },
  { result: 'file',  level: 'user',  w: 2 },
];

export function getVulns(seed, lib, ver) {
  const r = new RNG(`vuln:${seed}:${lib}:${ver}`);
  const idx = D.LIB_VERSIONS.indexOf(ver);
  const count = Math.max(0, r.int(1, 4) - Math.floor(idx / 3));
  const out = [];
  const keys = r.shuffle(D.VULN_KEYS);
  for (let i = 0; i < count; i++) {
    const total = RESULTS.reduce((s, x) => s + x.w, 0);
    let x = r.next() * total, res = RESULTS[0];
    for (const c of RESULTS) { if ((x -= c.w) < 0) { res = c; break; } }
    const reqs = [];
    if (r.chance(0.35)) reqs.push({ k: 'users', n: r.int(2, 3) });
    if (r.chance(0.3)) reqs.push({ k: 'active' });
    if (r.chance(0.2)) reqs.push({ k: 'fwd', n: r.int(1, 2) });
    out.push({
      addr: '0x' + r.hex(6).toUpperCase(),
      key: keys[i],
      result: res.result,
      level: res.level,
      reqs,
    });
  }
  return out;
}

export function reqText(req) {
  if (req.k === 'users') return `* checking registered users equal or more than ${req.n}`;
  if (req.k === 'active') return `* checking an active user on the target`;
  if (req.k === 'fwd') return `* checking ${req.n}+ port forwards configured on the router`;
  return '* unknown';
}

export function reqMet(req, net, m) {
  if (req.k === 'users') return m.users.filter(u => u !== 'root').length >= req.n;
  if (req.k === 'active') return m.active;
  if (req.k === 'fwd') return Object.keys(net.fwd).length >= req.n;
  return false;
}

// Which user does an exploit land as?
export function landUser(m, level) {
  if (level === 'root') return 'root';
  if (level === 'guest') return 'guest';
  return m.users.find(u => u !== 'root') || 'guest';
}

export function passwordIndex(pw) {
  const i = D.PASSWORDS.indexOf(pw);
  return i < 0 ? D.PASSWORDS.length : i;
}

export { hashStr };
