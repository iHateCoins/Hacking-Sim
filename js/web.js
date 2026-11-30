// A simulated internet over the living society. Every page is derived from
// authoritative simulation data (orgs, people, mail, news) at request time, so
// the web never duplicates or contradicts world state and automatically reflects
// businesses founding and going under.
//
// Modular by design: a site is a handler { id, match, render, submit?, index? }
// registered with registerSite(). Adding banking, stores, job boards or forums
// later is just another handler — the browser app and router need no changes.
//
// Public sites expose only public information. Anything private (a person's
// inbox) sits behind simulated authentication that checks real credentials the
// player must obtain in-game (e.g. by cracking the password). Nothing here
// touches a real network — it is all fictional, in-memory routing.

import * as D from './data.js';

export const SEARCH_HOST = 'greple.net';
export const DIR_HOST = 'greypages.net';
export function newsHost(game) { return slug(game.world.sim.town) + '.news'; }

const handlers = [];
export function registerSite(h) { handlers.push(h); }
export function hostOf(url) { return parseUrl(url).host; }

// ---- helpers ----
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
function link(url, text, cls) { return `<a class="wl${cls ? ' ' + cls : ''}" data-url="${esc(url)}">${esc(text)}</a>`; }

function parseUrl(raw) {
  let s = String(raw || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '');
  let query = {}, qs = '';
  const qi = s.indexOf('?');
  if (qi >= 0) { qs = s.slice(qi + 1); s = s.slice(0, qi); }
  const si = s.indexOf('/');
  let host = s, path = '/';
  if (si >= 0) { host = s.slice(0, si); path = s.slice(si) || '/'; }
  host = host.toLowerCase();
  if (qs) for (const kv of qs.split('&')) { const i = kv.indexOf('='); const k = i < 0 ? kv : kv.slice(0, i); query[decodeURIComponent(k)] = decodeURIComponent((i < 0 ? '' : kv.slice(i + 1)).replace(/\+/g, ' ')); }
  return { host, path, query, url: host + (path === '/' ? '' : path) };
}

// Which org (if any) answers on a host — by domain or by its public IP. Resolves
// live, so a bankrupt firm's site stops answering and a new firm's starts.
function orgForHost(game, host) {
  const ip = game.world.domains[host] || (game.world.nets[host] ? host : null);
  if (!ip) return null;
  const net = game.world.nets[ip];
  if (!net || !net.orgId) return null;
  return game.world.sim.orgs[net.orgId] || null;
}

// ---- public router API ----
export function resolve(game, url, sessions = {}) {
  const req = parseUrl(url);
  req.sessions = sessions;
  if (!req.host) return page(req, 'Greyline', `<div class="wpad"><p class="wdim">Type an address, or search.</p></div>`);
  for (const h of handlers) {
    const ctx = h.match(game, req.host);
    if (ctx) { req.ctx = ctx; const p = h.render(game, req); p.host = req.host; p.url = req.url; return p; }
  }
  return offline(req);
}

export function submit(game, host, action, fields, sessions = {}) {
  for (const h of handlers) {
    const ctx = h.match(game, host);
    if (ctx && h.submit) return h.submit(game, { host, ctx, sessions }, action, fields) || { goto: host };
  }
  return { goto: host };
}

function searchIndex(game) {
  let out = [];
  for (const h of handlers) if (h.index) { try { out = out.concat(h.index(game) || []); } catch { } }
  return out;
}

