// Window switcher state machine. Knows only the WindowManager interface; the
// desktop shell (main.js) owns the overlay DOM and key bindings. Kept separate
// so the full switching behaviour — initial direction, cycling, commit/cancel —
// can be exercised headlessly in the browser regression without a live desktop.
export class WindowSwitcher {
  constructor(wm) {
    this.wm = wm;
    this.index = 0;
    this.isOpen = false;
  }
  windows() {
    return this.wm.mruWindows();
  }
  // Open the switcher. A positive direction highlights the next (most recently
  // focused other) window; a negative direction highlights the least recently
  // focused window, matching Alt+Shift+Tab semantics.
  open(dir = 1) {
    const wins = this.windows();
    if (!wins.length) { this.isOpen = false; return false; }
    this.index = wins.length > 1 ? (dir > 0 ? 1 : wins.length - 1) : 0;
    this.isOpen = true;
    return true;
  }
  advance(dir) {
    if (!this.isOpen) return this.open(dir);
    const wins = this.windows();
    if (!wins.length) { this.isOpen = false; return false; }
    this.index = (this.index + dir + wins.length) % wins.length;
    return true;
  }
  select(i) {
    const wins = this.windows();
    if (!wins.length) return;
    this.index = Math.max(0, Math.min(i, wins.length - 1));
  }
  highlighted() {
    return this.windows()[this.index] || null;
  }
  commit() {
    const win = this.highlighted();
    this.isOpen = false;
    if (win) this.wm.activate(win.app.id);
    return win;
  }
  cancel() {
    this.isOpen = false;
  }
}
