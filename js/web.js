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
import { COMMUNITY_HOST, BOARDS, communityPost } from './community.js';
import { SOCIAL_HOST, SOCIAL_TAGLINE, socialProfile, socialProfiles, socialAction } from './social.js';
import { CLASSIFIED_HOST, CATEGORIES, classifiedListings, classifiedAction } from './classifieds.js';
import { BLOG_HOST, blogSite, blogSites, blogAction } from './blogs.js';
import { businessPublic, reviewAverage } from './business-public.js';
import { TECH_HOST, TOPICS, technicalAction, technicalReferences, technicalReference, technicalExamples } from './technical.js';
import * as C from './clock.js';
import { hostingStatus, recordWebVisit } from './web-hosting.js';
import { publicReference } from './public-links.js';
import { SEARCH_CATEGORIES, SEARCH_PAGE_SIZE, categoryFor, rankSearch, resultExcerpt } from './search.js';
import { CRYPTO } from './crypto.js';
import { UNDERGROUND } from './underground.js';
import { FACTIONS, standingLabel } from './factions.js';
import { PARTS, SLOTS } from './rig.js';
import { REPOSITORY_HOST,release,downloadRelease } from './software-repository.js';
import { publicUtilities,downloadUtility,downloadUtilitySource } from './software-public.js';
import { packageVersions } from './software-state.js';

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
  let query = Object.create(null), qs = '';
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
  if(!game.livingOnline())return page(req,'Offline',chrome('PRESTIGE OS / OFFLINE','<p>Click the wireless icon in the taskbar to establish an internet connection.</p>'),{bookmarkable:false,ok:false});
  if (!req.host) return page(req, 'Bad Connection', `<div class="wpad"><p class="wdim">Type an address, or search.</p></div>`);
  const status=hostingStatus(game,req.host);
  if(!status.ok)return offline(req);
  if(status.managed&&status.host!==req.host){req.host=status.host;req.url=status.host+(req.path==='/'?'':req.path)+(req.qs?'?'+req.qs:'');}
  for (const h of handlers) {
    const ctx = h.match(game, req.host);
    if (ctx) { req.ctx = ctx; const p = h.render(game, req); p.host = req.host; p.url = req.url; if(p.ok){recordWebVisit(game,status);const ref=publicReference(game,req.url);if(ref)p.body+='<div class="wpad">'+link(SOCIAL_HOST+'?share='+encodeURIComponent(ref.url),'Share on Statusphere')+'</div>';} return p; }
  }
  return offline(req);
}

export function submit(game, host, action, fields, sessions = {}) {
  if(!game.livingOnline())return {goto:host};
  const status=hostingStatus(game,host);if(!status.ok)return {goto:host};
  if(status.managed)host=status.host;
  for (const h of handlers) {
    const ctx = h.match(game, host);
    if (ctx && h.submit) return h.submit(game, { host, ctx, sessions }, action, fields) || { goto: host };
  }
  return { goto: host };
}

function searchIndex(game) {
  let out = [];const availability=new Map();
  const online=url=>{const host=hostOf(url);if(!availability.has(host))availability.set(host,hostingStatus(game,host).ok);return availability.get(host);};
  for (const h of handlers) if (h.index) { try { out = out.concat((h.index(game) || []).filter(e=>online(e.url)).map(e=>({...e,category:e.category||categoryFor(h.id,e.url)}))); } catch { } }
  return out;
}

function page(req, title, body, extra) { return { ok: true, title, body, host:req.host, url:req.url, bookmarkable: true, ...extra }; }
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
    const q=(req.query.q||'').trim().slice(0,200);
    const category=Object.hasOwn(SEARCH_CATEGORIES,req.query.category)?req.query.category:'all';
    const sort=req.query.sort==='recent'?'recent':'relevance';
    const url=(cat=category,order=sort,p=1)=>SEARCH_HOST+'?q='+encodeURIComponent(q)+'&category='+cat+'&sort='+order+'&page='+p;
    const box='<form data-action="search" class="wsearch"><input name="q" value="'+esc(q)+'" maxlength="200" placeholder="Search the net" autocomplete="off"><input type="hidden" name="category" value="'+category+'"><input type="hidden" name="sort" value="'+sort+'"><button type="submit">Search</button></form>';
    if(!q){
      const sites=[[DIR_HOST,'City Directory'],[COMMUNITY_HOST,'TownSquare'],[SOCIAL_HOST,'Statusphere'],[CLASSIFIED_HOST,'LocalPost'],[BLOG_HOST,'OpenPages'],[TECH_HOST,'Stackline'],[REPOSITORY_HOST,'Software Depot'],[newsHost(game),'The Dispatch'],['rebyte.market','ReByte'],['circuitdirect.shop','CircuitDirect']];
      return page(req,'WebSeek',chrome('WebSeek','<div class="whome"><div class="wlogo">WebSeek</div>'+box+'<p class="wdim">Search the public internet.</p><p>'+sites.map(([u,t])=>link(u,t)).join(' · ')+'</p><p class="wdim">Try a name, an exact phrase in quotes, or site:stackline.net.</p></div>'));
    }
    const found=rankSearch(searchIndex(game),q,{category,sort});
    const pages=Math.max(1,Math.ceil(found.total/SEARCH_PAGE_SIZE));
    const current=Math.max(1,Math.min(pages,Math.floor(Number(req.query.page)||1)));
    const from=(current-1)*SEARCH_PAGE_SIZE;
    const tabs=Object.entries(SEARCH_CATEGORIES).map(([id,name])=>id===category?'<strong>'+esc(name)+' ('+(found.counts[id]||0)+')</strong>':link(url(id,sort),name+' ('+(found.counts[id]||0)+')')).join(' · ');
    const controls='<p>'+tabs+'</p><p class="wdim">Sort: '+(sort==='relevance'?'<strong>Relevance</strong>':link(url(category,'relevance'),'Relevance'))+' · '+(sort==='recent'?'<strong>Newest</strong>':link(url(category,'recent'),'Newest'))+'</p>';
    const rows=found.results.slice(from,from+SEARCH_PAGE_SIZE).map(e=>'<div class="wresult">'+link(e.url,e.title,'wrtitle')+'<div class="wrurl">'+esc(e.url)+'</div><div class="wdim">'+esc(SEARCH_CATEGORIES[e.category])+(Number.isFinite(e.minute)?' · '+esc(C.fmt(e.minute).long):'')+(e.complete?'':' · Partial match')+'</div><div class="wrsnip">'+esc(resultExcerpt(e,q))+'</div></div>').join('');
    const pagination=found.total?'<p class="wdim">Showing '+(from+1)+'–'+Math.min(from+SEARCH_PAGE_SIZE,found.total)+' of '+found.total+' results · Page '+current+' of '+pages+'</p><p>'+(current>1?link(url(category,sort,current-1),'Previous')+' · ':'')+(current<pages?link(url(category,sort,current+1),'Next'):'')+'</p>':'<p class="wdim">No results for "'+esc(q)+'". Try fewer terms, another category or a different site.</p>';
    return page(req,q+' — WebSeek',chrome('WebSeek',box+controls+'<div class="wresults">'+rows+pagination+'</div>'));
  },
  submit(game,req,action,f){
    if(action!=='search')return {goto:SEARCH_HOST};
    const category=Object.hasOwn(SEARCH_CATEGORIES,f.category)?f.category:'all';
    const sort=f.sort==='recent'?'recent':'relevance';
    return {goto:SEARCH_HOST+'?q='+encodeURIComponent(String(f.q||'').trim().slice(0,200))+'&category='+category+'&sort='+sort};
  }
});

// ===================== directory (white pages) =====================
registerSite({
  id: 'directory',
  match: (game, host) => host === DIR_HOST ? {} : null,
  index: (game) => [{ url: DIR_HOST, title: 'City Directory', snippet: 'Residents and businesses of ' + game.world.sim.town + '.', text: 'directory white pages residents businesses people phone listings' }, ...game.world.sim.order.map(id=>game.world.sim.people[id]).filter(p=>p?.full).map(p=>({url:DIR_HOST+'/person/'+p.id,title:p.full+' — City Directory',text:p.full+' '+(employerName(game.world.sim,p)||'')+' '+(p.employer?roleName(p):'')+' '+(p.email||''),snippet:employerName(game.world.sim,p)?'Works at '+employerName(game.world.sim,p):'Public resident listing'}))],
  render(game, req) {
    const sim = game.world.sim;
    const brand = 'City Directory';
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
        ...(socialProfile(game,p.id)?[['Statusphere',link(SOCIAL_HOST+'/profile/'+p.id,'Public profile')]]:[]),
        ...(blogSite(game,p.id)?[['Website',link(BLOG_HOST+'/site/'+p.id,blogSite(game,p.id).title)]]:[]),
      ];
      return page(req, brand + ' — ' + p.full, chrome(brand, `<h1>${esc(p.full)}</h1><table class="wtable">${rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table><p class="wdim">Public listing. Contact details only.</p>`, nav));
    }
    return page(req, brand, chrome(brand, `<div class="whome"><div class="wlogo">City Directory</div><p>The public directory of ${esc(sim.town)}.</p>${search}<p>${link(DIR_HOST + '/orgs', 'Browse businesses')} · ${link(DIR_HOST + '/people', 'Browse residents')}</p></div>`, nav));
  },
  submit(game, req, action, f) { return { goto: DIR_HOST + '/find?q=' + encodeURIComponent((f.q || '').trim()) }; },
});

