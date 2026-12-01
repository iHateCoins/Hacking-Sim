import { Terminal, parse } from './terminal.js';
import { Game } from './game.js';
import { COMMANDS, complete } from './commands.js';
import { normalize } from './fs.js';
import { WindowManager } from './wm.js';
import { makeApps, GLYPHS } from './apps.js';

const $ = id => document.getElementById(id);
// Normal time is 1 in-game minute per second; #dev runs ~90x so papers arrive fast.
const SPEED = location.hash === '#dev' ? 90 : 1;
let g = null, mode = 'login';
const terminals = [];
let activeTerm = null, seq = 0;

const wm = new WindowManager({ desk: $('desk'), icons: $('icons'), tasks: $('tasks') });
const os = {
  get g() { return mode === 'play' ? g : null; },
  wm,
  shell() { return activeTerm && activeTerm.shell; },
  refresh: () => refresh(),
  openApp: id => wm.open(id),
  openTerminal: () => createTerminal(),
  // Run a command with no terminal echo; used by app buttons (money/jobs, not sessions).
  quiet(name, args) {
    const lines = [];
    if (!g || mode !== 'play') return lines;
    const sh = activeTerm ? activeTerm.shell : null;
    const ctx = {
      g, sh,
      out: (t, c) => lines.push({ t, c }),
      wait: async () => true, progress: async () => true,
      res: p => { const s = sh.sess; return normalize(p, s.cwd, s.user === 'root' ? '/root' : `/home/${s.user}`); },
      clear() {}, history: [], openApp: id => wm.open(id), openTerminal: () => createTerminal(), browse: url => os.browse(url), restart: () => location.reload(),
    };
    if(['jobs','submit','shop'].includes(name)&&!g.livingWorkReady())return [{t:'Connect and join Relay to access work and tools.',c:'err'}];
    COMMANDS[name].run(ctx, args);
    g.checkJobs(); saveCurrent();
    return lines;
  },
  openFile(path) { const win = wm.open('notepad'); win.app.load(path); },
  browse(url) { const win = wm.open('browser'); if (url) win.app.goTo(url); },
};
for (const app of makeApps(os)) wm.register(app);

// A "Terminal" launcher icon spawns a new terminal window (RAM permitting).
wm.register({ id: 'new-term', title: 'Terminal', glyph: GLYPHS.terminal, onLaunch: () => createTerminal() });
$('showdesk').addEventListener('click', () => wm.showDesktop());
$('newterm').addEventListener('click', () => createTerminal());

// ---- terminal windows ----
function buildTerminalDOM() {
  const wrap = document.createElement('div'); wrap.className = 'termwrap';
  wrap.innerHTML =
    '<div class="screen"><div class="out"></div>' +
    '<div class="inline"><span class="prompt"></span>' +
    '<input class="cmd" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Command"></div></div>' +
    '<nav class="keys" aria-label="Terminal keys">' +
    '<button data-k="tab">Tab</button><button data-k="up">&uarr;</button><button data-k="down">&darr;</button>' +
    '<button data-k="ctrlc">^C</button><button data-k="ls ">ls</button><button data-k="jobs">jobs</button>' +
    '<button data-k="enter" class="go">&crarr;</button></nav>';
  return {
    wrap,
    out: wrap.querySelector('.out'), input: wrap.querySelector('.cmd'),
    prompt: wrap.querySelector('.prompt'), screen: wrap.querySelector('.screen'), keys: wrap.querySelector('.keys'),
  };
}

function createTerminal() {
  if (mode !== 'play' || !g) return null;
  if (terminals.filter(t => t.open).length >= g.maxTerminals()) {
    const t = activeTerm && activeTerm.term;
    if (t) {
      wm.open(activeTerm.id);
      t.out(`Not enough RAM for another terminal (max ${g.maxTerminals()}). Upgrade RAM in Hardware.`, 'warn');
    }
    return null;
  }
  const id = 'term' + (++seq);
  const dom = buildTerminalDOM();
  const term = new Terminal(dom);
  const entry = { id, term, dom: dom.wrap, shell: null, open: true };
  terminals.push(entry);

  term.onSubmit = line => run(entry, line);
  term.onComplete = line => (g && mode === 'play' && entry.shell ? complete(g, entry.shell, line) : null);
  dom.keys.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    const k = b.dataset.k;
    if (k === 'tab') term.tab();
    else if (k === 'up') term.histMove(-1);
    else if (k === 'down') term.histMove(1);
    else if (k === 'ctrlc') term.interrupt();
    else if (k === 'enter') { if (!term.busy) term.submit(); }
    else term.input.value = k;
    term.focus();
  }));

  wm.define({
    id, title: 'Terminal', glyph: GLYPHS.terminal, size: [720, 460], transient: true,
    canClose() {
      if (!term.busy) return true;
      term.out('A command is still running. Press Ctrl+C to cancel before closing.', 'warn');
      return false;
    },
    mount(body) { body.classList.add('term-body'); body.append(dom.wrap); },
    onFocus(win, focusInput = true) {
      activeTerm = entry;
      if (entry.shell) refresh();
      if (focusInput) setTimeout(() => { if (entry.open && wm.active === id) term.focus(); }, 0);
    },
    onClosed() {
      entry.open = false;
      if (entry.shell) { g.dropShell(entry.shell); entry.shell = null; }
      const i = terminals.indexOf(entry); if (i >= 0) terminals.splice(i, 1);
      if (activeTerm === entry) activeTerm = terminals.find(t => t.open) || null;
    },
  });
  wm.open(id);
  activeTerm = entry;
  if (g && mode === 'play') attachShell(entry);
  return entry;
}

