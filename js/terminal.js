// Terminal UI: output, prompt, input, history, tab completion, progress bars.
// Knows nothing about game rules; main.js wires it to commands.

import { explicitInputMode, focusForTyping } from './input-focus.js';

export class Terminal {
  constructor({ out, input, prompt, screen, explicitInput = explicitInputMode }) {
    this.explicitInput = explicitInput;
    this.outEl = out;
    this.input = input;
    this.promptEl = prompt;
    this.screen = screen;
    this.history = [];
    this.hIdx = 0;
    this.busy = false;
    this.cancelled = false;
    this.onSubmit = () => {};
    this.onComplete = null;

    input.addEventListener('keydown', e => this.key(e));
    input.addEventListener('focus', () => { if (this.explicitInput()) this.scroll(); });
    screen.addEventListener('click', e => {
      if (e.target.closest('button, a, input, textarea, select, [contenteditable]')) return;
      if (!window.getSelection().toString()) this.focus();
    });
  }

  focus(explicit = false) { return focusForTyping(this.input, { explicit, touch: this.explicitInput() }); }

  toggleKeyboard() {
    if (document.activeElement === this.input) { this.input.blur(); return false; }
    return this.focus(true);
  }

  key(e) {
    if (e.ctrlKey && e.key.toLowerCase() === 'c') { e.preventDefault(); this.interrupt(); return; }
    if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); this.clear(); return; }
    if (this.busy) { if (e.key !== 'Tab') return; e.preventDefault(); return; }
    if (e.key === 'Enter') { e.preventDefault(); this.submit(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.histMove(-1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); this.histMove(1); }
    else if (e.key === 'Tab') { e.preventDefault(); this.tab(); }
  }

  submit() {
    const line = this.input.value;
    this.input.value = '';
    this.echo(line);
    if (line.trim()) {
      if (this.history[this.history.length - 1] !== line) this.history.push(line);
      if (this.history.length > 200) this.history.shift();
    }
    this.hIdx = this.history.length;
    this.onSubmit(line);
  }

  histMove(d) {
    if (!this.history.length) return;
    this.hIdx = Math.max(0, Math.min(this.history.length, this.hIdx + d));
    this.input.value = this.history[this.hIdx] || '';
    requestAnimationFrame(() => this.input.setSelectionRange(this.input.value.length, this.input.value.length));
  }

  tab() {
    if (!this.onComplete) return;
    const r = this.onComplete(this.input.value);
    if (!r) return;
    if (r.hits.length > 1 && r.line === this.input.value) {
      this.echo(this.input.value);
      this.out(r.hits.join('  '), 'dim');
    }
    this.input.value = r.line;
  }

  interrupt() {
    if (this.busy) { this.cancelled = true; this.out('^C', 'warn'); }
    else { this.echo(this.input.value + '^C'); this.input.value = ''; }
  }

  // ---- output ----
  line(cls = '') {
    const d = document.createElement('div');
    d.className = 'ln ' + cls;
    this.outEl.appendChild(d);
    while (this.outEl.childElementCount > 1500) this.outEl.firstChild.remove();
    return d;
  }

  out(text = '', cls = '', actions = null) {
    const follow = this.atBottom();
    const d = this.line(cls);
    d.textContent = text;
    this.onOutput?.(d,actions);
    if(cls==='err'||cls==='warn')this.onAlert?.();
    if (follow) this.scroll();
    return d;
  }

  echo(cmd) {
    const d = this.line('echo');
    d.appendChild(this.promptEl.cloneNode(true));
    d.appendChild(document.createTextNode(cmd));
    this.scroll();
  }

  clear() { this.outEl.textContent = ''; }

  atBottom() { return this.screen.scrollHeight - this.screen.clientHeight - this.screen.scrollTop < 32; }
  scroll() { this.screen.scrollTop = this.screen.scrollHeight; }

  setPrompt(p) {
    const el = this.promptEl;
    el.textContent = '';
    const add = (t, c) => { const s = document.createElement('span'); s.className = c; s.textContent = t; el.appendChild(s); };
    if (p.kind === 'file') add('[file] ', 'warn');
    add(`${p.user}@${p.host}`, p.user === 'root' ? 'p-root' : p.remote ? 'p-remote' : 'p-user');
    add(':', 'dim');
    add(p.cwd, 'p-cwd');
    add(p.sym + ' ', 'dim');
  }

  // ---- timing ----
  wait(ms) {
    return new Promise(res => {
      const start = performance.now();
      const step = () => {
        if (this.cancelled) return res(false);
        if (performance.now() - start >= ms) return res(true);
        setTimeout(step, 50);
      };
      step();
    });
  }

  async progress(label, secs, rate = () => 1, onProgress = null) {
    const follow = this.atBottom();
    const d = this.line('dim prog');
    if (follow) this.scroll();
    const total = secs * 1000;
    let last = performance.now(), completed = 0;
    const W = 16;
    while (true) {
      if (this.cancelled) { d.textContent += '  aborted'; return false; }
      const now=performance.now();
      completed+=Math.min(250,Math.max(0,now-last))*Math.max(.000001,rate());last=now;
      const f = Math.min(1, completed / Math.max(1,total));
      onProgress?.(f);
      const n = Math.round(f * W);
      const follow = this.atBottom();
      d.textContent = `[${'#'.repeat(n)}${'.'.repeat(W - n)}] ${String(Math.round(f * 100)).padStart(3)}% ${label}`;
      if (follow) this.scroll();
      if (f >= 1) return true;
      await new Promise(r => setTimeout(r, 60));
    }
  }

  setBusy(b) {
    this.busy = b;
    this.cancelled = false;
    this.screen.classList.toggle('busy', b);
  }
}

// Split a command line into words, honouring "quoted strings".
export function parse(line) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}
