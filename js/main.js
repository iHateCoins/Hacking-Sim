import { Terminal, parse } from './terminal.js';
import { Game } from './game.js';
import { COMMANDS, complete } from './commands.js';
import { normalize } from './fs.js';
import { WindowManager } from './wm.js';
import { makeApps } from './apps.js';

const $ = id => document.getElementById(id);
const term = new Terminal({ out: $('out'), input: $('cmd'), prompt: $('prompt'), screen: $('screen') });
let g = null;
let mode = 'boot';

const wm = new WindowManager({ desk: $('desk'), icons: $('icons'), tasks: $('tasks') });
const os = {
  get g() { return mode === 'play' ? g : null; },
  term, wm, termEl: $('termwrap'),
  refresh: () => refresh(),
  // Run a command without echoing in the terminal; used by app buttons.
  quiet(name, args) {
    const lines = [];
    if (!g || mode !== 'play') return lines;
    const ctx = makeCtx();
    ctx.out = (t, c) => lines.push({ t, c });
    COMMANDS[name].run(ctx, args);
    g.checkJobs();
    g.save();
    return lines;
  },
  openFile(path) {
    const win = wm.open('notepad');
    win.app.load(path);
  },
  openApp(id) { wm.open(id); },
};
for (const app of makeApps(os)) wm.register(app);
wm.open('terminal');
$('showdesk').addEventListener('click', () => wm.showDesktop());

// Cheap: status bar and meters, every tick.
function status() {
  if (!g || mode !== 'play') return;
  term.setPrompt(g.prompt());
  $('s-ip').textContent = g.p.ip;
  $('s-money').textContent = '$' + g.p.money;
  $('s-heat').style.width = g.p.heat * 10 + '%';
  $('s-heat-n').textContent = g.p.heat;
  $('heat').classList.toggle('hot', g.p.heat >= 6);
  const tr = g.remote && g.traceRate() > 0;
  $('trace').hidden = !tr;
  $('s-trace').style.width = Math.min(100, g.trace) + '%';
  $('s-trace-n').textContent = Math.floor(g.trace) + '%';
  const u = g.unread();
  $('s-mail').textContent = u ? `${u} new` : 'none';
  $('mailstat').classList.toggle('new', u > 0);
  const mi = document.querySelector('.icon[data-app="mail"]');
  if (mi) mi.dataset.badge = u || '';
  if (wm.wins.mail) wm.wins.mail.badge = u || '';
  $('s-chain').textContent = g.remote ? g.sessions.map(s => s.m.host).join(' > ') : '';
  wm.setTitle('terminal', `Terminal - ${g.sess.user}@${g.sess.m.host}`);
}

// After anything that changes game state: status plus every open app.
function refresh() {
  status();
  if (g && mode === 'play') wm.refresh();
}

function makeCtx() {
  return {
    g,
    out: (t, c) => term.out(t, c),
    wait: ms => term.wait(ms),
    progress: (l, s) => term.progress(l, s),
    res: p => { const s = g.sess; return normalize(p, s.cwd, s.user === 'root' ? '/root' : `/home/${s.user}`); },
    clear: () => term.clear(),
    history: term.history,
    openApp: id => wm.open(id),
    restart: () => start(true),
  };
}

async function run(line) {
  if (mode === 'handle') return chooseHandle(line);
  const words = parse(line);
  if (!words.length) return;
  const [name, ...args] = words;
  const cmd = COMMANDS[name];
  if (!cmd || (cmd.item && !g.hasItem(cmd.item))) {
    term.out(`${name}: command not found. Try "help".`, 'err');
    return;
  }
  if (g.s.busted && !['newgame', 'help', 'clear', 'status'].includes(name)) {
    term.out('You were arrested. Type "newgame confirm".', 'err');
    return;
  }
  if (g.sess.kind === 'file' && !cmd.file) {
    term.out(`${name}: can't run programs from a file-access session.`, 'err');
    return;
  }
  term.setBusy(true);
  try { await cmd.run(makeCtx(), args); }
  catch (e) { term.out('error: ' + e.message, 'err'); console.error(e); }
  term.setBusy(false);
  g.checkJobs();
  g.save();
  refresh();
}

function chooseHandle(line) {
  const h = line.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,11}$/.test(h)) {
    term.out('2-12 characters: letters, numbers, underscore. Start with a letter.', 'err');
    return;
  }
  term.out('Generating the internet ...', 'dim');
  g = Game.newGame(h);
  hook();
  g.save();
  mode = 'play';
  welcome(true);
  wm.refresh();
}

function welcome(fresh) {
  term.out('');
  term.out(fresh ? `Welcome, ${g.p.user}.` : `Welcome back, ${g.p.user}.`, 'ok');
  term.out(`Public IP ${g.p.ip}. ${g.unread()} unread mail.`);
  term.out(fresh ? 'Start with "mail 1", then "jobs". Stuck? "tutorial".' : 'Type "jobs" or "help".', 'dim');
  refresh();
}

function hook() {
  g.onMessage = (t, c) => { term.out(t, c); refresh(); };
  g.onPromptChange = refresh;
}

async function start(reset) {
  term.clear();
  g = null;
  mode = 'boot';
  const boot = ['GreyOS 4.2 (tty1)', 'mounting /dev/sda1 ... ok', 'loading kernel_module.so ... ok', 'starting network ... ok'];
  for (const l of boot) { term.out(l, 'dim'); if (!reset) await new Promise(r => setTimeout(r, 120)); }
  g = reset ? null : Game.load();
  if (g) { hook(); mode = 'play'; welcome(false); wm.restore(['terminal']); return; }
  mode = 'handle';
  term.out('');
  term.out('No profile found.', 'warn');
  term.out('Choose a handle:');
  term.setPrompt({ user: 'new', host: 'greybox', cwd: '~', sym: '>', kind: 'shell' });
}

term.onSubmit = line => run(line);
term.onComplete = line => (g && mode === 'play' ? complete(g, line) : null);

// Touch key bar
document.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', e => {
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

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = (now - last) / 1000;
  last = now;
  if (g && mode === 'play') { g.tick(dt); status(); }
  $('clock').textContent = new Date().toTimeString().slice(0, 5);
}, 250);
setInterval(() => g && g.save(), 10000);

start(false);
term.focus();