function attachShell(entry) {
  if (entry.shell) return;
  entry.shell = g.makeShell(entry.id);
  entry.shell.onMessage = (t, c) => { entry.term.out(t, c); refresh(); };
  entry.shell.onPromptChange = () => refresh();
}

// ---- status / refresh ----
function speed(kind) { return kind === 'cpu' ? g.cpuMult() : kind === 'net' ? g.netMult() : 1; }

function status() {
  if (!g || mode !== 'play') return;
  $('s-ip').textContent = g.livingOnline()?g.p.ip:'OFFLINE';
  $('s-ip').title=g.livingStatus();
  $('s-money').textContent = '$' + g.p.money.toLocaleString('en-US');
  $('newterm').title = 'Terminals: ' + terminals.length + ' / ' + g.maxTerminals();
  $('s-heat').style.width = g.p.heat * 10 + '%';
  $('s-heat-n').textContent = g.p.heat;
  $('heat').classList.toggle('hot', g.p.heat >= 6);
  const sh = activeTerm && activeTerm.shell;
  const tr = sh && sh.remote && sh.traceRate() > 0;
  $('trace').hidden = !tr;
  $('s-trace').style.width = sh ? Math.min(100, sh.trace) + '%' : '0';
  $('s-trace-n').textContent = sh ? Math.floor(sh.trace) + '%' : '0%';
  const u = g.unread();
  $('s-mail').textContent = u ? `${u} new` : 'none';
  $('mailstat').classList.toggle('new', u > 0);
  const mi = document.querySelector('.icon[data-app="mail"]');
  if (mi) mi.dataset.badge = u || '';
  wm.setBadge('mail', u || '');
  const f = g.timeText();
  $('s-date').textContent = `${f.date} ${f.time}`;
  const un = g.unreadNews();
  const ni = document.querySelector('.icon[data-app="news"]');
  if (ni) ni.dataset.badge = un || '';
  wm.setBadge('news', un || '');
  const ud=g.defenseUnread(),di=document.querySelector('.icon[data-app="defense"]');
  if(di)di.dataset.badge=ud||'';
  wm.setBadge('defense',ud||'');
  const securityWindow=wm.wins.defense;
  if(securityWindow?.open&&!securityWindow.min)securityWindow.app.liveUpdate();
  const computeWindow=wm.wins.compute;
  if(computeWindow?.open&&!computeWindow.min)computeWindow.app.liveUpdate();
  const jobsWindow=wm.wins.jobs;
  if(jobsWindow?.open&&!jobsWindow.min)jobsWindow.app.liveUpdate();
  const caseStatus=g.justiceStatus(),caseBadge=g.s.justice.phase!=='clear'?'!':'';
  const caseIcon=document.querySelector('.icon[data-app="justice"]');
  if(caseIcon)caseIcon.dataset.badge=caseBadge;
  wm.setBadge('justice',caseBadge);
  $('heat').title=caseStatus.label+' · '+caseStatus.points+' unresolved evidence points';
  const caseWindow=wm.wins.justice;
  if(caseWindow?.open&&!caseWindow.min)caseWindow.app.liveUpdate();
  $('s-chain').textContent = sh && sh.remote ? sh.sessions.map(s => s.m.host).join(' > ') : '';
  for (const t of terminals) {
    if (!t.open || !t.shell) continue;
    t.term.setPrompt(t.shell.prompt());
    wm.setTitle(t.id, `Terminal - ${t.shell.sess.user}@${t.shell.sess.m.host}`);
  }
}

