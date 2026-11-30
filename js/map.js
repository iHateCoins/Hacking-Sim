// Live world map for testing: builds the society graph from the current save and
// draws it on a canvas you can pan, zoom and tap. Same model the game runs on, so
// it shows exactly who is linked to whom right now.

import { roleLabel } from './sim.js';

const COL = { bank: '#e3b341', school: '#d2a8ff', org: '#79c0ff', home: '#7ee787', person: '#8b949e' };
const PON = '#c9d1d9';
const ECOL = { home: '#2f6b3a', work: '#2b5a86', bank: '#7a5f1e', friend: '#3a3f47' };
const ELABEL = { home: 'lives with', work: 'works at', bank: 'banks at', friend: 'knows' };
const TYPEL = { bank: 'Bank', school: 'School', org: 'Business', home: 'Household', person: 'Person' };
const cap = s => s[0].toUpperCase() + s.slice(1);

// Build nodes + edges from the society and bake a force layout (one-time cost).
export function buildWorldGraph(sim) {
  const nodes = [], index = {};
  const add = (id, type, label, size, meta) => { index[id] = nodes.length; nodes.push({ id, type, label, size, x: 0, y: 0, vx: 0, vy: 0, ...meta }); };
  for (const o of Object.values(sim.orgs)) {
    const t = o.kind === 'bank' ? 'bank' : o.kind === 'school' ? 'school' : 'org';
    add(o.id, t, o.name, 7 + Math.min(10, o.employees.length), { kind: o.label, sec: o.sec, dom: o.domain, emp: o.employees.length });
  }
  for (const h of Object.values(sim.households)) add(h.id, 'home', cap(h.surname) + ' home', 5 + h.members.length, { members: h.members.length });
  for (const id of sim.order) {
    const p = sim.people[id];
    add(p.id, 'person', p.full, 3, { role: p.role ? roleLabel(p.role) : 'unemployed', age: p.age, trait: p.trait, employer: p.employer ? sim.orgs[p.employer].name : null, bank: p.bank && sim.orgs[p.bank] ? sim.orgs[p.bank].name : null, on: !!(p.homeIp || p.workIp) });
  }
  const edges = [];
  const E = (a, b, type) => { if (index[a] != null && index[b] != null) edges.push({ s: index[a], t: index[b], type }); };
  for (const id of sim.order) {
    const p = sim.people[id];
    if (p.household) E(p.id, p.household, 'home');
    if (p.employer && sim.orgs[p.employer]) E(p.id, p.employer, 'work');
    if (p.bank && sim.orgs[p.bank]) E(p.id, p.bank, 'bank');
  }
  const seen = new Set();
  for (const id of sim.order) {
    const a = sim.people[id];
    for (const c of a.contacts) {
      const k = id < c ? id + '|' + c : c + '|' + id;
      if (seen.has(k)) continue; seen.add(k);
      const b = sim.people[c];
      if (a.household && a.household === b.household) continue;
      if (a.employer && a.employer === b.employer) continue;
      E(id, c, 'friend');
    }
  }
  layout(nodes, edges);
  const adj = nodes.map(() => []);
  for (let e = 0; e < edges.length; e++) { adj[edges[e].s].push({ n: edges[e].t, type: edges[e].type }); adj[edges[e].t].push({ n: edges[e].s, type: edges[e].type }); }
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (const n of nodes) { minx = Math.min(minx, n.x); miny = Math.min(miny, n.y); maxx = Math.max(maxx, n.x); maxy = Math.max(maxy, n.y); }
  for (const n of nodes) { n.x -= minx; n.y -= miny; delete n.vx; delete n.vy; }
  return { nodes, edges, adj, w: maxx - minx, h: maxy - miny };
}

// Deterministic-ish force layout; banking edges are display-only (they form hubs).
function layout(nodes, edges) {
  const N = nodes.length;
  let rng = 12345; const rnd = () => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng / 0x7fffffff; };
  for (const n of nodes) { n.x = (rnd() - 0.5) * 2600; n.y = (rnd() - 0.5) * 2600; }
  const K = 120, iters = 500;
  const sw = { home: 0.09, work: 0.06, bank: 0, friend: 0.006 };
  for (let it = 0; it < iters; it++) {
    const t = 1 - it / iters;
    for (let i = 0; i < N; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < N; j++) {
        const b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { dx = rnd() - 0.5; dy = rnd() - 0.5; d2 = 0.01; }
        const d = Math.sqrt(d2), f = (K * K) / d2;
        a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
      }
    }
    for (const e of edges) {
      const a = nodes[e.s], b = nodes[e.t];
      let dx = b.x - a.x, dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = (d - K) * (sw[e.type] || 0.02);
      a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
    }
    for (const n of nodes) { n.vx -= n.x * 0.0018; n.vy -= n.y * 0.0018; }
    const max = 40 * t + 4;
    for (const n of nodes) {
      n.vx *= 0.85; n.vy *= 0.85;
      const sp = Math.hypot(n.vx, n.vy); if (sp > max) { n.vx *= max / sp; n.vy *= max / sp; }
      n.x += n.vx; n.y += n.vy;
    }
  }
}