// ===================== business websites =====================
registerSite({
  id: 'business',
  match: (game, host) => { const o = orgForHost(game, host); return (o && o.kind !== 'bank') ? { org: o } : null; },
  index: (game) => Object.values(game.world.sim.orgs).filter(o => o.kind !== 'bank').flatMap(o => {
    const pub=businessPublic(game,o.id);
    return [{url:o.domain,title:o.name,snippet:`${o.label} in ${game.world.sim.town}.`,text:`${o.name} ${o.label} ${o.kind} business company`},
      ...pub.news.map(n=>({url:o.domain+'/news?id='+n.id,title:n.title+' — '+o.name,text:n.body,snippet:n.body.slice(0,140),minute:n.minute})),
      ...(pub.reviews.length?[{url:o.domain+'/reviews',title:'Customer reviews — '+o.name,text:pub.reviews.map(r=>(game.world.sim.people[r.author]?.full||'Resident')+' '+r.product+' '+r.body).join(' '),snippet:pub.reviews.length+' published customer reviews',minute:pub.reviews[0]?.minute}]:[])];
  }),
  render(game, req) {
    const o = req.ctx.org, sim = game.world.sim;
    const hasShop = (o.products && o.products.length) || o.kind === 'tech';
    const nav = link(o.domain, 'Home') + ' · ' + (hasShop ? link(o.domain + '/shop', 'Shop') + ' · ' : '') + link(o.domain + '/team', 'Team') + ' · ' + link(o.domain + '/contact', 'Contact') + ' · ' + link(o.domain+'/news','News') + ' · ' + link(o.domain+'/reviews','Reviews');
    const pub=businessPublic(game,o.id), avg=reviewAverage(game,o.id);
    if(req.path==='/news'){
      const selected=req.query.id?pub.news.filter(n=>String(n.id)===req.query.id):pub.news;
      if(req.query.id&&!selected.length)return offline(req);
      const rows=selected.map(n=>'<div class="wart"><h3>'+esc(n.title)+'</h3><p class="wdim">'+esc(C.fmt(n.minute).long)+' · '+(n.source==='company'?'Company announcement':'Public news report')+'</p><p>'+esc(n.body)+'</p><p>'+(n.source==='company'?link(o.domain+'/shop','Current catalogue'):link(newsHost(game),'The Dispatch'))+'</p></div>').join('');
      return page(req,o.name+' — News',chrome(o.name,'<h1>News &amp; announcements</h1>'+(rows||'<p class="wdim">No announcements yet.</p>'),nav));
    }
    if(req.path==='/reviews'){
      const rows=pub.reviews.map(r=>{
        const p=sim.people[r.author];
        return '<div class="wart"><h3>'+esc(stars(r.rating/5))+' · '+esc(r.product)+'</h3><p class="wdim">'+(p?link(DIR_HOST+'/person/'+p.id,p.full):'Resident')+' · '+esc(C.fmt(r.minute).long)+' · Verified purchase</p><p>'+esc(r.body)+'</p></div>';
      }).join('');
      return page(req,o.name+' — Reviews',chrome(o.name,'<h1>Customer reviews</h1>'+(avg===null?'<p class="wdim">No published reviews yet.</p>':'<p>'+avg.toFixed(1)+' / 5 · '+pub.reviews.length+' recent reviews</p>')+'<p class="wdim">Reviews are optional customer posts; the overall business reputation is calculated separately.</p>'+rows,nav));
    }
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
    const rep = o.commerce ? `<p class="wdim">Business reputation: ${stars(o.commerce.reputation)}</p>` : '';
    return page(req, o.name, chrome(o.name, `<div class="whero"><h1>${esc(o.name)}</h1><p class="wtag">${esc(o.label)}</p></div><p>${esc(blurb)}</p>${rep}${avg===null?'': '<p>'+link(o.domain+'/reviews',avg.toFixed(1)+' / 5 · '+pub.reviews.length+' recent customer reviews')+'</p>'}<p>${hasShop ? link(o.domain + '/shop', 'Visit the shop') + ' · ' : ''}${link(o.domain + '/team', 'Meet the team')} · ${link(o.domain + '/contact', 'Get in touch')}</p>`, nav));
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
    return page(req, brand, chrome(brand, `<h1>${esc(bank.name)}</h1><p class="wdim">Signed in as ${esc(holder)}. Savings rate: ${(game.bankRates().savings * 100).toFixed(2)}% annually · central bank benchmark: ${(game.bankRates().base * 100).toFixed(2)}%.</p><div class="waccts">${cards || '<p class="wdim">No accounts.</p>'}</div><p>${link(bank.domain + '/transfer', 'Move money')} · ${link(bank.domain + '/loans', 'Loans')}</p>`, nav), { bookmarkable: false });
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

// ===================== HushX crypto exchange =====================
// A functional exchange over the HushCoin market. Fiat moves through the ledger;
// crypto balances live in wallets. Every order previews its fee and the final
// amount before the player confirms.
function nulSpark(hist) {
  if (!hist || hist.length < 2) return '<p class="wdim">Not enough history yet.</p>';
  const pts = hist.slice(-60), ps = pts.map(h => h.p), min = Math.min(...ps), max = Math.max(...ps);
  const W = 520, H = 120, pad = 6;
  const x = i => pad + i * (W - 2 * pad) / (pts.length - 1);
  const y = p => H - pad - (max === min ? 0.5 : (p - min) / (max - min)) * (H - 2 * pad);
  const d = pts.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h.p).toFixed(1)}`).join(' ');
  return `<svg class="nulchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}"/></svg><div class="wdim" style="display:flex;justify-content:space-between"><span>$${min.toFixed(2)}</span><span>last ${pts.length} days</span><span>$${max.toFixed(2)}</span></div>`;
}
function nulLogin(req, err) {
  const msg = err ? `<p class="werr">${esc(err)}</p>` : '';
  return page(req, 'HushX', chrome('HushX', `<div class="whome"><div class="wlogo">HushX</div><p class="wdim">The HushCoin exchange. Sign in to trade.</p>${msg}<form data-action="login" class="wform"><label>Username<input name="user" autocomplete="off"></label><label>Password<input name="pass" type="password" autocomplete="off"></label><button type="submit">Sign in</button></form></div>`));
}
registerSite({
  id: 'exchange',
  match: (game, host) => host === CRYPTO.exHost ? {} : null,
  index: (game) => [{ url: CRYPTO.exHost, title: 'HushX — HushCoin exchange', snippet: `Buy and sell HushCoin (HUSH). Last $${game.s.crypto ? game.s.crypto.price.toFixed(2) : CRYPTO.initPrice}.`, text: 'hushx hushcoin hush crypto cryptocurrency exchange buy sell trade market' }],
  render(game, req) {
    const host = req.host, cr = game.s.crypto;
    if (!req.sessions[host] || !req.sessions[host].player) return nulLogin(req, req.query.err ? 'Incorrect username or password.' : '');
    const price = cr.price;
    const nav = link(host, 'Trade') + ' · ' + link(host + '/chart', 'Chart') + ' · ' + `<a class="wl" data-action="logout">Sign out</a>`;
    const ex = game.wallet(cr.player.exWallet);
    const banner = `<div class="nulticker"><span class="wlogo" style="font-size:20px">HUSH</span> <b>$${price.toFixed(2)}</b> <span class="wdim">· your exchange balance ${game.fmtNul(ex.balance)} (~$${Math.round(game.fiatOf(ex.balance)).toLocaleString()})</span></div>`;
    if (req.path === '/chart') return page(req, 'HushX — Chart', chrome('HushX', `${banner}<h2>HushCoin price</h2>${nulSpark(cr.history)}`, nav), { bookmarkable: false });
    // Buy preview + confirm
    if (req.path === '/buy') {
      const amt = Math.max(0, Math.round(+req.query.amt || 0));
      const q = game.quoteBuy(amt);
      return page(req, 'HushX — Buy', chrome('HushX', `${banner}<h2>Buy HUSH</h2><table class="wtable"><tr><th>Spend</th><td class="wnum">$${q.fiat.toLocaleString()}</td></tr><tr><th>Fee (${Math.round(CRYPTO.buyFee * 100)}%)</th><td class="wnum">$${q.fee.toLocaleString()}</td></tr><tr><th>Fill price</th><td class="wnum">$${q.execPrice.toFixed(2)}</td></tr><tr><th>You receive</th><td class="wnum wpos">${game.fmtNul(q.nulOut)} HUSH</td></tr></table><form data-action="buy" class="winline"><input type="hidden" name="amt" value="${q.fiat}"><button type="submit">Confirm purchase</button></form><div style="margin-top:8px">${link(host, '← Back')}</div>`, nav), { bookmarkable: false });
    }
    // Sell preview + confirm
    if (req.path === '/sell') {
      const nul = Math.max(0, +req.query.amt || 0);
      const nits = game._nits(nul);
      const q = game.quoteSell(nits);
      return page(req, 'HushX — Sell', chrome('HushX', `${banner}<h2>Sell HUSH</h2><table class="wtable"><tr><th>Sell</th><td class="wnum">${game.fmtNul(nits)} HUSH</td></tr><tr><th>Fill price</th><td class="wnum">$${q.execPrice.toFixed(2)}</td></tr><tr><th>Gross</th><td class="wnum">$${q.gross.toLocaleString()}</td></tr><tr><th>Fee (${Math.round(CRYPTO.sellFee * 100)}%)</th><td class="wnum">$${q.fee.toLocaleString()}</td></tr><tr><th>You receive</th><td class="wnum wpos">$${q.net.toLocaleString()}</td></tr></table><form data-action="sell" class="winline"><input type="hidden" name="amt" value="${nul}"><button type="submit">Confirm sale</button></form><div style="margin-top:8px">${link(host, '← Back')}</div>`, nav), { bookmarkable: false });
    }
    // Dashboard
    const note = req.query.ok ? `<p class="wok">${esc(req.query.ok)}</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
    const wopts = game.playerWallets().map(w => `<option value="${w.id}">${esc(w.label)} · ${esc(w.addr)} (${game.fmtNul(w.balance)})</option>`).join('');
    const hist = ex.history.slice().reverse().slice(0, 12).map(h => { const f = C.fmt(h.t); return `<tr><td class="wdim">${esc(f.date)}</td><td>${esc(h.desc)}</td><td class="wnum ${h.amt < 0 ? 'wneg' : 'wpos'}">${h.amt < 0 ? '−' : '+'}${game.fmtNul(Math.abs(h.amt))}</td></tr>`; }).join('') || `<tr><td colspan="3" class="wdim">No activity yet.</td></tr>`;
    const body = `${banner}${note}
      <div class="nulgrid">
        <div class="nulcard"><h3>Buy HUSH</h3><form data-action="buyq" class="wform"><label>Spend (USD)<input name="amt" inputmode="numeric" placeholder="e.g. 500"></label><button type="submit">Preview</button></form></div>
        <div class="nulcard"><h3>Sell HUSH</h3><form data-action="sellq" class="wform"><label>Sell (HUSH)<input name="amt" inputmode="decimal" placeholder="e.g. 5"></label><button type="submit">Preview</button></form></div>
      </div>
      <h3>Move HUSH between your wallets</h3>
      <form data-action="move" class="wform"><label>From<select name="from">${wopts}</select></label><label>To address<input name="to" autocomplete="off" placeholder="NUL1…"></label><label>Amount (HUSH)<input name="amt" inputmode="decimal"></label><button type="submit">Send (${Math.round(CRYPTO.transferFee * 100)}% fee)</button></form>
      <p class="wdim">Deposit to the exchange by sending to ${esc(ex.addr)}. Withdraw by sending from here to one of your wallets.</p>
      <h3>Recent exchange activity</h3><table class="wtable"><tr><th>Date</th><th>Detail</th><th>Amount</th></tr>${hist}</table>
      <p class="wdim">Exchange reserves: ${game.fmtNul(cr.exchange.nulReserve)} HUSH · $${Math.round(game.acctBalance(cr.fiatAcct)).toLocaleString()} cash.</p>`;
    return page(req, 'HushX', chrome('HushX', body, nav), { bookmarkable: false });
  },
  submit(game, req, action, f) {
    const host = req.host, cr = game.s.crypto;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim().toLowerCase(), pass = f.pass || '';
      if (user === (game.p.user || '').toLowerCase() && pass === game.p.exPw) return { setSession: { host, data: { player: true } }, goto: host };
      return { goto: host + '/?err=1' };
    }
    if (!req.sessions[host] || !req.sessions[host].player) return { goto: host + '/?err=1' };
    if (action === 'buyq') return { goto: host + '/buy?amt=' + encodeURIComponent(Math.max(0, Math.round(+f.amt || 0))) };
    if (action === 'sellq') return { goto: host + '/sell?amt=' + encodeURIComponent(Math.max(0, +f.amt || 0)) };
    if (action === 'buy') { const res = game.buyCrypto(Math.round(+f.amt || 0)); return { goto: host + '/?' + (res.ok ? 'ok=' + encodeURIComponent(`Bought ${game.fmtNul(res.nulOut)} HUSH.`) : 'err=' + encodeURIComponent(res.err)) }; }
    if (action === 'sell') { const res = game.sellCrypto(game._nits(+f.amt || 0)); return { goto: host + '/?' + (res.ok ? 'ok=' + encodeURIComponent(`Sold for $${res.net.toLocaleString()}.`) : 'err=' + encodeURIComponent(res.err)) }; }
    if (action === 'move') { const res = game.cryptoTransfer(f.from, (f.to || '').trim(), game._nits(+f.amt || 0)); return { goto: host + '/?' + (res.ok ? 'ok=' + encodeURIComponent(`Sent ${game.fmtNul(res.recv)} HUSH (fee ${game.fmtNul(res.fee)}).`) : 'err=' + encodeURIComponent(res.err)) }; }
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
  index: (game) => [{ url: newsHost(game), title: `The ${game.world.sim.town} Dispatch`, snippet: 'Daily news for ' + game.world.sim.town + '.', text: `news newspaper dispatch ${game.world.sim.town}` }, ...(game.s.news||[]).map(e=>({url:newsHost(game)+'/ed/'+e.idx,title:'The '+game.world.sim.town+' Dispatch — '+e.date,text:e.items.map(i=>i.h+' '+i.b).join(' '),snippet:e.items[0]?.b||'',minute:e.idx*C.DAY+C.PAPER_MIN}))],
  render(game, req) {
    const sim = game.world.sim;
    const brand = `The ${sim.town} Dispatch`;
    const eds = game.s.news || [];
    const m = req.path.match(/^\/ed\/(\d+)/);
    const ed = m ? eds.find(e => e.idx === +m[1]) : eds[0];
    if (!ed) return page(req, brand, chrome(brand, `<div class="wlogo">${esc(brand)}</div><p class="wdim">No editions yet. The first paper comes out at 5am.</p>`));
    if(!ed.read){ed.read=true;game.save?.();}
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


// ===================== Accomplice: private fictional underground =====================
registerSite({
  id:'relay', match:(game,host)=>(host===UNDERGROUND.host||host===UNDERGROUND.legacyHost)?{}:null,
  // Intentionally omitted from public search indexing.
  render(game,req){
    const u=game.s.underground,p=u.player,host=UNDERGROUND.host;
    const notice=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':req.query.ok?'<p class="wpos">'+esc(req.query.ok)+'</p>':'';
    if(!p.invited)return page(req,'Accomplice',chrome('ACCOMPLICE / PRIVATE', '<p class="wdim">Invitation required. No public registration.</p>'));
    if(!p.joined)return page(req,'Accomplice',chrome('ACCOMPLICE / PRIVATE',notice+'<h2>Choose an alias</h2><p class="wdim">Your invitation is valid. This is your persistent identity within Accomplice.</p><form class="wform" data-action="join"><label>Alias<input name="alias" maxlength="16" autocomplete="off"></label><button type="submit">Join Accomplice</button></form>'));
    const nav=[link(host,'Forum'),link(host+'/market','Market'),link(host+'/members','Members'),link(host+'/factions','Factions'),link(host+'/work','Contracts'),link(host+'/tools','Tools'),...(u.mentor?.invitation?[link(host+'/signal','Sealed signal')]:[])].join(' · ');
    let body='<p class="wdim">Signed in as '+esc(p.alias)+' · reputation '+p.rep+'</p>'+notice;
    if(req.path==='/signal'){
      const m=u.mentor;
      body+='<h2>Sealed communications exercise</h2><p class="wdim">Accomplice records only. Private, optional, independent of your contracts.</p>';
      if(!m?.invitation)body+='<p class="wdim">No sealed signal available.</p>';
      else if(m.revealed){
        const h=game.mentorActor(),person=game.world.sim.people[h?.personId];
        body+='<div class="nulcard"><h3>Verified identity</h3><p>'+esc(h?.alias||'')+' · '+esc(person?.full||'')+'</p><p class="wpos">Anonymous contact verified. This identity is known only to you.</p></div>';
      }else if(!game.mentorAccess())body+='<p class="werr">Use your assembled desktop with personal wired internet to continue.</p>';
      else {
        const q=game.mentorPuzzle();
        if(!q)body+='<p class="werr">Signal record unavailable.</p>';
        else if(m.stage===0){
          body+='<h3>1. Correlate the anonymous signal</h3><p>These three receipts arrived out of order. Put their two-symbol fragments in sequence 1, 2, 3, then find the matching relay seal in the directory.</p><table class="wtable"><tr><th>Receipt sequence</th><th>Fragment</th></tr>'+q.slips.map(s=>'<tr><td>'+s.order+'</td><td>'+esc(s.fragment)+'</td></tr>').join('')+'</table><table class="wtable"><tr><th>Accomplice alias</th><th>Seal</th></tr>'+q.routes.map(r=>'<tr><td>'+esc(r.alias)+'</td><td>'+esc(r.seal)+'</td></tr>').join('')+'</table><form class="wform" data-action="mentor-route"><label>Matching alias<select name="answer"><option value="">Select a route</option>'+q.routes.map(r=>'<option>'+esc(r.alias)+'</option>').join('')+'</select></label><button type="submit">Verify route</button></form>';
        }else{
          body+='<h3>2. Verify the sealed resident record</h3><p>Correlated alias: '+esc(q.route.alias)+'</p><p>Sealed response: <b>'+esc(q.encoded)+'</b></p><p>The invented seal codec alternates symbols from two halves. Read positions 1, 3, 5 followed by 2, 4, 6 to recover the original seal. Compare it with these local resident records.</p><table class="wtable"><tr><th>Resident</th><th>Record seal</th></tr>'+q.records.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.seal)+'</td></tr>').join('')+'</table><form class="wform" data-action="mentor-identity"><label>Reconstructed seal<input name="answer" maxlength="6" autocomplete="off"></label><button type="submit">Verify identity</button></form>';
        }
      }
    }else if(req.path==='/work'){
      body+='<h2>Contract exchange</h2><p>Accept up to three contracts. The terminal jobs and submit commands use this same board. '+link(host+'/tools','Basic tools')+' · '+link(host+'/market','Accomplice market')+'</p>';
      const form=(action,j,label,extra='')=>'<form class="wform" data-action="contract-'+action+'"><input type="hidden" name="id" value="'+j.id+'">'+extra+'<button type="submit">'+esc(label)+'</button></form>';
      const card=(j,active)=>{
        let html='<div class="nulcard"><h3>#'+j.id+' '+esc(j.title)+'</h3><p>'+esc(game.rewardText(j))+' · security '+j.sec+'/5 · '+esc(j.where)+'</p>';
        if(game.beginnerContract(j))html+='<p class="wpos">Beginner · direct route · starter tools</p>';
        if(j.sponsor)html+='<p class="wpos">Switchboard · private referral</p>';
        if(game.advancedJob(j))html+='<p class="wdim">'+esc(game.operationTime(j))+(active?' · Stage '+(j.stage+1):' · '+Math.round(j.duration/60)+' game hours after acceptance')+'</p>';
        html+='<p style="white-space:pre-wrap">'+esc(j.desc)+'</p>';
        if(active){
          if(j.type==='creds'||game.advancedJob(j)&&j.stage===0)html+=form('submit',j,'Submit','<label>'+esc(j.type==='creds'?'Password':'Observed service version')+'<input name="answer" maxlength="256" autocomplete="off"></label>');
          if(j.type==='audit'&&j.stage===1)html+=form('remediate',j,'Complete remediation');
          html+=form('drop',j,'Drop contract');
        }else{
          html+=form('accept',j,'Accept contract');
          if(game.advancedJob(j)&&j.currency==='fiat'&&!j.negotiated)html+=form('negotiate',j,'Request +15%');
        }
        return html+'</div>';
      };
      const J=game.s.jobs;
      body+='<h2>Active ('+J.active.length+'/3)</h2>'+(J.active.map(j=>card(j,true)).join('')||'<p class="wdim">No active contracts.</p>')+'<h2>Open</h2>'+(J.open.map(j=>card(j,false)).join('')||'<p class="wdim">No offers available.</p>');
      if(J.history?.length)body+='<h2>Recent operations</h2>'+J.history.slice(0,8).map(h=>'<p>'+esc(h.title)+' · '+esc(h.status)+'</p>').join('');
    }else if(req.path==='/tools'){
      body+='<h2>Basic software tools</h2><p>Checking: $'+game.p.money.toLocaleString()+' · '+link(host+'/work','Contracts')+'</p>';
      for(const it of game.softwareCatalog())body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p>'+esc(it.desc)+'</p>'+(it.installed?'<p class="wpos">Installed</p>':'<form class="wform" data-action="tool-buy"><input type="hidden" name="id" value="'+esc(it.id)+'"><button type="submit">Buy $'+it.price+'</button></form>')+'</div>';
    }else if(req.path==='/market'){
      const wallets=game.playerWallets().filter(w=>w.type!=='cold').map(w=>'<option value="'+esc(w.id)+'">'+esc(w.label)+' · '+game.fmtNul(w.balance)+' HUSH</option>').join('');
      body+='<h2>Software market</h2><p class="wdim">Fixed HUSH prices. No additional merchant payment fee. Licences are installed immediately.</p>';
      for(const it of game.undergroundListings()){
        body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p>Seller: '+esc(it.alias)+' · '+it.price+' HUSH</p>'+(game.hasItem(it.id)?'<p class="wpos">Installed</p>':'<form class="wform" data-action="purchase"><input type="hidden" name="item" value="'+esc(it.id)+'"><label>Pay from<select name="wallet">'+wallets+'</select></label><button type="submit">Buy for '+it.price+' HUSH</button></form>')+'</div>';
      }
      body+='<h2>Intelligence reports</h2><p class="wdim">Reports are dated observations of simulated networks and may become outdated.</p>';
      const reports=game.undergroundIntelListings();
      if(!reports.length)body+='<p class="wdim">No current reports available.</p>';
      for(const it of reports){
        const h=u.actors[it.seller];
        body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p>'+esc(h.alias)+' · '+it.price+' HUSH · '+esc(C.fmt(it.day*C.DAY).date)+'</p><form class="wform" data-action="intel"><input type="hidden" name="item" value="'+esc(it.id)+'"><label>Pay from<select name="wallet">'+wallets+'</select></label><button type="submit">Buy report</button></form></div>';
      }
      body+='<h2>Purchased reports</h2>';
      for(const it of p.intel)body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p class="wdim">'+esc(it.alias)+' · '+esc(C.fmt(it.day*C.DAY).date)+'</p><p>'+esc(it.note)+'</p><p>Observed address: '+esc(it.target)+' · Security '+it.security+' · Exposed services '+it.ports+'</p></div>';
      body+='<p>'+link(CRYPTO.exHost,'Open HushX exchange')+'</p>';
    }else if(req.path==='/factions'){
      const f=game.s.factions;
      body+='<h2>Collectives &amp; standing</h2><p class="wdim">Independent relationships, not a universal score. No required membership or exclusive allegiance. Basic contracts and security remain available regardless of standing.</p>';
      const form=(action,label,extra='')=>'<form class="wform" data-action="'+action+'">'+extra+'<button type="submit">'+label+'</button></form>';
      for(const [id,spec] of Object.entries(FACTIONS)){
        const score=game.factionStanding(id),members=Object.values(u.actors).filter(h=>game.factionOf(h)===id).map(h=>esc(h.alias)).join(', ');
        body+='<div class="nulcard"><h3>'+esc(spec.name)+'</h3><p>'+esc(spec.focus)+' · '+esc(standingLabel(score))+' ('+score+'/100)</p><p class="wdim">'+esc(spec.description)+' Members: '+members+'</p>';
        if(id==='cipher'){
          const shareable=game.factionShareable();
          if(shareable.length)body+=form('share-reference','Contribute reference','<label>Verified library reference<select name="key">'+shareable.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('')+'</select></label>');
          else body+='<p class="wdim">Discover a new library reference through gameplay or background research to contribute.</p>';
          body+='<p class="wdim">Known (15): request an undiscovered reference every 14 days.</p>';
          if(score>=15)body+=form('request-reference','Request research reference');
        }else if(id==='switchboard'){
          body+='<p class="wdim">Deliver commissions to gain standing. Known (15): one extra client-backed referral every seven days. Dropping an accepted referral damages trust.</p>';
          if(score>=15)body+=form('request-referral','Request private referral');
        }else{
          body+='<p class="wdim">Earn standing for distinct hardened devices, backup and containment milestones, or stopping detected rival operations. Known (15): apply a convenient protective preset (all underlying controls are already free).</p>'+form('certify-security','Submit security review');
          if(score>=15)body+=form('apply-hardening','Apply protection preset');
        }
        body+='</div>';
      }
      body+='<h2>Relations between collectives</h2><table class="wtable"><tr><th>Collectives</th><th>Relationship</th></tr>';
      const ids=Object.keys(FACTIONS);
      for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
        const a=ids[i],b=ids[j],n=game.factionRelation(a,b);
        body+='<tr><td>'+esc(FACTIONS[a].name)+' / '+esc(FACTIONS[b].name)+'</td><td>'+(n< -5?'Strained':n<0?'Uneasy':'Neutral')+'</td></tr>';
      }
      body+='</table><h2>Recent standing changes</h2>';
      for(const event of f.events.slice(0,12))body+='<p class="wdim">'+esc(FACTIONS[event.id].name)+' · '+(event.delta>0?'+':'')+event.delta+' · '+esc(event.reason)+'</p>';
    }else if(req.path==='/members'){
      body+='<h2>Known aliases</h2><table class="wtable"><tr><th>Alias</th><th>Specialty</th><th>Collective</th><th>Reputation</th></tr>'+Object.values(u.actors).map(h=>'<tr><td>'+esc(h.alias)+'</td><td>'+esc(h.specialty)+'</td><td>'+esc(FACTIONS[game.factionOf(h)]?.name||'Independent')+'</td><td>'+h.reputation+'</td></tr>').join('')+'</table><p class="wdim">Real identities and private capabilities are not public.</p>';
    }else{
      body+='<h2>Accomplice discussion</h2><form class="wform" data-action="post"><label>Topic<input name="topic" maxlength="60"></label><label>Message<textarea name="body" maxlength="300" rows="3"></textarea></label><button type="submit">Post</button></form>';
      body+=u.posts.map(x=>'<div class="wart"><div class="warth">'+esc(x.topic)+'</div><p class="wdim">'+esc(x.alias)+' · '+esc(C.fmt(x.day*C.DAY).date)+'</p><div class="wartb">'+esc(x.body)+'</div></div>').join('');
    }
    return page(req,'Accomplice',chrome('ACCOMPLICE / PRIVATE',body,nav));
  },
  submit(game,req,action,f){
    const host=UNDERGROUND.host;
    if(game.s.busted)return {goto:host+'/?err='+encodeURIComponent('This profile has ended.')};
    let result,path='/';
    if(action==='join')result=game.undergroundJoin(f.alias);
    else if(action==='post')result=game.undergroundPlayerPost(f.topic,f.body);
    else if(action.startsWith('contract-')){result=game.contractBoardAction(action.slice(9),Number(f.id),String(f.answer||''));path='/work';}
    else if(action==='tool-buy'){result=game.buySoftware(f.id);path='/tools';}
    else if(action==='purchase'){result=game.undergroundPurchase(f.item,f.wallet);path='/market';}
    else if(action==='intel'){result=game.undergroundBuyIntel(f.item,f.wallet);path='/market';}
    else if(action==='share-reference'){result=game.factionShare(f.key);path='/factions';}
    else if(action==='request-reference'){result=game.factionRequestReference();path='/factions';}
    else if(action==='request-referral'){result=game.factionRequestReferral();path='/factions';}
    else if(action==='certify-security'){result=game.factionCertify();path='/factions';}
    else if(action==='apply-hardening'){result=game.factionHarden();path='/factions';}
    else if(action==='mentor-route'||action==='mentor-identity'){result=game.mentorSubmit(action==='mentor-route'?0:1,f.answer);path='/signal';}
    else return {goto:host};
    if(result.ok)game.save();
    return {goto:host+path+'?'+(result.err?'err='+encodeURIComponent(result.err):'ok='+encodeURIComponent(result.message||(action==='purchase'?'Licence installed.':action==='intel'?'Report added to purchased reports.':action==='join'?'Welcome to Accomplice.':'Posted.')))};
  }
});