function refresh() { status(); if (g && mode === 'play') wm.refresh(); }

function makeCtx(entry) {
  return {
    g, sh: entry.shell,
    out: (t, c) => entry.term.out(t, c),
    wait: ms => entry.term.wait(ms),
    progress: (l, s, kind) => entry.term.progress(l, s / speed(kind)),
    res: p => { const s = entry.shell.sess; return normalize(p, s.cwd, s.user === 'root' ? '/root' : `/home/${s.user}`); },
    clear: () => entry.term.clear(),
    history: entry.term.history,
    openApp: id => wm.open(id),
    openTerminal: () => createTerminal(),
    browse: url => os.browse(url),
    restart: () => location.reload(),
  };
}

async function run(entry, line) {
  const term = entry.term;
  if (mode !== 'play' || !g || !entry.shell) return;
  const words = parse(line);
  if (!words.length) return;
  const [name, ...args] = words;
  const cmd = COMMANDS[name];
  if (!cmd || (cmd.item && !g.hasItem(cmd.item))) return term.out(`${name}: command not found. Try "help".`, 'err');
  if (g.s.busted && !['newgame', 'help', 'clear', 'status'].includes(name)) return term.out('You were arrested. Use Start > Log out to keep this profile and start another game.', 'err');
  if(!g.livingOnline()&&cmd.group==='net'&&!['ifconfig','exit','exploits','browse'].includes(name))return term.out('Offline. Open Living & Network to connect.','err');
  if(['jobs','submit','shop'].includes(name)&&!g.livingWorkReady())return term.out('Connect and join Relay using the address in your anonymous invitation.','err');
  if (entry.shell.sess.kind === 'file' && !cmd.file) return term.out(`${name}: can't run programs from a file-access session.`, 'err');
  term.setBusy(true);
  try { await cmd.run(makeCtx(entry), args); }
  catch (e) { term.out('error: ' + e.message, 'err'); console.error(e); }
  term.setBusy(false);
  if (mode === 'play' && g && !g.saveDisabled) { g.checkJobs(); saveCurrent(); refresh(); }
}

function welcome(entry, fresh) {
  const t = entry.term;
  t.out('');
  t.out(fresh ? `Welcome, ${g.p.user}.` : `Welcome back, ${g.p.user}.`, 'ok');
  t.out(g.livingOnline()?`Public IP ${g.p.ip}. ${g.unread()} unread mail.`:'Offline · worn laptop · no fixed address.');
  if (g.s.busted) t.out('This profile has ended. Use Start > Log out to create a new world without deleting this one.', 'warn');
  t.out(!g.livingOnline()?'Open Living & Network to find nearby simulated Wi-Fi. Type "tutorial" for help.':'Type "jobs" or "help". The Terminal icon opens another window.', 'dim');
  refresh();
}

function hook(entry) {
  g.onMessage = (t, c) => { (activeTerm && activeTerm.term || entry.term).out(t, c); refresh(); };
  g.timeScale = SPEED; // developer mode accelerates in-game time (not trace/autosave)
  // Testing aid: open the game with #dev in the URL to start flush with cash and
  // expose the game on window for console inspection.
  if (location.hash === '#dev') { g.p.money = Math.max(g.p.money, 100000); window.__greyline = g; }
}

