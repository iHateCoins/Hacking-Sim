// Live world map for testing: builds the society graph from the current save and
// draws it on a canvas you can pan, zoom and tap. Same model the game runs on, so
// it shows exactly who is linked to whom right now.

import { roleLabel } from './sim.js';
import { DISTRICTS, districtOf } from './living.js';

const COL = { bank: '#e3b341', school: '#d2a8ff', org: '#79c0ff', home: '#7ee787', person: '#8b949e' };
const PON = '#c9d1d9';
const ECOL = { home: '#2f6b3a', work: '#2b5a86', bank: '#7a5f1e', friend: '#3a3f47' };
const ELABEL = { home: 'lives with', work: 'works at', bank: 'banks at', friend: 'knows' };
const TYPEL = { bank: 'Bank', school: 'School', org: 'Business', home: 'Household', person: 'Person' };
const cap = s => s[0].toUpperCase() + s.slice(1);

// Build the actual society graph; grouping affects presentation, never relationships.
export function buildWorldGraph(sim) {
  const nodes = [], index = {};
  const add = (id, type, label, size, meta) => { index[id] = nodes.length; nodes.push({ id, type, label, size, x: 0, y: 0, vx: 0, vy: 0, ...meta }); };
  for (const o of Object.values(sim.orgs)) {
    const t = o.kind === 'bank' ? 'bank' : o.kind === 'school' ? 'school' : 'org';
    add(o.id, t, o.name, 7 + Math.min(10, o.employees.length), { kind: o.label || cap(o.kind), sector: o.kind, district: o.ip ? districtOf(o) : 'No network address', sec: o.sec, dom: o.domain, emp: o.employees.length });
  }
  for (const h of Object.values(sim.households)) add(h.id, 'home', cap(h.surname) + ' home', 5 + h.members.length, { members: h.members.length, district: h.ip ? districtOf(h) : 'No network address' });
  for (const id of sim.order) {
    const p = sim.people[id];
    add(p.id, 'person', p.full, 3, { role: p.role ? roleLabel(p.role) : 'unemployed', age: p.age, trait: p.trait, householdId: p.household, employerId: p.employer, employer: sim.orgs[p.employer]?.name || null, district: sim.households[p.household]?.ip ? districtOf(sim.households[p.household]) : 'No network address', bank: p.bank && sim.orgs[p.bank] ? sim.orgs[p.bank].name : null, on: !!(p.homeIp || p.workIp) });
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
    for (const c of a.contacts || []) {
      if(c===id||!sim.people[c])continue;
      const k = id < c ? id + '|' + c : c + '|' + id;
      if (seen.has(k)) continue; seen.add(k);
      const b = sim.people[c];
      if (a.household && a.household === b.household) continue;
      if (a.employer && a.employer === b.employer) continue;
      E(id, c, 'friend');
    }
  }
  const adj = nodes.map(() => []);
  for (const e of edges) { adj[e.s].push({ n:e.t,type:e.type }); adj[e.t].push({ n:e.s,type:e.type }); }
  return layoutWorldGraph({nodes,edges,adj},'district');
}