export class MapView {
  constructor(host) {
    host.classList.add('map-host');
    host.innerHTML =
      '<div class="map-meta"></div>' +
      '<div class="map-stage"><canvas></canvas><button class="map-fit">fit</button>' +
      '<div class="map-card"><button class="map-x">&times;</button><h3></h3><div class="map-sub"></div><div class="map-links"></div></div></div>' +
      '<div class="map-legend"></div>';
    this.meta = host.querySelector('.map-meta');
    this.stage = host.querySelector('.map-stage');
    this.cv = host.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.card = host.querySelector('.map-card');
    this.legend = host.querySelector('.map-legend');
    this.show = { home: true, work: true, bank: false, friend: true };
    this.scale = 1; this.ox = 0; this.oy = 0; this.focus = null; this.pts = new Map();
    this.DPR = Math.min(devicePixelRatio || 1, 2);
    this.buildLegend();
    host.querySelector('.map-fit').onclick = () => { this.closeCard(); this.fit(); };
    host.querySelector('.map-x').onclick = () => this.closeCard();
    this.bind();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.stage);
  }

  setGraph(g) {
    this.g = g;
    this.meta.textContent = `${g.nodes.filter(n => n.type === 'person').length} people · ${g.nodes.filter(n => n.type !== 'person' && n.type !== 'home').length} orgs · ${g.nodes.filter(n => n.type === 'home').length} homes · ${g.edges.length} links`;
    this.focus = null; this.closeCard();
    this.resize(); this.fit();
  }

  buildLegend() {
    const edgeKeys = [['home', 'Household'], ['work', 'Employment'], ['bank', 'Banking'], ['friend', 'Acquaintance']];
    for (const [key, label] of edgeKeys) {
      const b = document.createElement('button');
      b.className = 'map-tog' + (this.show[key] ? '' : ' off');
      b.innerHTML = `<i style="background:${ECOL[key]}"></i>${label}`;
      b.onclick = () => { this.show[key] = !this.show[key]; b.classList.toggle('off', !this.show[key]); this.draw(); };
      this.legend.append(b);
    }
    for (const [t, l] of [['bank', 'Bank'], ['school', 'School'], ['org', 'Business'], ['home', 'Home'], ['person', 'Person']]) {
      const s = document.createElement('span'); s.className = 'map-tog static';
      s.innerHTML = `<i class="sq" style="background:${COL[t]}"></i>${l}`; this.legend.append(s);
    }
  }

  resize() {
    const r = this.stage.getBoundingClientRect();
    this.Wd = r.width; this.Hd = r.height;
    this.cv.width = this.Wd * this.DPR; this.cv.height = this.Hd * this.DPR;
    this.draw();
  }
  fit() {
    if (!this.g) return;
    const pad = 36, sx = (this.Wd - pad * 2) / (this.g.w || 1), sy = (this.Hd - pad * 2) / (this.g.h || 1);
    this.scale = Math.min(sx, sy) || 1;
    this.ox = (this.Wd - this.g.w * this.scale) / 2; this.oy = (this.Hd - this.g.h * this.scale) / 2;
    this.draw();
  }
  SX(x) { return x * this.scale + this.ox; }
  SY(y) { return y * this.scale + this.oy; }

  draw() {
    if (!this.g) return;
    const { ctx } = this, { nodes, edges, adj } = this.g;
    ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);
    ctx.clearRect(0, 0, this.Wd, this.Hd);
    const near = this.focus != null ? new Set([this.focus, ...adj[this.focus].map(a => a.n)]) : null;
    ctx.lineWidth = 1;
    for (const e of edges) {
      if (!this.show[e.type]) continue;
      if (this.focus != null && !(e.s === this.focus || e.t === this.focus)) continue;
      const a = nodes[e.s], b = nodes[e.t];
      ctx.strokeStyle = ECOL[e.type];
      ctx.globalAlpha = this.focus != null ? 0.9 : (e.type === 'friend' ? 0.28 : 0.5);
      ctx.beginPath(); ctx.moveTo(this.SX(a.x), this.SY(a.y)); ctx.lineTo(this.SX(b.x), this.SY(b.y)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i], r = Math.max(2.2, n.size * this.scale * 0.5 + 1.5);
      ctx.globalAlpha = near && !near.has(i) ? 0.12 : 1;
      ctx.beginPath(); ctx.arc(this.SX(n.x), this.SY(n.y), r, 0, 7);
      ctx.fillStyle = n.type === 'person' ? (n.on ? PON : COL.person) : COL[n.type];
      ctx.fill();
      if (n.type !== 'person') { ctx.lineWidth = 1; ctx.strokeStyle = '#0c0f14'; ctx.stroke(); }
      if (i === this.focus) { ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    }
    ctx.globalAlpha = 1; ctx.textBaseline = 'middle'; ctx.font = "11px 'JetBrains Mono',ui-monospace,monospace";
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i], isNear = near && near.has(i);
      const big = (n.type !== 'person' && this.scale > 0.22) || this.scale > 0.7;
      if (this.focus != null ? !isNear : !big) continue;
      if (n.type === 'person' && !isNear && this.scale < 0.9) continue;
      const r = Math.max(2.2, n.size * this.scale * 0.5 + 1.5);
      ctx.fillStyle = this.focus != null && !isNear ? 'rgba(201,209,217,.15)' : (n.type === 'person' ? '#9aa4af' : '#d7dee6');
      ctx.fillText(n.label, this.SX(n.x) + r + 3, this.SY(n.y));
    }
  }

  bind() {
    const cv = this.cv;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pts.size === 1) { this.drag = { x: e.clientX, y: e.clientY, ox: this.ox, oy: this.oy }; this.moved = false; }
      else if (this.pts.size === 2) { const [a, b] = [...this.pts.values()]; this.pinch = { d: dist(a, b), scale: this.scale, ox: this.ox, oy: this.oy, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; this.drag = null; }
    });
    cv.addEventListener('pointermove', e => {
      if (!this.pts.has(e.pointerId)) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pts.size >= 2) {
        const [a, b] = [...this.pts.values()], nd = dist(a, b), f = nd / this.pinch.d;
        const r = cv.getBoundingClientRect(), cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
        const ns = Math.max(0.05, Math.min(4, this.pinch.scale * f));
        this.ox = cx - (cx - this.pinch.ox) * (ns / this.pinch.scale); this.oy = cy - (cy - this.pinch.oy) * (ns / this.pinch.scale);
        this.scale = ns; this.moved = true; this.draw();
      } else if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
        if (Math.hypot(dx, dy) > 4) this.moved = true;
        this.ox = this.drag.ox + dx; this.oy = this.drag.oy + dy; this.draw();
      }
    });
    const up = e => { this.pts.delete(e.pointerId); if (this.pts.size < 2) this.pinch = null; if (this.pts.size === 0) { if (this.drag && !this.moved) this.pick(e); this.drag = null; } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const r = cv.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
      const f = Math.exp(-e.deltaY * 0.0014), ns = Math.max(0.05, Math.min(4, this.scale * f));
      this.ox = cx - (cx - this.ox) * (ns / this.scale); this.oy = cy - (cy - this.oy) * (ns / this.scale); this.scale = ns; this.draw();
    }, { passive: false });
  }

  pick(e) {
    const r = this.cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = -1, bd = 1e9;
    for (let i = 0; i < this.g.nodes.length; i++) {
      const n = this.g.nodes[i], d = Math.hypot(this.SX(n.x) - mx, this.SY(n.y) - my);
      const rad = Math.max(7, n.size * this.scale * 0.5 + 7);
      if (d < rad && d < bd) { bd = d; best = i; }
    }
    if (best >= 0) this.select(best); else this.closeCard();
  }

  select(i) { this.focus = i; this.draw(); this.showCard(i); }
  center(i) { const n = this.g.nodes[i]; this.ox = this.Wd / 2 - n.x * this.scale; this.oy = this.Hd / 2 - n.y * this.scale; }

  showCard(i) {
    const n = this.g.nodes[i];
    this.card.querySelector('h3').textContent = n.label;
    const sub = [TYPEL[n.type]];
    if (n.type === 'person') { sub.push(n.role, 'age ' + n.age, n.trait, n.on ? 'online' : 'offline'); }
    else { if (n.kind) sub.push(n.kind); if (n.sec) sub.push('security ' + n.sec + '/5'); if (n.dom) sub.push(n.dom); if (n.emp != null) sub.push(n.emp + ' staff'); if (n.members != null) sub.push(n.members + ' residents'); }
    this.card.querySelector('.map-sub').textContent = sub.filter(Boolean).join(' · ');
    const box = this.card.querySelector('.map-links'); box.innerHTML = '';
    const order = { home: 0, work: 1, bank: 2, friend: 3 };
    const links = this.g.adj[i].slice().sort((a, b) => order[a.type] - order[b.type]);
    for (const a of links) {
      const o = this.g.nodes[a.n];
      const rel = n.type === 'person' ? ELABEL[a.type] : (a.type === 'work' ? 'employee' : a.type === 'home' ? 'resident' : a.type === 'bank' ? 'customer' : 'linked');
      const row = document.createElement('div'); row.className = 'map-lk';
      const rl = document.createElement('span'); rl.className = 'rel'; rl.textContent = rel;
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = o.label;
      nm.style.color = o.type === 'person' ? '#c9d1d9' : COL[o.type];
      nm.onclick = () => { this.center(a.n); this.select(a.n); };
      row.append(rl, nm); box.append(row);
    }
    if (!links.length) { const d = document.createElement('div'); d.className = 'map-sub'; d.textContent = 'No links.'; box.append(d); }
    this.card.classList.add('show');
  }
  closeCard() { this.focus = null; this.card.classList.remove('show'); this.draw(); }
}