// ---- login screen / independent local save profiles ----
function loginError(text = '') { $('login-error').textContent = text; }
async function renderLogin() {
  const list = $('save-list'); list.textContent = '';
  let slots;
  try { slots = await Game.listSaves(); }
  catch { loginError('Profile database is unavailable. Enable browser storage to play.'); return; }
  $('profile-count').textContent = slots.length + (slots.length === 1 ? ' profile' : ' profiles');
  if (!slots.length) {
    const empty = document.createElement('p'); empty.className = 'login-sub';
    empty.textContent = 'No saved profiles. Create one below.'; list.append(empty);
  }
  for (const slot of slots) {
    const row = document.createElement('div'); row.className = 'profile-row';
    const sign = document.createElement('button'); sign.className = 'profile-sign';
    const avatar = document.createElement('span'); avatar.className = 'profile-avatar';
    avatar.textContent = String(slot.user).slice(0, 1).toUpperCase();
    const info = document.createElement('span'); info.className = 'profile-info';
    const title = document.createElement('strong'); title.textContent = slot.user;
    const meta = document.createElement('small');
    meta.textContent = slot.valid ? [slot.town, slot.date, slot.done + ' contracts', slot.busted ? 'Arrested' : ''].filter(Boolean).join(' · ') : 'Incompatible or unreadable save';
    const saved = document.createElement('small');
    saved.textContent = slot.savedAt ? 'Last saved: ' + new Date(slot.savedAt).toLocaleString() : 'Original save';
    info.append(title, meta, saved); sign.append(avatar, info);
    sign.title = 'Sign in to ' + slot.user;
    sign.disabled = !slot.valid;
    sign.addEventListener('click', async () => {
      loginError();
      if(mode!=='login')return;
      mode='loading';sign.disabled=true;
      const game = await Game.load(slot.key);
      sign.disabled=!slot.valid;mode='login';
      if (!game) return loginError('This profile could not be loaded. Its saved data has not been deleted.');
      enterDesktop(game, false);
    });
    const del = document.createElement('button'); del.className = 'profile-delete'; del.textContent = 'Delete';
    del.setAttribute('aria-label', 'Delete profile ' + slot.user);
    del.addEventListener('click', async () => {
      if(mode!=='login')return;
      if (!confirm('Permanently delete the saved world for ' + slot.user + '?')) return;
      mode='deleting';sign.disabled=true;del.disabled=true;
      const ok=await Game.wipe(slot.key);
      mode='login';
      if(!ok){sign.disabled=!slot.valid;del.disabled=false;return loginError('Could not delete this profile.');}
      loginError(); await renderLogin();
    });
    row.append(sign, del); list.append(row);
  }
}
async function saveCurrent() {
  if (!g || mode !== 'play' || g.saveDisabled) return false;
  const game=g;
  const ok = await game.save();
  if(g!==game||mode!=='play')return ok;
  $('save-warning').hidden = ok;
  if (ok) $('start-saved').textContent = 'Saved ' + new Date(g.s.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return ok;
}
function enterDesktop(game, fresh) {
  g = game; mode = 'play';
  $('login').hidden = true; $('os').hidden = false;
  $('start-user').textContent = g.p.user;
  const entry = createTerminal(); hook(entry);
  saveCurrent(); welcome(entry, fresh);
  if(!g.livingOnline())wm.open('living');else entry.term.focus();
}
$('new-profile').addEventListener('submit', async e => {
  e.preventDefault(); loginError();
  const h = $('profile-handle').value.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,11}$/.test(h)) return loginError('Choose a valid 2–12 character handle.');
  if(mode!=='login')return;
  mode='creating';
  try {
    const game = Game.newGame(h);
    game.saveKey = Game.newSlotKey();
    if (!await game.save()) { mode='login'; return loginError('Could not create a save. Browser storage may be full.'); }
    enterDesktop(game, true);
  } catch (err) { mode='login'; console.error(err); loginError('Could not create this profile. Existing saves are unchanged.'); }
});
function setStart(open) {
  $('start-menu').hidden = !open;
  $('start-button').setAttribute('aria-expanded', String(open));
  if (open) { $('start-error').textContent = ''; $('start-save').focus({ preventScroll: true }); }
}
$('start-button').addEventListener('click', () => setStart($('start-menu').hidden));
$('start-desktop').addEventListener('click', () => { setStart(false); wm.showDesktop(); });
$('start-save').addEventListener('click', async () => {
  $('start-error').textContent = await saveCurrent() ? 'Saved.' : 'Save failed. Browser storage may be full.';
});
$('start-logout').addEventListener('click', async () => {
  if(mode!=='play')return;
  if (terminals.some(t => t.term.busy)) { $('start-error').textContent = 'Wait for running commands or cancel them before logging out.'; return; }
  mode='logging-out'; // stop ticks before the final durable snapshot
  if (!await g.save()) { mode='play'; $('start-error').textContent = 'Save failed. Log out cancelled to protect your progress.'; return; }
  mode = 'login';
  location.reload(); // discard all windows, sessions and pending UI state
});
document.addEventListener('pointerdown', e => {
  if (!$('start-menu').hidden && !$('start-menu').contains(e.target) && !$('start-button').contains(e.target)) setStart(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('start-menu').hidden) {
    setStart(false); $('start-button').focus();
  }
});
window.addEventListener('pagehide', () => { if (mode === 'play' && g && !g.saveDisabled) g.save(); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play' && g && !g.saveDisabled) saveCurrent();
});

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = (now - last) / 1000; last = now;
  if (g && mode === 'play') { g.tick(dt); status(); $('clock').textContent = g.timeText().time; }
  else $('clock').textContent = new Date().toTimeString().slice(0, 5);
}, 250);
setInterval(() => { if (mode === 'play' && g && !g.saveDisabled) saveCurrent(); }, 10000);

renderLogin();