// Pack real clusters instead of pulling everyone toward shared banks. Members
// occupy concentric rings around the actual household or employer; the larger
// district/sector panels have disjoint bounds. Complexity is roughly O(N log N)
// rather than the former 500 all-pairs repulsion iterations.
export function layoutWorldGraph(g,mode='district'){
  const nodes=g.nodes,byId=new Map(nodes.map(n=>[n.id,n])),groups=new Map();
  const loc=n=>n.district||'No network address';
  const groupOf=n=>{
    if(mode==='district')return loc(n);
    if(n.type==='person'){
      const org=byId.get(n.employerId);
      return org&&org.type!=='person'&&org.type!=='home' ? 'Work · '+org.kind : 'Homes · '+loc(n);
    }
    return n.type==='home'?'Homes · '+loc(n):'Work · '+n.kind;
  };
  const clusterOf=n=>{
    if(n.type!=='person')return n.id;
    const anchor=byId.get(mode==='work'?n.employerId:n.householdId);
    if(anchor&&groupOf(anchor)===groupOf(n))return anchor.id;
    const home=byId.get(n.householdId);
    if(home&&groupOf(home)===groupOf(n))return home.id;
    return 'independent:'+n.id;
  };
  for(const n of nodes){
    n.group=groupOf(n);n.cluster=clusterOf(n);
    if(!groups.has(n.group))groups.set(n.group,new Map());
    const clusters=groups.get(n.group);
    if(!clusters.has(n.cluster))clusters.set(n.cluster,[]);
    clusters.get(n.cluster).push(n);
  }
  const order=(a,b)=>a.localeCompare(b,'en',{numeric:true});
  const panels=[];
  for(const [name,clusters] of groups){
    const cells=[];
    for(const [id,members] of [...clusters].sort((a,b)=>order(a[0],b[0]))){
      const anchor=members.find(n=>n.id===id),others=members.filter(n=>n!==anchor).sort((a,b)=>order(a.id,b.id));
      const offsets=[];if(anchor)offsets.push({n:anchor,x:0,y:0});
      let radius=18,i=0;
      if(!anchor&&others.length===1){offsets.push({n:others[0],x:0,y:0});i=1;}
      while(i<others.length){
        radius+=14;
        const capacity=Math.max(6,Math.floor(2*Math.PI*radius/24));
        const count=Math.min(capacity,others.length-i);
        for(let k=0;k<count;k++){
          const a=-Math.PI/2+2*Math.PI*k/count;
          offsets.push({n:others[i++],x:Math.cos(a)*radius,y:Math.sin(a)*radius});
        }
        radius+=14;
      }
      cells.push({offsets,radius:Math.max(24,radius)});
    }
    // Each cell reserves space for its outer ring and a generous margin.
    const cols=Math.max(1,Math.min(7,Math.ceil(Math.sqrt(cells.length*1.25))));
    let y=54,w=0;
    for(let i=0;i<cells.length;i+=cols){
      const row=cells.slice(i,i+cols),height=Math.max(...row.map(c=>c.radius*2+24));let x=18;
      for(const c of row){
        const width=c.radius*2+30;
        for(const o of c.offsets){o.n.x=x+width/2+o.x;o.n.y=y+height/2+o.y;}
        x+=width;
      }
      w=Math.max(w,x+18);y+=height;
    }
    panels.push({name,nodes:[...clusters.values()].flat(),count:[...clusters.values()].reduce((n,v)=>n+v.length,0),w:Math.max(180,w),h:y+18});
  }
  panels.sort((a,b)=>{
    if(mode==='district'){
      const rank=n=>DISTRICTS.includes(n)?DISTRICTS.indexOf(n):DISTRICTS.length;
      return rank(a.name)-rank(b.name)||order(a.name,b.name);
    }
    return order(a.name,b.name);
  });
  const cols=mode==='district'?3:Math.max(2,Math.ceil(Math.sqrt(panels.length)));
  const groupsOut=[];let y=0,w=0;
  for(let i=0;i<panels.length;i+=cols){
    const row=panels.slice(i,i+cols);let x=0;
    for(const panel of row){
      for(const n of panel.nodes){n.x+=x;n.y+=y;}
      groupsOut.push({name:panel.name,count:panel.count,x,y,w:panel.w,h:panel.h});
      x+=panel.w+36;
    }
    w=Math.max(w,x-36);y+=Math.max(...row.map(p=>p.h))+36;
  }
  return Object.assign(g,{mode,groups:groupsOut,w:Math.max(1,w),h:Math.max(1,y-36)});
}