// Fictional hardware marketplaces, using authoritative player inventory.
for(const [host,used,name] of [['rebyte.market',true,'ReByte'],['circuitdirect.shop',false,'CircuitDirect']]){
  registerSite({
    id:host,match:(game,h)=>h===host?{}:null,
    index:()=>[{url:host,title:name+' computer parts',text:used?'used discounted PC components buy sell':'new PC parts motherboard RAM CPU GPU power supply'}],
    render(game,req){
      let body='<h2>'+esc(name)+'</h2><p class="wdim">'+(used?'Daily resident listings. Actual condition shown. Uninstalled parts can be resold below.':'New components at 100% condition.')+' Assemble purchased parts in Hardware.</p>';
      if(req.query.err)body+='<p class="werr">'+esc(req.query.err)+'</p>';
      if(req.query.ok)body+='<p class="wpos">'+esc(req.query.ok)+'</p>';
      body+='<p>Checking: $'+game.p.money.toLocaleString()+'</p>';
      const listings=game.rigListings(used);
      for(const slot of SLOTS){
        body+='<h3>'+esc(slot.toUpperCase())+'</h3>';
        for(const p of listings.filter(p=>PARTS[p.model].slot===slot)){
          const m=PARTS[p.model],seller=p.seller&&game.world.sim.people[p.seller];
          body+='<div class="nulcard"><h3>'+esc(m.name)+'</h3><p>Condition '+(p.condition/100).toFixed(1)+'% · '+(m.supply?m.supply+' W rated':m.watts+' W')+(seller?' · Seller: '+esc(seller.full):'')+'</p><form data-action="part-buy" class="wform"><input type="hidden" name="id" value="'+esc(p.id)+'"><button type="submit">Buy $'+p.price+'</button></form></div>';
        }
      }
      if(used){
        body+='<h2>Component buyback</h2>';
        for(const p of Object.values(game.s.rig.parts).filter(p=>!Object.values(game.s.rig.installed).includes(p.id)))body+='<form data-action="part-sell" class="wform"><input type="hidden" name="id" value="'+esc(p.id)+'"><label>'+esc(PARTS[p.model].name)+' · '+(p.condition/100).toFixed(1)+'%</label><button type="submit">Sell $'+game.rigResale(p.id)+'</button></form>';
      }
      return page(req,name,chrome(name,body,link(used?'circuitdirect.shop':'rebyte.market',used?'New parts':'Used parts')));
    },
    submit(game,req,action,f){
      const result=action==='part-buy'?game.rigBuy(used,f.id):used&&action==='part-sell'?game.rigSell(f.id):{err:'Unknown action.'};
      if(result.ok)game.save();
      return {goto:host+'?'+(result.err?'err='+encodeURIComponent(result.err):'ok='+encodeURIComponent(result.message||'Completed.'))};
    }
  });
}

 // ===================== TownSquare public community =====================
