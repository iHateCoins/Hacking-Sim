// Assembles a world: first the society (sim.js), then the network built from it
// (netgen.js). Vulnerabilities are derived from (seed, library, version) so a
// library version always has the same holes, and knowledge carries between
// targets. This file also holds the address lookups and the player's own box.

import { RNG, fakeHash, hashStr } from './rng.js';
import { file, put, mkdirp } from './fs.js';
import * as D from './data.js';
import { generateSociety, relationLabel } from './sim.js';
import { buildNetworks, baseFS, publicIP } from './netgen.js';

export { relationLabel };

export function generateWorld(seed, opts = {}) {
  const sim = generateSociety(seed, opts);
  const r = new RNG('net:' + seed);
  const { nets, domains, used } = buildNetworks(sim, seed, r);
  return { seed, sim, nets, domains, used: [...used] };
}

// Give the player their own home network and box, outside the NPC economy.
export function setupPlayer(world, user) {
  const r = new RNG('player:' + world.seed);
  const used = new Set(world.used);
  const ip = publicIP(r, used);
  world.used.push(ip);
  const net = {
    ip, type: 'home', name: `${user} (you)`, domain: null, sec: 1,
    slug: 'home', lanBase: '192.168.1', player: true,
    admin: { name: user, email: `${user}@localhost` },
    label: 'Your network', machines: [], fwd: {},
  };
  const gw = {
    lan: '192.168.1.1', isRouter: true, host: 'home-gw', users: ['root'],
    pw: { root: 'toor' }, services: [], routerVer: D.LIB_VERSIONS.at(-1),
    kernelVer: null, active: true, personId: null, role: 'router',
  };
  gw.fs = baseFS(gw);
  const m = {
    lan: '192.168.1.2', isRouter: false, host: 'old-laptop', users: ['root', user],
    pw: { root: 'toor', [user]: 'toor' }, services: [],
    routerVer: null, kernelVer: D.LIB_VERSIONS.at(-1), active: true, personId: null, role: 'home',
  };
  m.fs = baseFS(m);
  net.machines.push(gw, m);
  world.nets[ip] = net;

  const h = `/home/${user}`;
  mkdirp(m.fs, h + '/Downloads', user, false);
  put(m.fs, h + '/README.txt', file(
`Welcome to Prestige OS.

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

// ---- address lookups ----
export function findNetByLan(world, net, lanIP) {
  return net.machines.find(m => m.lan === lanIP) || null;
}
export function isLan(ip) { return /^(192\.168|10\.|172\.16)/.test(ip); }
export function resolveHost(world, host) {
  if (world.nets[host]) return host;
  const d = host.toLowerCase();
  if (world.domains[d]) return world.domains[d];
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
  const count = ver==='3.1.0'&&Object.values(D.SERVICES).some(s=>s.lib===lib)?1:ver==='3.1.1'?0:Math.max(0, r.int(1, 4) - Math.floor(idx / 3));
  const out = [];
  const keys = r.shuffle(D.VULN_KEYS);
  // Independent identity stream retains the existing seeded difficulty and outcomes.
  const identity = new RNG(`vuln-identity:${seed}:${lib}:${ver}`);
  for (let i = 0; i < count; i++) {
    const total = RESULTS.reduce((s, x) => s + x.w, 0);
    let x = r.next() * total, res = RESULTS[0];
    for (const c of RESULTS) { if ((x -= c.w) < 0) { res = c; break; } }
    const reqs = [];
    if (r.chance(0.35)) reqs.push({ k: 'users', n: r.int(2, 3) });
    if (r.chance(0.3)) reqs.push({ k: 'active' });
    if (r.chance(0.2)) reqs.push({ k: 'fwd', n: r.int(1, 2) });
    r.hex(6); // preserve the original outcome RNG sequence
    out.push({ addr: '0x' + identity.hex(10).toUpperCase(), key: keys[i]+'_'+identity.hex(4), result: res.result, level: res.level, reqs });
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

export function landUser(m, level) {
  if (level === 'root') return 'root';
  if (level === 'guest') return 'guest';
  return m.users.find(u => u !== 'root') || 'guest';
}

export { hashStr };