export class MapView {
  constructor(host) {
    host.classList.add('map-host');
    host.innerHTML =
      '<div class="map-toolbar"><select class="map-mode" aria-label="Group network map"><option value="district">Neighborhoods</option><option value="work">Workplaces</option></select><input class="map-search" placeholder="Find entity…" aria-label="Find entity by name"><button class="map-find">Find</button><button class="map-refresh">Refresh</button></div><div class="map-meta"></div>' +
      '<div class="map-stage"><canvas></canvas><button class="map-fit">fit</button>' +
      '<div class="map-card"><button class="map-x">&times;</button><h3></h3><div class="map-sub"></div><div class="map-links"></div></div></div>' +
      '<div class="map-legend"></div>';
    this.meta = host.querySelector('.map-meta');
    this.stage = host.querySelector('.map-stage');
    this.cv = host.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.card = host.querySelector('.map-card');
    this.legend = host.querySelector('.map-legend');
    this.show = { home: true, work: true, bank: false, friend: false };
    this.cross = false; this.mode = 'district';
    this.scale = 1; this.ox = 0; this.oy = 0; this.focus = null; this.pts = new Map();
    this.DPR = Math.min(devicePixelRatio || 1, 2);
    this.buildLegend();
    this.modeSelect=host.querySelector('.map-mode');
    this.modeSelect.onchange=()=>{this.mode=this.modeSelect.value;if(this.g){layoutWorldGraph(this.g,this.mode);this.closeCard();this.fit();}};
    const input=host.querySelector('.map-search');
    const find=()=>{if(!this.g)return;const q=input.value.trim().toLowerCase();if(!q)return;const i=this.g.nodes.findIndex(n=>n.label.toLowerCase()===q),j=i>=0?i:this.g.nodes.findIndex(n=>n.label.toLowerCase().includes(q));if(j<0){this.meta.textContent='No matching entity. Try another name.';return;}this.scale=Math.max(this.scale,.85);this.center(j);this.select(j);};
    host.querySelector('.map-find').onclick=find;
    input.addEventListener('keydown',e=>{if(e.key==='Enter')find();});
    host.querySelector('.map-refresh').onclick=()=>this.onRefresh?.();
    host.querySelector('.map-fit').onclick = () => { this.closeCard(); this.fit(); };
    host.querySelector('.map-x').onclick = () => this.closeCard();
    this.bind();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.stage);
  }

  setGraph(g) {
    this.g = layoutWorldGraph(g,this.mode);
    this.meta.textContent = `${g.nodes.filter(n => n.type === 'person').length} people · ${g.nodes.filter(n => n.type !== 'person' && n.type !== 'home').length} orgs · ${g.nodes.filter(n => n.type === 'home').length} homes · ${g.edges.length} links · Select an entity to see all its direct relationships`;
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
    const cross=document.createElement('button');cross.className='map-tog off';cross.textContent='Cross-cluster links';cross.title='Show enabled relationships between clusters in the overview';cross.onclick=()=>{this.cross=!this.cross;cross.classList.toggle('off',!this.cross);this.draw();};this.legend.append(cross);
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
    this.scale = Math.max(0.01,Math.min(sx, sy)) || 1;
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
    // Draw labeled region panels behind the graph, with no random placement.
    for(const p of this.g.groups){
      const x=this.SX(p.x),y=this.SY(p.y),w=p.w*this.scale,h=p.h*this.scale;
      if(x+w<0||y+h<0||x>this.Wd||y>this.Hd)continue;
      ctx.fillStyle='#121b24';ctx.fillRect(x,y,w,h);
      ctx.strokeStyle='#324553';ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);
      if(w>70){ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.font='600 12px system-ui,sans-serif';ctx.textBaseline='top';ctx.fillStyle='#9ebed4';ctx.fillText(p.name,x+7,y+5);if(this.scale>.4){ctx.font='10px system-ui,sans-serif';ctx.fillStyle='#8b949e';ctx.fillText(p.count+' entities',x+7,y+20);}ctx.restore();}
    }
    ctx.lineWidth = 1;
    for (const e of edges) {
      const a = nodes[e.s], b = nodes[e.t];
      if(this.focus!=null){if(e.s!==this.focus&&e.t!==this.focus)continue;}
      else if(!this.show[e.type]||(!this.cross&&a.cluster!==b.cluster))continue;
      ctx.strokeStyle = ECOL[e.type];
      ctx.globalAlpha = this.focus != null ? 0.9 : (e.type === 'friend' ? 0.28 : 0.5);
      ctx.beginPath(); ctx.moveTo(this.SX(a.x), this.SY(a.y)); ctx.lineTo(this.SX(b.x), this.SY(b.y)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i], r = Math.max(1.4, n.size * this.scale * 0.5 + 0.8);
      ctx.globalAlpha = near && !near.has(i) ? 0.12 : 1;
      ctx.beginPath(); ctx.arc(this.SX(n.x), this.SY(n.y), r, 0, 7);
      ctx.fillStyle = n.type === 'person' ? (n.on ? PON : COL.person) : COL[n.type];
      ctx.fill();
      if (n.type !== 'person') { ctx.lineWidth = 1; ctx.strokeStyle = '#0c0f14'; ctx.stroke(); }
      if (i === this.focus) { ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    }
    ctx.globalAlpha = 1; ctx.textBaseline = 'middle'; ctx.font = "11px 'JetBrains Mono',ui-monospace,monospace";
    const occupied=[];
    const labelOrder=nodes.map((n,i)=>i).sort((a,b)=>(b===this.focus?1:0)-(a===this.focus?1:0)||(nodes[a].type==='person'?1:0)-(nodes[b].type==='person'?1:0));
    for (const i of labelOrder) {
      const n = nodes[i], isNear = near && near.has(i);
      const big = (n.type !== 'person' && this.scale > 0.45) || this.scale > 1.15;
      if (this.focus != null ? !isNear : !big) continue;
      if (n.type === 'person' && !isNear && this.scale < 0.9) continue;
      const r = Math.max(2.2, n.size * this.scale * 0.5 + 1.5);
      ctx.fillStyle = this.focus != null && !isNear ? 'rgba(201,209,217,.15)' : (n.type === 'person' ? '#9aa4af' : '#d7dee6');
      const x=this.SX(n.x)+r+3,y=this.SY(n.y),width=ctx.measureText(n.label).width;
      if(x+width<0||y<0||x>this.Wd||y>this.Hd)continue;
      if(i!==this.focus&&occupied.some(b=>x<b.x+b.w+4&&x+width+4>b.x&&Math.abs(y-b.y)<13))continue;
      occupied.push({x,y,w:width});ctx.fillText(n.label,x,y);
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
    const sub = [TYPEL[n.type],n.district];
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

// Player map: the original canvas node/link presentation, now fed only by
// observed device records. The old society graph remains a test helper.
export class DiscoveredMapView extends MapView{
 constructor(host,actions){
  super(host);this.actions=actions;this.modeSelect.remove();
  host.querySelector('.map-search').placeholder='Find discovered computer…';
  if(actions.scan){const scan=document.createElement('button');scan.className='map-scanlan';scan.textContent='Scan network';scan.onclick=()=>{const r=this.actions.scan();if(r?.err)this.meta.textContent=r.err;else if(r?.ok)this.meta.textContent=r.count+' reachable devices observed · '+r.network;};host.querySelector('.map-toolbar').append(scan);}
 }
 buildLegend(){
  this.legend.textContent='';
  for(const [color,label] of [['#7ee787','Current session'],['#79c0ff','Active chain'],['#e3b341','Reachable router'],['#d2a8ff','Reachable server'],['#56d4dd','Reachable workstation'],['#8b949e','Historical']]){
   const e=document.createElement('span');e.className='map-tog static';const i=document.createElement('i');i.style.background=color;e.append(i,document.createTextNode(label));this.legend.append(e);
  }
 }
 setGraph(graph){
  const old=this.g,selected=old?.nodes[this.focus]?.id;
  this.g=graph;
  this.meta.textContent=(graph.nodes.length-1)+' discovered devices · '+graph.edges.length+' observed links';
  this.focus=selected?graph.nodes.findIndex(n=>n.id===selected):null;
  if(this.focus===-1)this.focus=null;
  if(!old||old.nodes.length!==graph.nodes.length||old.edges.length!==graph.edges.length){this.resize();this.fit();}
  else this.draw();
  if(this.focus!==null)this.showCard(this.focus);
 }
 fit(){super.fit();if(this.scale>1.5){this.scale=1.5;this.ox=(this.Wd-this.g.w*this.scale)/2;this.oy=(this.Hd-this.g.h*this.scale)/2;this.draw();}}
 draw(){
  if(!this.g)return;
  const {ctx}=this,{nodes,edges}=this.g;
  ctx.setTransform(this.DPR,0,0,this.DPR,0,0);ctx.clearRect(0,0,this.Wd,this.Hd);
  for(const e of edges){const a=nodes[e.s],b=nodes[e.t];ctx.strokeStyle=e.live?'#79c0ff':e.kind==='lan'?'#355e4b':'#394b5d';ctx.lineWidth=e.live?2.5:1;ctx.beginPath();ctx.moveTo(this.SX(a.x),this.SY(a.y));ctx.lineTo(this.SX(b.x),this.SY(b.y));ctx.stroke();}
  ctx.font='11px monospace';ctx.textBaseline='middle';
  for(const [i,n] of nodes.entries()){
   const x=this.SX(n.x),y=this.SY(n.y),r=Math.max(5,Math.min(12,n.size*this.scale*.5));
   ctx.beginPath();if(n.type==='Server')ctx.rect(x-r,y-r,r*2,r*2);else if(n.router){ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();}else ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=n.current?'#7ee787':n.active?'#79c0ff':!n.reachable?'#8b949e':n.router?'#e3b341':n.type==='Server'?'#d2a8ff':'#56d4dd';ctx.fill();
   if(i===this.focus){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
   if(this.scale>.4||i===this.focus||n.current){ctx.fillStyle='#d7dee6';ctx.fillText(n.label,x+r+4,y);}
  }
 }
 showCard(i){
  const n=this.g.nodes[i];if(!n)return;
  this.card.querySelector('h3').textContent=n.host;
  this.card.querySelector('.map-sub').textContent=n.local?'Your computer':n.type+' · '+n.ip+' / '+n.lan+(n.segment?' · '+n.segment:'')+' · '+(n.current?'Current session':n.active?'In active chain':n.reachable?'Reachable from current connection':n.connectedAt!=null?'Previously connected · historical':'Previously observed · historical');
  const box=this.card.querySelector('.map-links');box.textContent='';
  const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  const button=(text,fn)=>{const b=make('button',text);b.className='btn';b.onclick=fn;return b;};
  if(this.actions.copyText&&!n.local){const copyRow=make('div');copyRow.className='actions';for(const [label,value] of [['Copy public IP',n.ip],['Copy LAN IP',n.lan]])if(value)copyRow.append(button(label,async()=>{const copied=await this.actions.copyText(value);const msg=make('div',copied?'Address copied.':'Address saved to Prestige clipboard.');msg.className='map-sub';copyRow.append(msg);}));box.append(copyRow);}
  if(!n.local&&n.lastSeen!=null)box.append(make('div','Last observed: day '+(Math.floor(n.lastSeen/1440)+1)));
  if(n.servicesSeen!=null){box.append(make('div','Service observation · day '+(Math.floor(n.servicesSeen/1440)+1)));for(const s of n.services)box.append(make('div',s.port+' · '+s.name+' '+s.version));if(!n.services.length)box.append(make('div','No open services observed.'));}
  if(!n.local&&!n.router){
   const msg=make('div','');msg.className='map-sub';
   const inputs=make('div','');inputs.className='map-login';
   const field=(label,value,type='text')=>{const l=make('label',label),e=make('input');e.className='field';e.type=type;e.value=value??'';e.autocomplete='off';l.append(e);inputs.append(l);return e;};
   const user=field('Username',n.login?.user||n.users.at(-1)||''),pw=field('Password',n.login?.password||'','password'),address=field('Known address',n.login?.address||n.ip),port=field('SSH port',n.login?.port||22,'number');
   const actions=make('div');actions.className='actions';
   const save=()=>this.actions.save(n.id,{user:user.value,password:pw.value,address:address.value,port:port.value});
   actions.append(button('Save login',()=>{const r=save();if(r.err){msg.textContent=r.err;return;}this.actions.refresh();}));
   if(n.login)actions.append(button('Forget login',()=>{this.actions.forget(n.id);this.actions.refresh();}));
   const connect=button('Connect',async()=>{connect.disabled=true;const r=save();if(r.err){msg.textContent=r.err;connect.disabled=false;return;}msg.textContent='Opening current terminal…';await this.actions.connect(n.id);this.actions.refresh();});connect.disabled=!!n.current;actions.append(connect);
   box.append(inputs,actions,msg);
  }else if(n.router)box.append(make('div','Router login uses the existing terminal access mechanics; no SSH login is assumed.'));
  for(const e of this.g.adj[i]){const target=this.g.nodes[e.n];const b=button((e.kind==='lan'?'LAN · ':e.kind==='route'?'Route · ':'Link · ')+target.host,()=>{this.center(e.n);this.select(e.n);});box.append(b);}
  this.card.classList.add('show');
 }
}