registerSite({
  id:'community',match:(game,host)=>host===COMMUNITY_HOST?{}:null,
  index(game){
    return [{url:COMMUNITY_HOST,title:'TownSquare community forums',text:'public discussion town business technology forum computers'},...(game.s.community?.threads||[]).map(t=>({url:COMMUNITY_HOST+'/thread/'+t.id,title:t.title+' — TownSquare',text:t.body+' '+t.author.name+' '+BOARDS[t.board]+' '+t.replies.map(r=>r.body+' '+r.author.name).join(' '),snippet:t.body.slice(0,140),minute:t.replies.at(-1)?.minute??t.minute}))];
  },
  render(game,req){
    const threads=game.s.community?.threads||[];
    const nav=link(COMMUNITY_HOST,'All boards')+' · '+Object.entries(BOARDS).map(([id,name])=>link(COMMUNITY_HOST+'/board/'+id,name)).join(' · ');
    const notice=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':'';
    const who=a=>a.player?esc(a.name)+' (member)':link(DIR_HOST+'/person/'+a.personId,a.name);
    const stamp=m=>esc(C.fmt(m).date+' '+C.fmt(m).time);
    const match=req.path.match(/^\/thread\/(\d+)$/);
    if(match){
      const t=threads.find(x=>String(x.id)===match[1]);
      if(!t)return offline(req);
      const related=t.orgId&&game.world.sim.orgs[t.orgId];
      const source=related?'<p>Business website: '+link(related.domain,related.name)+'</p>':t.topic==='news'?'<p>'+link(newsHost(game),'Read the Dispatch')+'</p>':'';
      const posts=[t,...t.replies].map(p=>'<div class="wart"><p class="wdim">'+who(p.author)+' · '+stamp(p.minute)+'</p><p style="white-space:pre-wrap">'+esc(p.body)+'</p></div>').join('');
      const form=t.replies.length<20?'<form class="wform" data-action="reply"><input type="hidden" name="thread" value="'+t.id+'"><label>Reply<textarea name="body" maxlength="600" rows="4" required></textarea></label><button type="submit">Post reply</button></form>':'<p class="wdim">This thread is full.</p>';
      return page(req,t.title+' — TownSquare',chrome('TownSquare',notice+'<h1>'+esc(t.title)+'</h1>'+source+posts+form,nav));
    }
    const board=req.path.match(/^\/board\/([a-z]+)$/)?.[1];
    if(board&&!Object.hasOwn(BOARDS,board))return offline(req);
    const activity=t=>t.replies.at(-1)?.minute??t.minute;
    const visible=threads.filter(t=>!board||t.board===board).sort((a,b)=>activity(b)-activity(a)||b.id-a.id);
    const rows=visible.map(t=>'<div class="wresult">'+link(COMMUNITY_HOST+'/thread/'+t.id,t.title,'wrtitle')+'<div class="wdim">'+esc(BOARDS[t.board])+' · '+who(t.author)+' · '+stamp(t.minute)+' · '+t.replies.length+' replies</div></div>').join('')||'<p class="wdim">No discussions yet.</p>';
    const form='<form class="wform" data-action="post"><h2>Start a discussion</h2><label>Board<select name="board">'+Object.entries(BOARDS).map(([id,name])=>'<option value="'+id+'"'+(id===board?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label><label>Title<input name="title" maxlength="80" required></label><label>Message<textarea name="body" maxlength="600" rows="4" required></textarea></label><button type="submit">Post discussion</button></form>';
    return page(req,'TownSquare',chrome('TownSquare',notice+'<h1>'+esc(board?BOARDS[board]:'Community discussions')+'</h1>'+rows+form,nav));
  },
  submit(game,req,action,fields){
    if(action!=='post'&&action!=='reply')return {goto:COMMUNITY_HOST};
    const result=communityPost(game,action==='reply'?{thread:fields.thread??'',body:fields.body}:{board:fields.board,title:fields.title,body:fields.body});
    if(result.ok){game.save();return {goto:COMMUNITY_HOST+'/thread/'+result.id};}
    return {goto:COMMUNITY_HOST+'?err='+encodeURIComponent(result.err)};
  }
});

 // ===================== Statusphere =====================
registerSite({
  id:'consensus',match:(game,host)=>host===SOCIAL_HOST?{}:null,
  index(game){
    return [{url:SOCIAL_HOST,title:'Statusphere',text:'social network community profiles posts '+SOCIAL_TAGLINE,snippet:SOCIAL_TAGLINE},
      ...[...socialProfiles(game),...(socialProfile(game,'self')?[socialProfile(game,'self')]:[])].map(p=>({url:SOCIAL_HOST+'/profile/'+p.id,title:p.name+' — Statusphere',text:p.bio+' '+(p.employer?.name||''),snippet:p.bio})),
      ...(game.s.social?.posts||[]).map(p=>({url:SOCIAL_HOST+'/post/'+p.id,title:(socialProfile(game,p.author)?.name||'Member')+' — Statusphere post',text:p.body+' '+(p.reference?.title||'')+' '+p.comments.map(c=>(socialProfile(game,c.author)?.name||'Member')+' '+c.body).join(' '),snippet:p.body.slice(0,140),minute:p.minute}))];
  },
  render(game,req){
    const s=game.s.social||{posts:[],following:[],playerJoined:false};
    const nav=link(SOCIAL_HOST,'Feed')+' · '+link(SOCIAL_HOST+'/people','People')+' · '+link(SOCIAL_HOST+'/following','Following')+' · '+link(SOCIAL_HOST+'/profile/self','My profile');
    const header='<div class="whero"><h1>Statusphere</h1><p class="wtag">'+esc(SOCIAL_TAGLINE)+'</p></div>';
    const notice=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':'';
    const form=(action,label,id,extra='')=>'<form class="wform" data-action="'+action+'">'+(id==null?'':'<input type="hidden" name="id" value="'+esc(id)+'">')+extra+'<button type="submit">'+esc(label)+'</button></form>';
    const textfield=(name,label,max,value='')=>'<label>'+esc(label)+'<textarea name="'+name+'" maxlength="'+max+'" rows="3">'+esc(value)+'</textarea></label>';
    const who=id=>{const p=socialProfile(game,id);return p?link(SOCIAL_HOST+'/profile/'+p.id,p.name):'Member';};
    const stamp=m=>esc(C.fmt(m).date+' '+C.fmt(m).time);
    const join=(ref=null)=>form('join','Create profile',null,(ref?'<p>Join to share '+link(ref.url,ref.title)+'</p><input type="hidden" name="reference" value="'+esc(ref.url)+'">':'')+textfield('bio','Public bio (optional)',160));
    const postCard=(p,detail=false)=>{
      const org=p.orgId&&game.world.sim.orgs[p.orgId];
      let html='<div class="wart"><p>'+who(p.author)+' <span class="wdim">· '+stamp(p.minute)+'</span></p><p style="white-space:pre-wrap">'+esc(p.body)+'</p>';
      if(org)html+='<p>'+link(org.domain,org.name)+'</p>';
      if(p.reference){const ref=publicReference(game,p.reference.url);html+='<p>'+(ref?link(ref.url,ref.title):esc(p.reference.title)+' (currently unavailable)')+'</p>';}
      if(p.eventKey)html+='<p>'+link(newsHost(game),'The Dispatch')+'</p>';
      html+='<p class="wdim"><span data-like-count>'+p.likes.length+' likes</span> · '+link(SOCIAL_HOST+'/post/'+p.id,p.comments.length+' comments')+'</p>';
      if(s.playerJoined)html+=form('like',p.likes.includes('self')?'Unlike':'Like',p.id);
      if(detail){
        html+=p.comments.map(c=>'<div class="wresult"><p>'+who(c.author)+' <span class="wdim">· '+stamp(c.minute)+'</span></p><p style="white-space:pre-wrap">'+esc(c.body)+'</p></div>').join('');
        if(s.playerJoined&&p.comments.length<12)html+=form('comment','Comment',p.id,textfield('body','Comment',400));
      }
      return html+'</div>';
    };
    let body='';
    if(req.path==='/people'){
      const q=(req.query.q||'').trim().toLowerCase();
      const profiles=socialProfiles(game).filter(p=>!q||(p.name+' '+p.bio).toLowerCase().includes(q));
      body='<h2>People</h2><form class="wsearch" data-action="find"><input name="q" value="'+esc(q)+'" placeholder="Find people"><button type="submit">Search</button></form>'+profiles.slice(0,60).map(p=>'<div class="wresult">'+who(p.id)+'<p class="wdim">'+esc(p.bio)+'</p></div>').join('')+(profiles.length>60?'<p class="wdim">Showing 60 of '+profiles.length+' — search to narrow.</p>':'');
    }else if(req.path.startsWith('/profile/')){
      const id=req.path.slice(9),p=socialProfile(game,id);
      if(id==='self'&&!p)body='<h2>Join Statusphere</h2>'+join();
      else if(!p)return offline(req);
      else{
        body='<h2>'+esc(p.name)+'</h2><p>'+esc(p.bio)+'</p>';
        if(p.employer)body+='<p>Works at '+link(p.employer.domain,p.employer.name)+'</p>';
        if(blogSite(game,p.id))body+='<p>'+link(BLOG_HOST+'/site/'+p.id,blogSite(game,p.id).title)+'</p>';
        if(p.player)body+=form('bio','Save profile',null,'<label>Public display name<input name="displayName" maxlength="32" value="'+esc(s.playerName||'')+'" placeholder="'+esc(game.p.user)+'"></label><p class="wdim">Optional display name for Statusphere. Your civilian reputation is shared across ordinary services; your Accomplice identity remains separate.</p>'+textfield('bio','Public bio',160,p.bio));
        else{
          body+='<p>'+link(DIR_HOST+'/person/'+p.id,'City Directory listing')+'</p>';
          if(s.playerJoined)body+=form('follow',s.following.includes(id)?'Unfollow':'Follow',id);
        }
        body+='<h2>Recent posts</h2>'+s.posts.filter(x=>x.author===id).slice(0,30).map(x=>postCard(x)).join('');
      }
    }else if(req.path.startsWith('/post/')){
      const p=s.posts.find(x=>String(x.id)===req.path.slice(6));
      if(!p)return offline(req);
      body=postCard(p,true);
    }else if(req.path==='/'||req.path==='/following'){
      const following=req.path==='/following';
      const posts=s.posts.filter(p=>!following||s.following.includes(p.author)||p.author==='self');
      const shared=publicReference(game,req.query.share);
      const shareFields=req.query.share&&!shared?'<p class="wdim">The shared page is currently unavailable.</p>':shared?'<p>Sharing: '+link(shared.url,shared.title)+'</p><input type="hidden" name="reference" value="'+esc(shared.url)+'">':'';
      body='<h2>'+(following?'Following':'Public feed')+'</h2>'+(s.playerJoined?form('post','Publish',null,shareFields+textfield('body','Share an update',400)):join(shared))+(posts.slice(0,40).map(p=>postCard(p)).join('')||'<p class="wdim">No posts here yet.</p>');
    }else return offline(req);
    return page(req,'Statusphere',chrome('Statusphere',header+notice+body,nav));
  },
  submit(game,req,action,f){
    if(action==='find')return {goto:SOCIAL_HOST+'/people?q='+encodeURIComponent(String(f.q||'').slice(0,100))};
    const result=socialAction(game,action,f);
    if(action==='like'){
      if(!result.ok)return {reactionError:result.err,goto:SOCIAL_HOST+'?err='+encodeURIComponent(result.err)};
      const post=game.s.social.posts.find(p=>String(p.id)===String(f.id));
      game.save();return {reaction:{count:post.likes.length,liked:post.likes.includes('self')},goto:SOCIAL_HOST+result.path};
    }
    if(result.ok){game.save();return {goto:SOCIAL_HOST+result.path};}
    return {goto:SOCIAL_HOST+'?err='+encodeURIComponent(result.err)};
  }
});

 // ===================== LocalPost classifieds =====================
registerSite({
  id:'classifieds',match:(game,host)=>host===CLASSIFIED_HOST?{}:null,
  index(game){
    return [{url:CLASSIFIED_HOST,title:'LocalPost classifieds',text:'local classifieds wanted services community used computers parts',snippet:'Local notices and used hardware listings.'},
      ...classifiedListings(game).map(n=>({url:CLASSIFIED_HOST+'/listing/'+n.id,title:n.title+' — LocalPost',text:n.body+' '+CATEGORIES[n.category]+' '+(n.author==='self'?game.p.user:game.world.sim.people[n.author]?.full||''),snippet:n.body.slice(0,140),minute:n.minute}))];
  },
  render(game,req){
    const listings=classifiedListings(game);
    const nav=link(CLASSIFIED_HOST,'All listings')+' · '+Object.entries(CATEGORIES).map(([id,name])=>link(CLASSIFIED_HOST+'/category/'+id,name)).join(' · ')+' · '+link(CLASSIFIED_HOST+'/mine','My listings');
    const notice=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':req.query.ok?'<p class="wok">'+esc(req.query.ok)+'</p>':'';
    const form=(action,label,id)=>'<form class="wform" data-action="'+action+'"><input type="hidden" name="id" value="'+esc(id)+'"><button type="submit">'+esc(label)+'</button></form>';
    const author=n=>n.author==='self'?esc(game.p.user)+' (you)':link(DIR_HOST+'/person/'+n.author,game.world.sim.people[n.author]?.full||'Resident');
    const listingCard=(n,detail=false)=>{
      let html='<div class="wart"><h3>'+link(CLASSIFIED_HOST+'/listing/'+n.id,n.title)+'</h3><p class="wdim">'+esc(CATEGORIES[n.category])+' · '+author(n)+' · Expires '+esc(C.fmt(n.expires*C.DAY).date)+'</p>';
      if(n.hardware)html+='<p>$'+n.price+' · '+(n.condition/100).toFixed(1)+'% condition</p>';
      if(detail){
        html+='<p style="white-space:pre-wrap">'+esc(n.body)+'</p>';
        const o=n.orgId&&game.world.sim.orgs[n.orgId];
        if(o)html+='<p>'+link(o.domain,o.name)+'</p>';
        if(n.hardware)html+='<p>Fulfilled through '+link('rebyte.market','ReByte')+'.</p>'+form('buy','Buy for $'+n.price,n.id);
        else if(n.author==='self')html+=form('withdraw','Withdraw listing',n.id);
        else{
          const email=game.world.sim.people[n.author]?.email;
          if(email&&game.p.email)html+='<p>'+link(mailUrl(game.p.email)+'/compose?to='+encodeURIComponent(email)+'&subj='+encodeURIComponent('LocalPost: '+n.title),'Contact advertiser by email')+'</p>';
        }
      }
      return html+'</div>';
    };
    let body='';
    if(req.path.startsWith('/listing/')){
      const n=listings.find(x=>x.id===req.path.slice(9));
      if(!n)return offline(req);
      body=listingCard(n,true);
    }else{
      const cat=req.path.match(/^\/category\/([a-z]+)$/)?.[1];
      if(cat&&!Object.hasOwn(CATEGORIES,cat))return offline(req);
      if(req.path!=='/'&&req.path!=='/mine'&&!cat)return offline(req);
      const q=(req.query.q||'').trim().toLowerCase().slice(0,100);
      const filtered=listings.filter(n=>(!cat||n.category===cat)&&(req.path!=='/mine'||n.author==='self')&&(!q||(n.title+' '+n.body).toLowerCase().includes(q)));
      body='<h2>'+esc(req.path==='/mine'?'My listings':cat?CATEGORIES[cat]:'Local classifieds')+'</h2><form class="wsearch" data-action="find"><input name="q" value="'+esc(q)+'" placeholder="Search listings"><button type="submit">Search</button></form>'+ (filtered.slice(0,100).map(n=>listingCard(n)).join('')||'<p class="wdim">No matching listings.</p>');
      if(!cat||cat==='wanted'||cat==='community')body+='<form class="wform" data-action="post"><h2>Publish a notice</h2><label>Category<select name="category"><option value="wanted">Wanted</option><option value="community">Community</option></select></label><label>Title<input name="title" maxlength="80" required></label><label>Message<textarea name="body" maxlength="600" rows="4" required></textarea></label><p class="wdim">Public notice, expires after seven days. No payment is collected.</p><button type="submit">Publish</button></form>';
    }
    return page(req,'LocalPost',chrome('LocalPost','<div class="whero"><h1>LocalPost</h1><p class="wtag">Local listings. Real connections.</p></div>'+notice+body,nav));
  },
  submit(game,req,action,f){
    if(action==='find')return {goto:CLASSIFIED_HOST+'?q='+encodeURIComponent(String(f.q||'').slice(0,100))};
    const res=classifiedAction(game,action,f);
    if(res.ok){game.save();return {goto:CLASSIFIED_HOST+res.path+'?ok='+encodeURIComponent(res.message||'Completed.')};}
    return {goto:CLASSIFIED_HOST+'?err='+encodeURIComponent(res.err)};
  }
});

 // ===================== OpenPages personal sites =====================
registerSite({
  id:'openpages',match:(game,host)=>host===BLOG_HOST?{}:null,
  index(game){
    return [{url:BLOG_HOST,title:'OpenPages personal websites and blogs',text:'personal sites blogs articles journals publishing'},
      ...blogSites(game).flatMap(s=>[{url:BLOG_HOST+'/site/'+s.id,title:s.title,text:s.name+' '+s.about,snippet:s.about},...s.entries.map(e=>({url:BLOG_HOST+'/site/'+s.id+'/entry/'+e.id,title:e.title+' — '+s.title,text:s.name+' '+e.body,snippet:e.body.slice(0,140),minute:e.updated??e.minute}))])];
  },
  render(game,req){
    const nav=link(BLOG_HOST,'Explore sites')+' · '+link(BLOG_HOST+'/site/self','My website');
    const note=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':'';
    const field=(name,label,max,value='',multiline=false)=>'<label>'+esc(label)+(multiline?'<textarea name="'+name+'" maxlength="'+max+'" rows="'+(name==='body'?8:3)+'">'+esc(value)+'</textarea>':'<input name="'+name+'" maxlength="'+max+'" value="'+esc(value)+'" required>')+'</label>';
    const form=(action,label,inner='',id=null)=>'<form class="wform" data-action="'+action+'">'+(id==null?'':'<input type="hidden" name="id" value="'+esc(id)+'">')+inner+'<button type="submit">'+esc(label)+'</button></form>';
    const settings=(s)=>field('title','Site title',80,s?.title||'')+field('about','About this website',500,s?.about||'',true);
    const article=e=>field('title','Article title',80,e?.title||'')+field('body','Article',2000,e?.body||'',true);
    const stamp=m=>esc(C.fmt(m).long+' '+C.fmt(m).time);
    const match=req.path.match(/^\/site\/([\w-]+)(?:\/entry\/(\d+))?$/);
    let body='',title='OpenPages';
    if(match){
      const id=match[1],s=blogSite(game,id),mine=id==='self';
      if(!s&&mine&&!match[2])body='<h1>Create your website</h1><p>Your articles and profile will be public and searchable.</p>'+form('create','Create website',settings());
      else if(!s)return offline(req);
      else{
        title=s.title;
        body='<h1>'+esc(s.title)+'</h1><p class="wdim">Published by '+(mine?esc(s.name):link(DIR_HOST+'/person/'+s.id,s.name))+' · Since '+stamp(s.created)+'</p><p style="white-space:pre-wrap">'+esc(s.about)+'</p>';
        if(socialProfile(game,s.id))body+='<p>'+link(SOCIAL_HOST+'/profile/'+s.id,'Statusphere profile')+'</p>';
        if(match[2]){
          const e=s.entries.find(e=>String(e.id)===match[2]);
          if(!e)return offline(req);
          title=e.title+' — '+s.title;
          body+='<p>'+link(BLOG_HOST+'/site/'+id,'All articles')+'</p><div class="wart"><h2>'+esc(e.title)+'</h2><p class="wdim">'+stamp(e.minute)+(e.updated!=null?' · Edited '+stamp(e.updated):'')+'</p><p style="white-space:pre-wrap">'+esc(e.body)+'</p>';
          const o=e.orgId&&game.world.sim.orgs[e.orgId];
          if(o)body+='<p>'+link(o.domain,o.name)+'</p>';
          if(e.eventKey)body+='<p>'+link(newsHost(game),'Read the Dispatch')+'</p>';
          body+='</div>';
          if(mine)body+='<h2>Edit article</h2>'+form('edit','Save changes',article(e),e.id)+form('delete','Delete article','',e.id);
        }else{
          if(mine)body+='<h2>Website settings</h2>'+form('settings','Save website',settings(s))+'<h2>Publish an article</h2>'+form('publish','Publish',article());
          body+='<h2>Articles</h2>'+(s.entries.map(e=>'<div class="wresult">'+link(BLOG_HOST+'/site/'+s.id+'/entry/'+e.id,e.title,'wrtitle')+'<p class="wdim">'+stamp(e.minute)+'</p><p>'+esc(e.body.slice(0,140))+'</p></div>').join('')||'<p class="wdim">No articles yet.</p>');
        }
      }
    }else if(req.path==='/'){
      const q=(req.query.q||'').trim().toLowerCase().slice(0,100);
      const all=blogSites(game).filter(s=>!q||(s.title+' '+s.name+' '+s.about).toLowerCase().includes(q)).sort((a,b)=>(b.entries[0]?.minute??b.created)-(a.entries[0]?.minute??a.created)||a.id.localeCompare(b.id));
      const offset=Math.max(0,Math.min(all.length,Math.floor(Number(req.query.offset)||0)));
      body='<div class="whero"><h1>OpenPages</h1><p class="wtag">A little corner of the net.</p></div><form class="wsearch" data-action="find"><input name="q" value="'+esc(q)+'" placeholder="Find personal sites"><button type="submit">Search</button></form><p>'+all.length+' websites</p>'+all.slice(offset,30+offset).map(s=>'<div class="wresult">'+link(BLOG_HOST+'/site/'+s.id,s.title,'wrtitle')+'<p class="wdim">'+esc(s.name)+' · '+s.entries.length+' articles</p><p>'+esc(s.about)+'</p></div>').join('');
      if(offset>0)body+='<p>'+link(BLOG_HOST+'?q='+encodeURIComponent(q)+'&offset='+Math.max(0,offset-30),'Previous')+'</p>';
      if(offset+30<all.length)body+='<p>'+link(BLOG_HOST+'?q='+encodeURIComponent(q)+'&offset='+(offset+30),'Next')+'</p>';
    }else return offline(req);
    return page(req,title,chrome('OpenPages',note+body,nav));
  },
  submit(game,req,action,f){
    if(action==='find')return {goto:BLOG_HOST+'?q='+encodeURIComponent(String(f.q||'').slice(0,100))};
    const res=blogAction(game,action,f);
    if(res.ok){game.save();return {goto:BLOG_HOST+res.path};}
    return {goto:BLOG_HOST+'/site/self?err='+encodeURIComponent(res.err)};
  }
});

 // ===================== Stackline technical community =====================
registerSite({
 id:'technical',match:(game,host)=>host===TECH_HOST?{}:null,
 index(game){
  const questions=game.s.technical?.questions||[];
  return [{url:TECH_HOST,title:'Stackline — Prestige OS technical community',text:'programming developer studio software hardware technical questions documentation'},
   ...technicalReferences().flatMap(g=>g.items.map(i=>({url:TECH_HOST+'/reference/'+i.id,title:i.label+' — Stackline reference',text:i.description+' '+i.fields+' '+g.group,snippet:i.description}))),
   {url:TECH_HOST+'/examples',title:'MAD Studio example projects — Stackline',text:technicalExamples().map(x=>x[1]).join(' ')},
   ...questions.map(q=>({url:TECH_HOST+'/question/'+q.id,title:q.title+' — Stackline',text:q.body+' '+(q.author==='self'?game.p.user:game.world.sim.people[q.author]?.full||'')+' '+q.answers.map(a=>(a.author==='self'?game.p.user:game.world.sim.people[a.author]?.full||'')+' '+a.body).join(' '),snippet:q.body.slice(0,140),minute:q.answers.at(-1)?.minute??q.minute}))];
 },
 render(game,req){
  const qs=game.s.technical?.questions||[];
  const nav=link(TECH_HOST,'Questions')+' · '+link(TECH_HOST+'/reference','Instruction reference')+' · '+link(TECH_HOST+'/examples','Starter projects');
  const note=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':'';
  const who=id=>id==='self'?esc(game.p.user)+' (you)':link(DIR_HOST+'/person/'+id,game.world.sim.people[id]?.full||'Resident');
  const form=(action,label,inner,id=null)=>'<form class="wform" data-action="'+action+'">'+(id===null?'':'<input type="hidden" name="id" value="'+esc(id)+'">')+inner+'<button type="submit">'+esc(label)+'</button></form>';
  const stamp=m=>esc(C.fmt(m).date+' '+C.fmt(m).time);
  const message='<label>Message<textarea name="body" maxlength="1200" rows="5" required></textarea></label>';
  const refLink=id=>id==='examples'?link(TECH_HOST+'/examples','Starter projects'):link(TECH_HOST+'/reference/'+id,technicalReference(id)?.label||'Instruction reference');
  let body='',title='Stackline';
  if(req.path==='/reference'){
   body='<h1>Prestige OS instruction reference</h1><p>Use the Prestige OS instruction block in MAD Studio. Results are returned through the selected output variable.</p>'+technicalReferences().map(g=>'<h2>'+esc(g.group)+'</h2>'+g.items.map(i=>'<div class="wresult">'+refLink(i.id)+'<p>'+esc(i.description)+'</p></div>').join('')).join('');
  }else if(req.path.startsWith('/reference/')){
   const id=req.path.slice(11),i=technicalReference(id);if(!i)return offline(req);
   title=i.label+' — Stackline';
   body='<h1>'+esc(i.label)+'</h1><p>'+esc(i.description)+'</p><p class="wdim">Instruction ID: '+esc(id)+'</p><h2>Inputs</h2>'+(i.args.length?'<table class="wtable"><tr><th>Input</th><th>Default</th></tr>'+i.args.map(a=>'<tr><td>'+esc(a[0])+'</td><td>'+esc(a[1])+'</td></tr>').join('')+'</table>':'<p>No inputs.</p>')+'<h2>Result fields</h2><p>'+esc(i.fields)+'</p><p>Check the returned ok field before using the value; errors are returned through the error field.</p>';
  }else if(req.path==='/examples'){
   body='<h1>Starter projects</h1><p>Open MAD Studio, select the matching project in Example projects, then choose Load example. Edit, test and save your own copy.</p>'+technicalExamples().map(([id,name])=>'<div class="wart"><h3>'+esc(name)+'</h3><p>'+esc({calculator:'Numeric inputs, calculations and a value display.',monitor:'Read computer resources and display usage indicators.',inventory:'Read installed software using a paginated table.'}[id]||'Editable example project.')+'</p></div>').join('');
  }else if(req.path.startsWith('/question/')){
   const q=qs.find(q=>String(q.id)===req.path.slice(10));if(!q)return offline(req);
   title=q.title+' — Stackline';
   body='<h1>'+esc(q.title)+'</h1><p class="wdim">'+esc(TOPICS[q.topic].label)+' · '+who(q.author)+' · '+stamp(q.minute)+'</p><p style="white-space:pre-wrap">'+esc(q.body)+'</p><h2>Answers ('+q.answers.length+')</h2>';
   body+=q.answers.map(a=>'<div class="wart"><p class="wdim">'+who(a.author)+' · '+stamp(a.minute)+(q.accepted===a.id?' · Accepted by author':'')+'</p><p style="white-space:pre-wrap">'+esc(a.body)+'</p>'+(a.guide?'<p>Reference: '+refLink(a.guide)+'</p>':'')+(q.author==='self'&&a.author!=='self'?form('accept',q.accepted===a.id?'Unmark answer':'Mark helpful','<input type="hidden" name="answer" value="'+a.id+'">',q.id):'')+'</div>').join('');
   if(q.answers.length<10)body+=form('answer','Post answer',message,q.id);
  }else if(req.path==='/'){
   const q=(req.query.q||'').trim().toLowerCase().slice(0,100),topic=req.query.topic||'';
   if(topic&&!Object.hasOwn(TOPICS,topic))return offline(req);
   const filtered=qs.filter(x=>(!topic||x.topic===topic)&&(!q||(x.title+' '+x.body+' '+x.answers.map(a=>a.body).join(' ')).toLowerCase().includes(q)));
   body='<div class="whero"><h1>Stackline</h1><p class="wtag">Build something. Learn something.</p></div><p>'+link(TECH_HOST,'All topics')+' · '+Object.entries(TOPICS).map(([id,t])=>link(TECH_HOST+'?topic='+id,t.label)).join(' · ')+'</p><form class="wsearch" data-action="find"><input name="q" value="'+esc(q)+'" placeholder="Search questions"><button type="submit">Search</button></form>'+
   (filtered.map(x=>'<div class="wresult">'+link(TECH_HOST+'/question/'+x.id,x.title,'wrtitle')+'<p class="wdim">'+esc(TOPICS[x.topic].label)+' · '+who(x.author)+' · '+x.answers.length+' answers'+(x.accepted?' · Helpful answer marked':'')+'</p></div>').join('')||'<p class="wdim">No matching questions.</p>')+
   '<h2>Ask a question</h2>'+form('ask','Publish question','<label>Topic<select name="topic">'+Object.entries(TOPICS).map(([id,t])=>'<option value="'+id+'">'+esc(t.label)+'</option>').join('')+'</select></label><label>Title<input name="title" maxlength="100" required></label>'+message);
  }else return offline(req);
  return page(req,title,chrome('Stackline',note+body,nav));
 },
 submit(game,req,action,f){
  if(action==='find')return {goto:TECH_HOST+'?q='+encodeURIComponent(String(f.q||'').slice(0,100))};
  const res=technicalAction(game,action,f);
  if(res.ok){game.save();return {goto:TECH_HOST+res.path};}
  return {goto:TECH_HOST+'?err='+encodeURIComponent(res.err)};
 }
});

registerSite({
 id:'packages',match:(game,host)=>host===REPOSITORY_HOST?{}:null,
 index(game){return [{url:REPOSITORY_HOST,title:'Software Depot — Official release archive',text:'software packages libraries historical versions download installation'},...packageVersions(game).map(p=>({url:REPOSITORY_HOST+'/package/'+p.name,title:p.library+' — Software Depot',text:p.versions.join(' ')+' '+p.notes.map(n=>n.kind+' '+n.version+' '+n.text).join(' ')})),...publicUtilities(game).map(p=>({url:REPOSITORY_HOST+'/community?id='+encodeURIComponent(p.id),title:p.title+' by '+p.author,text:'Community utility '+(p.description||'application')}))];},
 render(game,req){
  let body='<h1>Software Depot</h1><p>Official virtual release archive. Downloaded packages are saved to your Prestige OS Downloads folder. Install them using Software Center on your own computers.</p>';
  if(req.query.message)body+='<p>'+esc(req.query.message)+'</p>';
  const catalog=packageVersions(game);
  if(req.path==='/'){
   body+=catalog.map(p=>'<div class="wresult">'+link(REPOSITORY_HOST+'/package/'+p.name,p.library,'wrtitle')+'<p>'+p.versions.length+' releases</p></div>').join('');
  }else if(req.path==='/community'){
   body+='<h2>Community utilities</h2><p>Resident-published utilities, separate from official releases. Downloads are virtual Prestige OS applications and never launch automatically.</p>'+ (publicUtilities(game).map(p=>'<div class="wart"><h3>'+esc(p.title)+'</h3><p>'+esc(p.author)+' · revision '+esc(p.revision||1)+' · '+(p.source?'Open source':'Executable only')+'</p><p>'+esc(p.description||'')+'</p><form class="wform" data-action="utility"><input type="hidden" name="id" value="'+esc(p.id)+'"><button type="submit">Download utility</button></form>'+(p.source?'<form class="wform" data-action="utilitysource"><input type="hidden" name="id" value="'+esc(p.id)+'"><button type="submit">Download source</button></form>':'')+'</div>').join('')||'<p>No published utilities yet.</p>');
  }else if(req.path.startsWith('/package/')){
   const p=catalog.find(x=>x.name===req.path.slice(9));if(!p)return offline(req);
   body+='<h2>'+esc(p.library)+'</h2>'+p.notes.map(n=>'<div class="wart"><h3>'+esc(n.kind+' '+n.version)+'</h3><p>Day '+Math.floor(n.minute/1440)+' · '+esc(n.text)+'</p></div>').join('')+p.versions.slice().reverse().map(v=>'<div class="wart"><h3>'+esc(v)+'</h3><form class="wform" data-action="download"><input type="hidden" name="name" value="'+esc(p.name)+'"><input type="hidden" name="version" value="'+esc(v)+'"><button type="submit">Download package</button></form></div>').join('');
  }else return offline(req);
  return page(req,'Software Depot',chrome('Software Depot',body,link(REPOSITORY_HOST,'Catalogue')+' · '+link(REPOSITORY_HOST+'/community','Community utilities')));
 },
 submit(game,req,action,f){
  if(action==='utilitysource'){const r=downloadUtilitySource(game,f.id);if(r.ok)game.save();return {goto:REPOSITORY_HOST+'/community?message='+encodeURIComponent(r.err||r.message)};}
  if(action==='utility'){const r=downloadUtility(game,f.id);if(r.ok)game.save();return {goto:REPOSITORY_HOST+'/community?message='+encodeURIComponent(r.err||r.message)};}
  if(action!=='download')return {goto:REPOSITORY_HOST};
  const r=downloadRelease(game,f.name,f.version);if(r.ok)game.save();
  const item=release(f.name,f.version);
  return {goto:REPOSITORY_HOST+(item?'/package/'+item.name:'')+'?message='+encodeURIComponent(r.err||r.message)};
 }
});
