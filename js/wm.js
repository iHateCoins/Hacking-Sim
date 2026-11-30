// Window manager: desktop icons, movable/resizable windows, taskbar.
// On narrow screens every window is full-size and the taskbar switches between them.

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const UI_KEY = 'greyline.ui.v1';

export class WindowManager {
  constructor({ desk, icons, tasks }) {
    this.desk = desk;
    this.iconsEl = icons;
    this.tasksEl = tasks;
    this.apps = {};
    this.wins = {};
    this.z = 10;
    this.mobile = matchMedia('(max-width: 700px)');
    try { this.saved = JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { this.saved = {}; }
    this.desk.addEventListener('pointerdown', e => {
      if (e.target === this.desk || e.target === this.iconsEl) this.selectIcon(null);
    });
  }

  // Register an app without a desktop icon (windows created on demand, e.g. terminals).
  define(app) { this.apps[app.id] = app; }

  register(app) {
    this.apps[app.id] = app;
    const launch = () => { if (app.onLaunch) app.onLaunch(); else this.open(app.id); };
    const ic = el('button', 'icon');
    ic.dataset.app = app.id;
    ic.innerHTML = app.glyph;
    ic.appendChild(el('span', 'icon-label', app.title));
    // Touch: single tap opens. Mouse: click selects, double-click opens.
    ic.addEventListener('click', e => {
      if (e.pointerType === 'touch' || this.mobile.matches || e.detail === 0) launch();
      else this.selectIcon(ic);
    });
    ic.addEventListener('dblclick', launch);
    ic.addEventListener('keydown', e => { if (e.key === 'Enter') launch(); });
    this.iconsEl.appendChild(ic);
  }

  selectIcon(ic) {
    this.iconsEl.querySelectorAll('.icon.sel').forEach(x => x.classList.remove('sel'));
    if (ic) ic.classList.add('sel');
  }

  build(app) {
    const w = el('section', 'win');
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-label', app.title);
    const bar = el('div', 'win-bar');
    const ico = el('span', 'win-ico');
    ico.innerHTML = app.glyph;
    const title = el('span', 'win-title', app.title);
    const btns = el('span', 'win-btns');
    const mk = (cls, label, fn) => {
      const b = el('button', cls);
      b.setAttribute('aria-label', label);
      b.addEventListener('click', e => { e.stopPropagation(); fn(); });
      btns.appendChild(b);
    };
    mk('b-min', 'Minimize', () => this.minimize(app.id));
    mk('b-max', 'Maximize', () => this.toggleMax(app.id));
    mk('b-close', 'Close', () => this.close(app.id));
    bar.append(ico, title, btns);
    const body = el('div', 'win-body');
    const grip = el('div', 'win-grip');
    w.append(bar, body, grip);
    this.desk.appendChild(w);

    const st = this.saved[app.id] || {};
    const D = this.desk.getBoundingClientRect();
    const n = Object.keys(this.wins).length;
    const size = app.size || [560, 380];
    const rect = {
      w: Math.min(st.w || size[0], D.width - 20),
      h: Math.min(st.h || size[1], D.height - 20),
    };
    rect.x = st.x ?? Math.max(10, Math.min(D.width - rect.w - 10, 120 + n * 28));
    rect.y = st.y ?? Math.max(10, Math.min(D.height - rect.h - 10, 24 + n * 28));
    const win = { app, w, bar, body, title, rect, max: !!st.max, open: false, min: false };
    this.wins[app.id] = win;
    this.place(win);

    w.addEventListener('pointerdown', () => this.focus(app.id), true);
    bar.addEventListener('dblclick', e => { if (!e.target.closest('button')) this.toggleMax(app.id); });
    this.dragger(win, bar, (r, dx, dy, s) => { r.x = s.x + dx; r.y = s.y + dy; });
    this.dragger(win, grip, (r, dx, dy, s) => { r.w = Math.max(280, s.w + dx); r.h = Math.max(180, s.h + dy); });

    app.mount(body, win, this);
    return win;
  }

  dragger(win, handle, apply) {
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button') || this.mobile.matches || win.max) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const start = { ...win.rect }, sx = e.clientX, sy = e.clientY;
      win.w.classList.add('moving');
      const move = ev => { apply(win.rect, ev.clientX - sx, ev.clientY - sy, start); this.clamp(win); this.place(win); };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        win.w.classList.remove('moving');
        this.persist();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
  }

  clamp(win) {
    const D = this.desk.getBoundingClientRect();
    const r = win.rect;
    r.w = Math.min(r.w, D.width);
    r.h = Math.min(r.h, D.height);
    r.x = Math.max(-r.w + 80, Math.min(D.width - 80, r.x));
    r.y = Math.max(0, Math.min(D.height - 32, r.y));
  }

  place(win) {
    const s = win.w.style, r = win.rect;
    s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px';
    win.w.classList.toggle('max', win.max);
  }

  open(id) {
    const win = this.wins[id] || this.build(this.apps[id]);
    win.open = true;
    win.min = false;
    win.w.hidden = false;
    win.app.onOpen && win.app.onOpen(win);
    win.app.refresh && win.app.refresh(win);
    this.focus(id);
    this.selectIcon(null);
    this.persist();
    return win;
  }

  focus(id) {
    const win = this.wins[id];
    if (!win) return;
    win.w.style.zIndex = ++this.z;
    for (const w of Object.values(this.wins)) w.w.classList.toggle('active', w === win);
    this.active = id;
    this.renderTasks();
    win.app.onFocus && win.app.onFocus(win);
  }

  topOpen() {
    return Object.values(this.wins).filter(w => w.open && !w.min).sort((a, b) => b.w.style.zIndex - a.w.style.zIndex)[0];
  }

  minimize(id) {
    const win = this.wins[id];
    win.min = true;
    win.w.hidden = true;
    const next = this.topOpen();
    if (next) this.focus(next.app.id); else { this.active = null; this.renderTasks(); }
  }

  close(id) {
    const win = this.wins[id];
    win.open = false;
    win.app.onClosed && win.app.onClosed();
    this.minimize(id);
    this.persist();
  }

  toggleMax(id) {
    const win = this.wins[id];
    win.max = !win.max;
    this.place(win);
    this.persist();
  }

  showDesktop() {
    const open = Object.values(this.wins).filter(w => w.open && !w.min);
    if (open.length) open.forEach(w => { w.min = true; w.w.hidden = true; });
    else Object.values(this.wins).filter(w => w.open).forEach(w => { w.min = false; w.w.hidden = false; });
    this.active = null;
    const top = this.topOpen();
    if (top) this.focus(top.app.id); else this.renderTasks();
  }

  renderTasks() {
    this.tasksEl.textContent = '';
    for (const win of Object.values(this.wins)) {
      if (!win.open) continue;
      const b = el('button', 'task' + (this.active === win.app.id && !win.min ? ' on' : ''));
      b.innerHTML = win.app.glyph;
      b.appendChild(el('span', 'task-label', win.title.textContent));
      if (win.badge) b.appendChild(el('span', 'badge', win.badge));
      b.addEventListener('click', () => {
        if (this.active === win.app.id && !win.min) this.minimize(win.app.id);
        else { win.min = false; win.w.hidden = false; this.focus(win.app.id); }
      });
      this.tasksEl.appendChild(b);
    }
  }

  setTitle(id, text) {
    const win = this.wins[id];
    if (win && win.title.textContent !== text) { win.title.textContent = text; this.renderTasks(); }
  }

  refresh() {
    for (const win of Object.values(this.wins)) if (win.open && !win.min && win.app.refresh) win.app.refresh(win);
  }

  persist() {
    const out = {};
    for (const [id, w] of Object.entries(this.wins)) out[id] = { ...w.rect, max: w.max, open: w.open };
    out._open = Object.values(this.wins).filter(w => w.open).map(w => w.app.id);
    try { localStorage.setItem(UI_KEY, JSON.stringify(out)); } catch {}
  }

  restore(defaults) {
    const ids = this.saved._open && this.saved._open.length ? this.saved._open : defaults;
    for (const id of ids) if (this.apps[id]) this.open(id);
    if (this.wins.terminal && this.wins.terminal.open) this.focus('terminal');
  }
}