function page(req, title, body, extra) { return { ok: true, title, body, bookmarkable: true, ...extra }; }
function offline(req) {
  return { ok: false, title: 'Not found', host: req.host, url: req.url, bookmarkable: false,
    body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">${esc(req.host)} did not respond. The address may be wrong, or the site may no longer exist.</p></div>` };
}
function chrome(brand, inner, nav) {
  return `<div class="wsite"><div class="wbar">${esc(brand)}${nav ? `<span class="wnav">${nav}</span>` : ''}</div><div class="wbody">${inner}</div></div>`;
}

// ===================== search engine =====================
registerSite({
  id: 'search',
  match: (game, host) => host === SEARCH_HOST ? {} : null,
  render(game, req) {
    const q = (req.query.q || '').trim();
    const box = `<form data-action="search" class="wsearch"><input name="q" value="${esc(q)}" placeholder="Search the net" autocomplete="off"><button type="submit">Search</button></form>`;
    if (!q) return page(req, 'Greple', chrome('Greple', `<div class="whome"><div class="wlogo">greple</div>${box}<p class="wdim">Find businesses, the directory, webmail and the news.</p></div>`));
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = searchIndex(game).map(e => {
      const hay = (e.title + ' ' + (e.text || '') + ' ' + e.url).toLowerCase();
      let score = 0; for (const t of terms) if (hay.includes(t)) score++;
      return { e, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 25);
    const results = hits.length ? hits.map(({ e }) =>
      `<div class="wresult">${link(e.url, e.title, 'wrtitle')}<div class="wrurl">${esc(e.url)}</div><div class="wrsnip">${esc(e.snippet || '')}</div></div>`).join('')
      : `<p class="wdim">No results for "${esc(q)}".</p>`;
    return page(req, `${q} — Greple`, chrome('Greple', `${box}<div class="wresults">${results}</div>`));
  },
  submit(game, req, action, f) { return { goto: SEARCH_HOST + '?q=' + encodeURIComponent((f.q || '').trim()) }; },
});

// ===================== directory (white pages) =====================
registerSite({
  id: 'directory',
  match: (game, host) => host === DIR_HOST ? {} : null,
  index: (game) => [{ url: DIR_HOST, title: 'GreyPages Directory', snippet: 'Residents and businesses of ' + game.world.sim.town + '.', text: 'directory white pages residents businesses people phone listings' }],
  render(game, req) {
    const sim = game.world.sim;
    const brand = 'GreyPages';
    const nav = link(DIR_HOST, 'Home') + ' · ' + link(DIR_HOST + '/orgs', 'Businesses') + ' · ' + link(DIR_HOST + '/people', 'Residents');
    const search = `<form data-action="find" class="wsearch"><input name="q" placeholder="Search name" autocomplete="off"><button type="submit">Find</button></form>`;
    if (req.path === '/orgs') {
      const rows = Object.values(sim.orgs).sort((a, b) => a.name.localeCompare(b.name)).map(o =>
        `<tr><td>${link(o.domain, o.name)}</td><td>${esc(o.label)}</td><td class="wdim">${esc(o.domain)}</td></tr>`).join('');
      return page(req, brand + ' — Businesses', chrome(brand, `${search}<table class="wtable"><tr><th>Business</th><th>Type</th><th>Site</th></tr>${rows}</table>`, nav));
    }
    if (req.path === '/people' || req.path === '/find') {
      const q = (req.query.q || '').trim().toLowerCase();
      let people = sim.order.map(id => sim.people[id]);
      if (q) people = people.filter(p => p.full.toLowerCase().includes(q) || p.login.includes(q));
      const orgs = q ? Object.values(sim.orgs).filter(o => o.name.toLowerCase().includes(q)) : [];
      const capped = people.slice(0, 60);
      const orgRows = orgs.map(o => `<div class="wresult">${link(o.domain, o.name, 'wrtitle')}<div class="wrsnip">${esc(o.label)}</div></div>`).join('');
      const rows = capped.map(p => `<tr><td>${link(DIR_HOST + '/person/' + p.id, p.full)}</td><td class="wdim">${esc(employerName(sim, p) || '—')}</td></tr>`).join('');
      const note = people.length > capped.length ? `<p class="wdim">Showing ${capped.length} of ${people.length}. Search to narrow.</p>` : '';
      return page(req, brand + ' — Residents', chrome(brand, `${search}${orgRows ? `<h2>Businesses</h2>${orgRows}` : ''}<h2>Residents</h2><table class="wtable"><tr><th>Name</th><th>Works at</th></tr>${rows}</table>${note}`, nav));
    }
    const m = req.path.match(/^\/person\/([\w-]+)/);
    if (m) {
      const p = sim.people[m[1]];
      if (!p) return offline(req);
      const org = p.employer != null ? sim.orgs[p.employer] : null;
      const rows = [
        ['Name', esc(p.full)],
        ['Occupation', org ? `${esc(roleName(p))} at ${link(org.domain, org.name)}` : '<span class="wdim">not listed</span>'],
        ['Email', link(mailUrl(p.email), p.email)],
      ];
      return page(req, brand + ' — ' + p.full, chrome(brand, `<h1>${esc(p.full)}</h1><table class="wtable">${rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table><p class="wdim">Public listing. Contact details only.</p>`, nav));
    }
    return page(req, brand, chrome(brand, `<div class="whome"><div class="wlogo">GreyPages</div><p>The public directory of ${esc(sim.town)}.</p>${search}<p>${link(DIR_HOST + '/orgs', 'Browse businesses')} · ${link(DIR_HOST + '/people', 'Browse residents')}</p></div>`, nav));
  },
  submit(game, req, action, f) { return { goto: DIR_HOST + '/find?q=' + encodeURIComponent((f.q || '').trim()) }; },
});

// ===================== business websites =====================
registerSite({
  id: 'business',
  match: (game, host) => { const o = orgForHost(game, host); return o ? { org: o } : null; },
  index: (game) => Object.values(game.world.sim.orgs).map(o => ({
    url: o.domain, title: o.name, snippet: `${o.label} in ${game.world.sim.town}.`,
    text: `${o.name} ${o.label} ${o.kind} business company`,
  })),
  render(game, req) {
    const o = req.ctx.org, sim = game.world.sim;
    const nav = link(o.domain, 'Home') + ' · ' + link(o.domain + '/team', 'Team') + ' · ' + link(o.domain + '/contact', 'Contact');
    if (req.path === '/team') {
      const owner = o.ownerId != null ? sim.people[o.ownerId] : null;
      const staff = o.employees.map(id => sim.people[id]).filter(Boolean);
      const rows = staff.map(p => `<tr><td>${link(DIR_HOST + '/person/' + p.id, p.full)}</td><td class="wdim">${esc(roleName(p))}</td></tr>`).join('');
      return page(req, o.name + ' — Team', chrome(o.name, `<h1>Our team</h1>${owner ? `<p>Owner: ${link(DIR_HOST + '/person/' + owner.id, owner.full)}</p>` : ''}<table class="wtable"><tr><th>Name</th><th>Role</th></tr>${rows}</table>`, nav));
    }
    if (req.path === '/contact') {
      const admin = o.adminId != null ? sim.people[o.adminId] : null;
      const email = admin ? admin.email : `info@${o.domain}`;
      return page(req, o.name + ' — Contact', chrome(o.name, `<h1>Contact ${esc(o.name)}</h1><table class="wtable"><tr><th>Web</th><td>${esc(o.domain)}</td></tr><tr><th>Enquiries</th><td>${admin ? link(mailUrl(email), email) : esc(email)}</td></tr>${admin ? `<tr><th>Administrator</th><td>${esc(admin.full)}</td></tr>` : ''}</table>`, nav));
    }
    const blurb = aboutBlurb(o, sim.town);
    return page(req, o.name, chrome(o.name, `<div class="whero"><h1>${esc(o.name)}</h1><p class="wtag">${esc(o.label)}</p></div><p>${esc(blurb)}</p><p>${link(o.domain + '/team', 'Meet the team')} · ${link(o.domain + '/contact', 'Get in touch')}</p>`, nav));
  },
});

// ===================== webmail providers =====================
registerSite({
  id: 'mail',
  match: (game, host) => D.MAIL_PROVIDERS.includes(host) ? { provider: host } : null,
  index: (game) => D.MAIL_PROVIDERS.map(h => ({ url: h, title: h + ' webmail', snippet: 'Web-based email. Sign in to read your mail.', text: `${h} webmail email mail login inbox` })),
  render(game, req) {
    const host = req.host;
    const sess = req.sessions[host];
    const brand = host + ' mail';
    if (sess && sess.personId != null && req.path.startsWith('/inbox')) {
      const p = game.world.sim.people[sess.personId];
      if (!p) return loginPage(req, host, 'session expired');
      const nav = link(host + '/inbox', 'Inbox') + ' · ' + `<a class="wl" data-action="logout">Sign out</a>`;
      const mm = req.path.match(/^\/inbox\/(\d+)/);
      if (mm) {
        const msg = (p.mail || [])[+mm[1]];
        if (!msg) return page(req, brand, chrome(brand, `<p class="wdim">Message not found.</p>${link(host + '/inbox', 'Back to inbox')}`, nav));
        return page(req, msg.subj, chrome(brand, `<div class="wmsg"><div class="wmhead"><b>${esc(msg.subj)}</b><br><span class="wdim">From ${esc(msg.from)} · To ${esc(p.email)}</span></div><div class="wmbody">${esc(msg.body)}</div></div>${link(host + '/inbox', '← Inbox')}`, nav));
      }
      const mail = p.mail || [];
      const rows = mail.length ? mail.map((msg, i) => `<tr class="wmrow"><td>${link(host + '/inbox/' + i, msg.from)}</td><td>${link(host + '/inbox/' + i, msg.subj)}</td></tr>`).join('') : `<tr><td colspan="2" class="wdim">Inbox empty.</td></tr>`;
      return page(req, p.email + ' — inbox', chrome(brand, `<h2>${esc(p.email)}</h2><table class="wtable wmtable"><tr><th>From</th><th>Subject</th></tr>${rows}</table>`, nav), { bookmarkable: false });
    }
    return loginPage(req, host, req.query.err ? 'incorrect email or password' : '');
  },
  submit(game, req, action, f) {
    const host = req.host;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim().toLowerCase();
      const pass = f.pass || '';
      const email = user.includes('@') ? user : `${user}@${host}`;
      const sim = game.world.sim;
      const person = sim.order.map(id => sim.people[id]).find(p => p.email === email && p.emailPw === pass);
      if (person) return { setSession: { host, data: { personId: person.id } }, goto: host + '/inbox' };
      return { goto: host + '/?err=1' };
    }
    return { goto: host };
  },
});
function loginPage(req, host, err) {
  const brand = host + ' mail';
  const msg = err ? `<p class="werr">${esc(err)}</p>` : '';
  return { ok: true, title: brand, bookmarkable: true, body: chrome(brand,
    `<div class="whome"><div class="wlogo">${esc(host)}</div><p class="wdim">Sign in to your mailbox.</p>${msg}<form data-action="login" class="wform"><label>Email<input name="user" placeholder="name@${esc(host)}" autocomplete="off"></label><label>Password<input name="pass" type="password" autocomplete="off"></label><button type="submit">Sign in</button></form></div>`) };
}

// ===================== newspaper =====================
registerSite({
  id: 'news',
  match: (game, host) => host === newsHost(game) ? {} : null,
  index: (game) => [{ url: newsHost(game), title: `The ${game.world.sim.town} Dispatch`, snippet: 'Daily news for ' + game.world.sim.town + '.', text: `news newspaper dispatch ${game.world.sim.town}` }],
  render(game, req) {
    const sim = game.world.sim;
    const brand = `The ${sim.town} Dispatch`;
    const eds = game.s.news || [];
    const m = req.path.match(/^\/ed\/(\d+)/);
    const ed = m ? eds.find(e => e.idx === +m[1]) : eds[0];
    if (!ed) return page(req, brand, chrome(brand, `<div class="wlogo">${esc(brand)}</div><p class="wdim">No editions yet. The first paper comes out at 5am.</p>`));
    const archive = eds.slice(0, 8).map(e => link(newsHost(game) + '/ed/' + e.idx, e.date)).join(' · ');
    const items = ed.items.map(it => `<div class="wart"><div class="warth">${esc(it.h)}</div><div class="wartb">${esc(it.b)}</div></div>`).join('');
    return page(req, brand + ' — ' + ed.date, chrome(brand, `<div class="wmast">${esc(brand)}</div><div class="wdim">${esc(ed.date)}</div>${items}<div class="warch">Recent: ${archive}</div>`));
  },
});

// ---- small shared derivations (public info only) ----
function employerName(sim, p) { const o = p.employer != null ? sim.orgs[p.employer] : null; return o ? o.name : null; }
function roleName(p) { return (p.role || 'staff').replace(/_/g, ' '); }
function mailUrl(email) { const at = email.indexOf('@'); return at >= 0 ? email.slice(at + 1) : email; }
function aboutBlurb(o, town) {
  const by = {
    bank: 'offering savings and lending to the people of', clinic: 'providing care to', school: 'educating the young people of',
    retail: 'serving shoppers in', tech: 'building software from', law: 'advising clients across', news: 'reporting on',
    logistics: 'moving freight through', utility: 'keeping the lights on in',
  }[o.kind] || 'doing business in';
  return `${o.name} is a ${o.label.toLowerCase()} ${by} ${town}.`;
}
