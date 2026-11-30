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
import * as C from './clock.js';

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
  if (qs) for (const kv of qs.split('&')) { if (!kv) continue; const i = kv.indexOf('='); const k = i < 0 ? kv : kv.slice(0, i); try { query[decodeURIComponent(k)] = decodeURIComponent((i < 0 ? '' : kv.slice(i + 1)).replace(/\+/g, ' ')); } catch { query[k] = (i < 0 ? '' : kv.slice(i + 1)); } }
  // The canonical url keeps the query string, so history/back-forward and
  // bookmarks round-trip a search or any parameterised page correctly.
  return { host, path, query, qs, url: host + (path === '/' ? '' : path) + (qs ? '?' + qs : '') };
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
  match: (game, host) => { const o = orgForHost(game, host); return (o && o.kind !== 'bank') ? { org: o } : null; },
  index: (game) => Object.values(game.world.sim.orgs).filter(o => o.kind !== 'bank').map(o => ({
    url: o.domain, title: o.name, snippet: `${o.label} in ${game.world.sim.town}.`,
    text: `${o.name} ${o.label} ${o.kind} business company`,
  })),
  render(game, req) {
    const o = req.ctx.org, sim = game.world.sim;
    const hasShop = (o.products && o.products.length) || o.kind === 'tech';
    const nav = link(o.domain, 'Home') + ' · ' + (hasShop ? link(o.domain + '/shop', 'Shop') + ' · ' : '') + link(o.domain + '/team', 'Team') + ' · ' + link(o.domain + '/contact', 'Contact');
    if (req.path === '/shop' && hasShop) {
      const listings = game.storeListings(o);
      const note = req.query.ok ? `<p class="wok">${esc(req.query.ok)}</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
      const rows = listings.map(L => {
        const q = L.quality != null ? `<span class="wdim"> · ${stars(L.quality)}</span>` : '';
        const act = L.kind === 'info' ? '<span class="wdim">in store</span>' : `<form data-action="buy" class="winline"><input type="hidden" name="id" value="${esc(L.id)}"><button type="submit">Buy</button></form>`;
        return `<tr><td>${esc(L.name)}<div class="wdim" style="font-size:12px">${esc(L.sub || '')}${q ? '' : ''}</div></td><td class="wnum">$${L.price.toLocaleString()}</td><td>${act}</td></tr>`;
      }).join('') || `<tr><td colspan="3" class="wdim">Nothing listed.</td></tr>`;
      return page(req, o.name + ' — Shop', chrome(o.name, `<h1>${esc(o.name)} — shop</h1>${note}<table class="wtable"><tr><th>Item</th><th>Price</th><th></th></tr>${rows}</table><p class="wdim">${o.kind === 'tech' ? 'Hardware and tools ship to your rig on purchase.' : 'Catalogue and current prices.'}</p>`, nav), { bookmarkable: false });
    }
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
    const rep = o.commerce ? `<p class="wdim">Customer rating: ${stars(o.commerce.reputation)}</p>` : '';
    return page(req, o.name, chrome(o.name, `<div class="whero"><h1>${esc(o.name)}</h1><p class="wtag">${esc(o.label)}</p></div><p>${esc(blurb)}</p>${rep}<p>${hasShop ? link(o.domain + '/shop', 'Visit the shop') + ' · ' : ''}${link(o.domain + '/team', 'Meet the team')} · ${link(o.domain + '/contact', 'Get in touch')}</p>`, nav));
  },
  submit(game, req, action, f) {
    const o = req.ctx.org;
    if (action === 'buy') {
      const res = game.buyFromStore(o.id, f.id);
      return { goto: o.domain + '/shop?' + (res.ok ? 'ok=' + encodeURIComponent(res.ok) : 'err=' + encodeURIComponent(res.err)) };
    }
    return { goto: o.domain };
  },
});
// A 0–1 quality/reputation score as five stars.
function stars(q) { const n = Math.round(clamp01(q) * 5); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

// ===================== online banking =====================
// Authenticated banking over the real financial subsystem. A resident signs in
// with their account number (or login) and banking password; the player signs
// in to their own bank with their handle. Everything shown — balances, history,
// loans — is read live from the ledger, so it can never contradict the economy.
// Obtaining someone else's banking password (by cracking it) lets you into
// their account; draining it is theft the bank will flag.
function bankSession(req) { return req.sessions[req.host] || null; }
function sessAccounts(game, sess) {
  if (!sess) return [];
  if (sess.player) return game.playerAccounts();
  if (sess.personId != null) return game.accountsOfPerson(sess.personId);
  return [];
}
function money(n) { return '$' + Math.round(n).toLocaleString(); }
function acctLabel(game, id) { const a = game.acct(id); return a ? `${a.type === 'savings' ? 'Savings' : 'Checking'} ${a.no}` : '—'; }
function bankLogin(req, brand, err) {
  const msg = err ? `<p class="werr">${esc(err)}</p>` : '';
  return page(req, brand, chrome(brand, `<div class="whome"><div class="wlogo">${esc(brand)}</div><p class="wdim">Online banking. Sign in to your account.</p>${msg}<form data-action="login" class="wform"><label>Account no. or login<input name="user" autocomplete="off"></label><label>Password<input name="pass" type="password" autocomplete="off"></label><button type="submit">Sign in</button></form></div>`));
}
registerSite({
  id: 'bank',
  match: (game, host) => { const o = orgForHost(game, host); return (o && o.kind === 'bank') ? { org: o } : null; },
  index: (game) => Object.values(game.world.sim.orgs).filter(o => o.kind === 'bank').map(o => ({
    url: o.domain, title: o.name, snippet: `Online banking — ${o.label} in ${game.world.sim.town}.`,
    text: `${o.name} bank banking account savings loan login online ${o.label}`,
  })),
  render(game, req) {
    const bank = req.ctx.org, brand = bank.name;
    const sess = bankSession(req);
    if (!sess) return bankLogin(req, brand, req.query.err ? 'Incorrect account or password.' : '');
    const holder = sess.player ? game.p.user : (game.world.sim.people[sess.personId] || {}).full;
    if (!holder) return bankLogin(req, brand, 'Session expired.');
    const nav = link(bank.domain, 'Accounts') + ' · ' + link(bank.domain + '/transfer', 'Transfer') + ' · ' + link(bank.domain + '/loans', 'Loans') + ' · ' + `<a class="wl" data-action="logout">Sign out</a>`;
    const accts = sessAccounts(game, sess);
    // Single account statement
    const am = req.path.match(/^\/acct\/(a\d+)/);
    if (am) {
      if (!accts.includes(am[1])) return page(req, brand, chrome(brand, `<p class="werr">Not authorised for that account.</p>`, nav), { bookmarkable: false });
      const a = game.acct(am[1]);
      const hist = a.history.slice().reverse();
      const rows = hist.length ? hist.map(h => { const f = C.fmt(h.t); return `<tr><td class="wdim">${esc(f.date)}</td><td>${esc(h.desc)}</td><td class="wdim">${esc(h.other)}</td><td class="wnum ${h.amt < 0 ? 'wneg' : 'wpos'}">${h.amt < 0 ? '−' : '+'}${money(Math.abs(h.amt))}</td></tr>`; }).join('') : `<tr><td colspan="4" class="wdim">No transactions yet.</td></tr>`;
      return page(req, `${brand} — ${a.no}`, chrome(brand, `<h1>${a.type === 'savings' ? 'Savings' : 'Checking'} · ${esc(a.no)}</h1><p class="wbal">Balance ${money(game.acctBalance(a.id))}</p><table class="wtable"><tr><th>Date</th><th>Description</th><th>Counterparty</th><th>Amount</th></tr>${rows}</table>`, nav), { bookmarkable: false });
    }
    // Transfer
    if (req.path === '/transfer') {
      const opts = accts.map(id => `<option value="${id}">${esc(acctLabel(game, id))} — ${money(game.acctBalance(id))}</option>`).join('');
      const note = req.query.ok ? `<p class="wok">Transfer complete.</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
      return page(req, brand + ' — Transfer', chrome(brand, `<h1>Move money</h1>${note}<form data-action="transfer" class="wform"><label>From<select name="from">${opts}</select></label><label>To account no.<input name="to" autocomplete="off" placeholder="ACC…"></label><label>Amount<input name="amount" autocomplete="off" inputmode="numeric"></label><label>Memo<input name="memo" autocomplete="off" placeholder="optional"></label><button type="submit">Send</button></form><p class="wdim">Transfers between accounts are immediate and final.</p>`, nav), { bookmarkable: false });
    }
    // Loans
    if (req.path === '/loans') {
      const loans = sess.personId != null ? game.loansOf(sess.personId) : [];
      const chk = accts.find(id => game.acct(id).type === 'checking');
      const note = req.query.paid ? `<p class="wok">Payment applied.</p>` : (req.query.lerr ? `<p class="werr">${esc(req.query.lerr)}</p>` : '');
      const rows = loans.length ? loans.map(l => { const f = C.fmt(l.nextDue); return `<div class="wloan"><div><b>${esc(l.no)}</b> · ${esc(bank.name)}${l.status === 'default' ? ' · <span class="wneg">in default</span>' : ''}</div><div>Outstanding ${money(l.balance)} · ${(l.rate * 100).toFixed(1)}% APR · payment ${money(l.payment)} due ${esc(f.date)}</div><form data-action="payloan" class="winline"><input type="hidden" name="loan" value="${esc(l.id)}"><input name="amount" placeholder="${Math.round(l.payment)}" inputmode="numeric" autocomplete="off"><button type="submit">Pay</button></form></div>`; }).join('') : `<p class="wdim">No outstanding loans.</p>`;
      return page(req, brand + ' — Loans', chrome(brand, `<h1>Loans</h1>${note}${chk ? '' : '<p class="wdim">No checking account to pay from.</p>'}${rows}`, nav), { bookmarkable: false });
    }
    // Dashboard
    const cards = accts.map(id => { const a = game.acct(id); return `<div class="wacct">${link(bank.domain + '/acct/' + id, (a.type === 'savings' ? 'Savings' : 'Checking') + ' · ' + a.no, 'wrtitle')}<div class="wbal">${money(game.acctBalance(id))}</div></div>`; }).join('');
    return page(req, brand, chrome(brand, `<h1>${esc(bank.name)}</h1><p class="wdim">Signed in as ${esc(holder)}.</p><div class="waccts">${cards || '<p class="wdim">No accounts.</p>'}</div><p>${link(bank.domain + '/transfer', 'Move money')} · ${link(bank.domain + '/loans', 'Loans')}</p>`, nav), { bookmarkable: false });
  },
  submit(game, req, action, f) {
    const host = req.host, bank = req.ctx.org;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim(), pass = f.pass || '';
      // Player's own bank.
      if (bank.id === game.p.bank && user.toLowerCase() === (game.p.user || '').toLowerCase() && pass === game.p.bankPw) {
        return { setSession: { host, data: { player: true } }, goto: host };
      }
      // A resident who banks here, by account number, login or email.
      const sim = game.world.sim;
      const ul = user.toLowerCase();
      const person = sim.order.map(id => sim.people[id]).find(p => p.bank === bank.id && p.bankPw === pass && (p.acct === user || p.login === ul || p.email === ul));
      if (person) return { setSession: { host, data: { personId: person.id } }, goto: host };
      return { goto: host + '/?err=1' };
    }
    const sess = req.sessions[host];
    if (!sess) return { goto: host + '/?err=1' };
    const accts = sessAccounts(game, sess);
    if (action === 'transfer') {
      if (!accts.includes(f.from)) return { goto: host + '/transfer?err=' + encodeURIComponent('Pick one of your accounts.') };
      const amt = Math.round(parseFloat(f.amount));
      const res = game.transfer(f.from, f.to, amt, (f.memo || '').slice(0, 40) || 'Transfer', !!sess.player);
      if (res.error) return { goto: host + '/transfer?err=' + encodeURIComponent(res.error) };
      return { goto: host + '/transfer?ok=1' };
    }
    if (action === 'payloan') {
      const chk = accts.find(id => game.acct(id).type === 'checking');
      const amt = Math.round(parseFloat(f.amount));
      if (!chk) return { goto: host + '/loans?lerr=' + encodeURIComponent('No checking account.') };
      const res = game.payLoanFrom(f.loan, chk, amt);
      if (res.error) return { goto: host + '/loans?lerr=' + encodeURIComponent(res.error) };
      return { goto: host + '/loans?paid=1' };
    }
    return { goto: host };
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
    const who = mailWho(game, sess);
    if (!who) return loginPage(req, host, req.query.err ? 'Incorrect email or password.' : '');
    const nav = link(host + '/inbox', 'Inbox') + ' · ' + link(host + '/sent', 'Sent') + ' · ' + link(host + '/compose', 'Compose') + ' · ' + `<a class="wl" data-action="logout">Sign out</a>`;
    // Compose
    if (req.path === '/compose') {
      const to = req.query.to || '', subj = req.query.subj || '';
      const note = req.query.sent ? `<p class="wok">Message sent.</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
      return page(req, brand + ' — compose', chrome(brand, `<h2>New message</h2>${note}<form data-action="compose" class="wform wcompose"><label>To<input name="to" value="${esc(to)}" autocomplete="off" placeholder="name@provider"></label><label>Subject<input name="subj" value="${esc(subj)}" autocomplete="off"></label><label>Message<textarea name="body" rows="7"></textarea></label><button type="submit">Send</button></form>`, nav), { bookmarkable: false });
    }
    // Sent box
    if (req.path === '/sent') {
      const box = (who.sent || []).slice().reverse();
      const rows = box.length ? box.map(msg => `<tr class="wmrow"><td class="wdim">${esc(mailDate(msg))}</td><td>${esc(msg.to || '')}</td><td>${esc(msg.subj)}</td></tr>`).join('') : `<tr><td colspan="3" class="wdim">No sent mail.</td></tr>`;
      return page(req, who.email + ' — sent', chrome(brand, `<h2>Sent</h2><table class="wtable wmtable"><tr><th>Date</th><th>To</th><th>Subject</th></tr>${rows}</table>`, nav), { bookmarkable: false });
    }
    // Single message (mark read)
    const mm = req.path.match(/^\/inbox\/(\d+)/);
    if (mm) {
      const msg = (who.inbox || [])[+mm[1]];
      if (!msg) return page(req, brand, chrome(brand, `<p class="wdim">Message not found.</p>${link(host + '/inbox', 'Back to inbox')}`, nav));
      msg.read = true;
      const reply = `<form data-action="compose" class="wform wreply"><input type="hidden" name="to" value="${esc(msg.from)}"><input type="hidden" name="subj" value="re: ${esc(msg.subj)}"><label>Reply<textarea name="body" rows="4"></textarea></label><button type="submit">Send reply</button></form>`;
      return page(req, msg.subj, chrome(brand, `<div class="wmsg"><div class="wmhead"><b>${esc(msg.subj)}</b><br><span class="wdim">From ${esc(msg.from)} · To ${esc(who.email)} · ${esc(mailDate(msg))}</span></div><div class="wmbody">${esc(msg.body)}</div></div>${reply}<div style="margin-top:10px">${link(host + '/inbox', '← Inbox')}</div>`, nav), { bookmarkable: false });
    }
    // Inbox (newest first; links use the real array index)
    const mail = who.inbox || [];
    const rows = mail.length ? mail.map((msg, i) => ({ msg, i })).reverse().map(({ msg, i }) =>
      `<tr class="wmrow"><td>${msg.read ? '' : '<span class="wunread">●</span>'}</td><td>${link(host + '/inbox/' + i, msg.from)}</td><td>${link(host + '/inbox/' + i, msg.subj)}</td><td class="wdim">${esc(mailDate(msg))}</td></tr>`).join('') : `<tr><td colspan="4" class="wdim">Inbox empty.</td></tr>`;
    return page(req, who.email + ' — inbox', chrome(brand, `<h2>${esc(who.email)}</h2><table class="wtable wmtable"><tr><th></th><th>From</th><th>Subject</th><th>Date</th></tr>${rows}</table>`, nav), { bookmarkable: false });
  },
  submit(game, req, action, f) {
    const host = req.host;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim().toLowerCase();
      const pass = f.pass || '';
      const email = user.includes('@') ? user : `${user}@${host}`;
      // The player's own webmail, then any resident's.
      if (game.p.email && game.p.email.toLowerCase() === email && game.p.emailPw === pass) return { setSession: { host, data: { player: true } }, goto: host + '/inbox' };
      const sim = game.world.sim;
      const person = sim.order.map(id => sim.people[id]).find(p => p.email === email && p.emailPw === pass);
      if (person) return { setSession: { host, data: { personId: person.id } }, goto: host + '/inbox' };
      return { goto: host + '/?err=1' };
    }
    if (action === 'compose') {
      const sess = req.sessions[host];
      const who = mailWho(game, sess);
      if (!who) return { goto: host + '/?err=1' };
      const to = (f.to || '').trim(), subj = (f.subj || '').slice(0, 80), body = (f.body || '').slice(0, 2000);
      if (!to) return { goto: host + '/compose?err=' + encodeURIComponent('Enter a recipient.') };
      // Player sends (and may get a reply); a cracked NPC account sends as them.
      const res = who.player ? game.playerSendEmail(to, subj, body) : game.sendEmail(who.email, to, subj, body);
      if (!res || !res.ok) return { goto: host + '/compose?err=' + encodeURIComponent('No account at that address.') + '&to=' + encodeURIComponent(to) };
      return { goto: host + '/compose?sent=1' };
    }
    return { goto: host };
  },
});
// Resolve the mailbox for a session: the player's own, or a resident's.
function mailWho(game, sess) {
  if (!sess) return null;
  if (sess.player) return { player: true, email: game.p.email, inbox: game.s.player.mail, sent: game.s.player.sent };
  if (sess.personId != null) { const p = game.world.sim.people[sess.personId]; return p ? { personId: p.id, email: p.email, inbox: p.mail, sent: p.sent } : null; }
  return null;
}
function mailDate(msg) { if (msg.t == null) return ''; const f = C.fmt(msg.t); return f.date; }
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
