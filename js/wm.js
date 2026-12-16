// Window manager: desktop icons, movable/resizable windows, taskbar.
// On narrow screens every window is full-size and the taskbar switches between them.

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

import { dismissTouchInput } from './input-focus.js';
import { COMPACT_WINDOW_QUERY } from './mobile-viewport.js';

const UI_KEY = 'greyline.ui.v1';

export class WindowManager {
  constructor({ desk, icons, tasks }) {
    this.desk = desk;
    this.iconsEl = icons;
    this.tasksEl = tasks;
    this.apps = {};
    this.wins = {};
    this.z = 10;
    this.mobile = matchMedia(COMPACT_WINDOW_QUERY);
    try { this.saved = JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { this.saved = {}; }
    const restoreDesktopBounds=()=>{
      if (this.mobile.matches || !this.desk.clientWidth || !this.desk.clientHeight) return;
      for (const win of Object.values(this.wins)) { this.clamp(win); this.place(win); }
    };
    window.addEventListener('resize',restoreDesktopBounds);
    this.mobile.addEventListener?.('change',()=>requestAnimationFrame(()=>{restoreDesktopBounds();this.syncWindowAccess();}));
    this.tasksEl.setAttribute('role','group');this.tasksEl.setAttribute('aria-label','Open applications');
    this.tasksEl.addEventListener('keydown',e=>{const buttons=[...this.tasksEl.querySelectorAll('button.task')],i=buttons.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;buttons[n]?.focus({preventScroll:true});buttons[n]?.scrollIntoView({block:'nearest',inline:'nearest'});});
    this.iconsEl.addEventListener('keydown',e=>{
      const icons=[...this.iconsEl.querySelectorAll('button.icon')],i=icons.indexOf(e.target);
      if(i<0||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
      e.preventDefault();
      const delta=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1,n=e.key==='Home'?0:e.key==='End'?icons.length-1:(i+delta+icons.length)%icons.length;
      if(e.shiftKey&&this.onIconOrder){
        if(e.key!=='Home'&&e.key!=='End'&&(i+delta<0||i+delta>=icons.length))return;
        this.moveIcon(e.target,icons[n]);return;
      }
      icons[n]?.focus({preventScroll:true});this.selectIcon(icons[n]);icons[n]?.scrollIntoView({block:'nearest',inline:'nearest'});
    });
    this.desk.addEventListener('pointerdown', e => {
      if (e.target === this.desk || e.target === this.iconsEl) this.selectIcon(null);
    });
  }

  // Register an app without a desktop icon (windows created on demand, e.g. terminals).
  define(app) { this.apps[app.id] = app; }

  register(app,pinned=true){
    this.apps[app.id]=app;app.launcher=true;if(pinned)this.pinLauncher(app.id);
  }
  launch(id){const app=this.apps[id];if(!app)return null;return app.onLaunch?app.onLaunch():this.open(id);}
  pinLauncher(id){
    const app=this.apps[id];if(!app?.launcher)return false;
    if([...this.iconsEl.querySelectorAll('.icon')].some(x=>x.dataset.app===id))return true;
    const launch=()=>this.launch(id);
    const ic = el('button', 'icon');
    ic.dataset.app = app.id;
    ic.title=app.title+' · Shift + arrows to reorder';
    ic.draggable=true;
    ic.addEventListener('dragstart',e=>{
      if(!this.onIconOrder||this.mobile.matches){e.preventDefault();return;}
      this.dragIcon=ic;e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('application/x-prestige-shortcut',app.id);
    });
    ic.addEventListener('dragover',e=>{
      if(!this.dragIcon||ic===this.dragIcon)return;
      e.preventDefault();e.dataTransfer.dropEffect='move';ic.classList.add('drop-target');
    });
    ic.addEventListener('dragleave',()=>ic.classList.remove('drop-target'));
    ic.addEventListener('drop',e=>{
      if(!this.dragIcon)return;
      e.preventDefault();ic.classList.remove('drop-target');
      const source=this.dragIcon;this.dragIcon=null;this.moveIcon(source,ic);
    });
    ic.addEventListener('dragend',()=>{
      this.dragIcon=null;
      for(const target of this.iconsEl.querySelectorAll('.drop-target'))target.classList.remove('drop-target');
    });
    ic.innerHTML = app.glyph;
    ic.appendChild(el('span', 'icon-label', app.title));
    // Touch: single tap opens. Mouse: click selects, double-click opens.
    ic.addEventListener('click', e => {
      if (e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents || this.mobile.matches || e.detail === 0) {
        if (e.detail <= 1) launch();
      } else this.selectIcon(ic);
    });
    // Native button keyboard activation already dispatches a click.
    ic.addEventListener('dblclick', e => { if (!this.mobile.matches && !e.sourceCapabilities?.firesTouchEvents) launch(); });
    this.iconsEl.appendChild(ic);return true;
  }
  moveIcon(icon,target){
    if(!this.onIconOrder||icon===target||!this.iconsEl.contains(icon)||!this.iconsEl.contains(target))return;
    const icons=[...this.iconsEl.querySelectorAll('button.icon')];
    if(icons.indexOf(icon)<icons.indexOf(target))target.after(icon);else target.before(icon);
    this.selectIcon(icon);icon.focus({preventScroll:true});icon.scrollIntoView({block:'nearest',inline:'nearest'});
    this.onIconOrder([...this.iconsEl.querySelectorAll('button.icon')].map(b=>b.dataset.app));
  }
  unpinLauncher(id){for(const icon of this.iconsEl.querySelectorAll('.icon'))if(icon.dataset.app===id)icon.remove();}

  removeLauncher(id) {
    if (!this.apps[id]?.onLaunch || this.wins[id]) return false;
    for (const icon of this.iconsEl.querySelectorAll('.icon')) if (icon.dataset.app===id) icon.remove();
    delete this.apps[id];
    return true;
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
    const ico = el('button', 'win-ico');
    ico.type='button';ico.title='Window options';ico.setAttribute('aria-label','Window options');
    ico.setAttribute('aria-haspopup','menu');
    ico.innerHTML = app.glyph;
    const title = el('span', 'win-title', app.title);
    const btns = el('span', 'win-btns');
    const mk = (cls, label, fn) => {
      const b = el('button', cls);
      b.title=label;b.setAttribute('aria-label', label);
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
    const win = { app, w, bar, body, title, rect, snap: ['left','right'].includes(st.snap)?st.snap:null, max: !!st.max, open: false, min: false };
    this.wins[app.id] = win;
    ico.addEventListener('click',()=>this.windowMenu(win,ico));
    bar.addEventListener('contextmenu',e=>{
      e.preventDefault();this.windowMenu(win,ico,e.clientX,e.clientY);
    });
    if (!this.mobile.matches) this.clamp(win);
    this.place(win);

    w.addEventListener('pointerdown', () => {
      if (this.active !== app.id) this.focus(app.id, false);
    }, true);
    bar.addEventListener('dblclick', e => { if (!this.mobile.matches && !e.target.closest('button')) this.toggleMax(app.id); });
    const maximize=btns.querySelector('.b-max');
    maximize.title='Drag the title bar to an edge, or focus this button and use arrow keys to tile, maximize or restore';
    maximize.addEventListener('keydown',e=>{
      const mode={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'max',ArrowDown:'restore'}[e.key];
      if(!mode||this.mobile.matches||e.ctrlKey||e.altKey||e.metaKey)return;
      e.preventDefault();e.stopPropagation();this.arrange(win,mode);
    });
    this.dragger(win, bar, (r, dx, dy, s) => { r.x = s.x + dx; r.y = s.y + dy; });
    this.dragger(win, grip, (r, dx, dy, s) => { r.w = Math.max(280, s.w + dx); r.h = Math.max(180, s.h + dy); });

    app.mount(body, win, this);
    // Shared status semantics for native applications; retain app-specific controls.
    for(const status of body.querySelectorAll('.foot'))if(!status.hasAttribute('role')){status.setAttribute('role','status');status.setAttribute('aria-live','polite');}
    return win;
  }

  dragger(win, handle, apply) {
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button') || this.mobile.matches || (win.max&&handle!==win.bar)) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const start={...win.rect}, original={...start}, snap=win.snap, max=win.max, sx=e.clientX, sy=e.clientY;
      const bounds=this.desk.getBoundingClientRect(), moving=handle===win.bar;
      let dragging=false, preview=null, edge=null;
      const move=ev=>{
        if(ev.pointerId!==e.pointerId)return;
        const dx=ev.clientX-sx,dy=ev.clientY-sy;
        if(!dragging){
          if(Math.hypot(dx,dy)<5)return;
          dragging=true;
          win.w.classList.add('moving');
          if(snap||max){
            const box=win.w.getBoundingClientRect();
            if(moving){
              start.x=sx-bounds.left-start.w*(sx-box.left)/box.width;
              start.y=box.top-bounds.top;
            }else Object.assign(start,{x:box.left-bounds.left,y:box.top-bounds.top,w:box.width,h:box.height});
            win.snap=null;win.max=false;
          }
        }
        apply(win.rect,dx,dy,start);
        this.clamp(win);this.place(win);
        if(!moving)return;
        edge=ev.clientY<=bounds.top+10?'max':ev.clientX<=bounds.left+12?'left':ev.clientX>=bounds.right-12?'right':null;
        if(!edge){preview?.remove();preview=null;return;}
        if(!preview){
          preview=el('div','snap-preview');preview.setAttribute('aria-hidden','true');
          this.desk.appendChild(preview);
        }
        preview.dataset.edge=edge;
      };
      const up=ev=>{
        if(ev.pointerId!==e.pointerId)return;
        handle.removeEventListener('pointermove',move);
        for(const type of endings)handle.removeEventListener(type,up);
        preview?.remove();win.w.classList.remove('moving');
        if(!dragging)return;
        if(ev.type!=='pointerup'||this.mobile.matches||edge){
          Object.assign(win.rect,original);win.snap=snap;win.max=max;
          if(ev.type==='pointerup'&&!this.mobile.matches&&edge){this.arrange(win,edge);return;}
        }
        this.clamp(win);this.place(win);this.persist();
      };
      const endings=['pointerup','pointercancel','lostpointercapture'];
      handle.addEventListener('pointermove',move);
      for(const type of endings)handle.addEventListener(type,up);
    });
  }

  clamp(win) {
    const D = this.desk.getBoundingClientRect();
    const r = win.rect;
    r.w = Math.min(D.width, Math.max(280, r.w));
    r.h = Math.min(D.height, Math.max(180, r.h));
    r.x = Math.max(0, Math.min(D.width - r.w, r.x));
    r.y = Math.max(0, Math.min(D.height - r.h, r.y));
  }

  arrange(win,mode){
    if(this.mobile.matches)return;
    win.max=mode==='max';
    if(!win.max)win.snap=['left','right'].includes(mode)?mode:null;
    this.place(win);this.persist();
  }

  place(win) {
    const s = win.w.style, r = win.rect;
    s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px';
    win.w.classList.toggle('max', win.max);
    const maxButton=win.bar.querySelector('.b-max');
    maxButton.setAttribute('aria-label',win.max?'Restore':'Maximize');
    maxButton.title=(win.max?'Restore':'Maximize')+' · Use arrow keys for layouts';
    if(win.snap&&!win.max)win.w.dataset.snap=win.snap;
    else delete win.w.dataset.snap;
  }

  // Restore a running application without invoking its launch handler again.
  activate(id){
    const win=this.wins[id];
    if(!win?.open)return;
    this.desktopGroup=null;
    win.min=false;win.w.hidden=false;this.focus(id);
  }

  windowMenu(win,anchor,x,y){
    this.dismissMenu?.();
    const id=win.app.id,menu=el('div','window-options');
    const box=anchor.getBoundingClientRect();
    menu.setAttribute('role','menu');menu.setAttribute('aria-label',win.title.textContent);
    anchor.setAttribute('aria-expanded','true');
    const stop=new AbortController(),opts={capture:true,signal:stop.signal};
    const dismiss=()=>{
      menu.remove();anchor.setAttribute('aria-expanded','false');stop.abort();this.dismissMenu=null;
    };
    this.dismissMenu=dismiss;
    const action=(label,fn,mark)=>{
      const b=el('button');b.type='button';b.setAttribute('role','menuitem');
      const icon=el('span','layout-symbol '+mark);icon.setAttribute('aria-hidden','true');
      b.append(icon,document.createTextNode(label));
      b.onclick=()=>{dismiss();if(this.wins[id]?.open)fn();};
      menu.append(b);
    };
    if(win.min||win.max||win.snap)action('Restore',()=>{this.activate(id);this.arrange(win,'restore');},'restore');
    if(!win.min)action('Minimize',()=>this.minimize(id),'minimize');
    if(!this.mobile.matches){
      for(const [label,mode] of [['Maximize','max'],['Tile left','left'],['Tile right','right']]){
        if(mode==='max'&&win.max)continue;
        action(label,()=>{this.activate(id);this.arrange(win,mode);},mode);
      }
    }
    action('Close',()=>this.close(id),'close');
    this.desk.parentElement.append(menu);
    const top=y??(anchor.dataset.task?box.top-menu.offsetHeight-6:box.bottom+4);
    menu.style.left=Math.max(5,Math.min(x??box.left,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top=Math.max(5,Math.min(top,innerHeight-menu.offsetHeight-6))+'px';
    menu.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss();anchor.focus();return;}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();
      const items=[...menu.children],i=items.indexOf(document.activeElement);
      items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowUp'?-1:1)+items.length)%items.length].focus();
    });
    for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{if(!menu.contains(e.target))dismiss();},opts);
    window.addEventListener('resize',dismiss,opts);
    menu.firstElementChild.focus({preventScroll:true});
  }

  open(id) {
    this.desktopGroup=null;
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

  focus(id, focusInput = true) {
    const win = this.wins[id];
    if (!win || !win.open || win.min) return;
    if (this.active !== id && this.wins[this.active]) dismissTouchInput(this.wins[this.active].w);
    win.w.style.zIndex = ++this.z;
    for (const w of Object.values(this.wins)) w.w.classList.toggle('active', w === win);
    this.active = id;
    this.syncWindowAccess();
    this.renderTasks();
    win.app.onFocus && win.app.onFocus(win, focusInput);
    if(focusInput&&!win.w.contains(document.activeElement)&&!win.app.onFocus){win.w.tabIndex=-1;win.w.focus({preventScroll:true});}
  }

  // Full-screen background windows must not receive focus or screen-reader navigation.
  syncWindowAccess(){
    for(const win of Object.values(this.wins)){
      const inactive=!win.open||win.min||(this.mobile.matches&&this.active!==win.app.id);
      win.w.inert=inactive;
      if(inactive)win.w.setAttribute('aria-hidden','true');else win.w.removeAttribute('aria-hidden');
    }
  }

  topOpen() {
    return Object.values(this.wins).filter(w => w.open && !w.min).sort((a, b) => b.w.style.zIndex - a.w.style.zIndex)[0];
  }

  // Open windows ordered most-recently-focused first, for the window switcher.
  mruWindows() {
    return Object.values(this.wins).filter(w => w.open)
      .sort((a, b) => Number(b.w.style.zIndex || 0) - Number(a.w.style.zIndex || 0));
  }

  minimize(id) {
    const win = this.wins[id];
    dismissTouchInput(win.w);
    win.min = true;
    win.w.hidden = true;
    const next = this.topOpen();
    if (next) this.focus(next.app.id); else { this.active = null; this.syncWindowAccess(); this.renderTasks(); }
  }

  close(id) {
    const win = this.wins[id];
    if (!win || (win.app.canClose && !win.app.canClose())) return false;
    win.open = false;
    win.app.onClosed && win.app.onClosed();
    this.minimize(id);
    if (win.app.transient) {
      win.w.remove();
      delete this.wins[id];
      delete this.apps[id];
    }
    this.persist();
    return true;
  }

  toggleMax(id) {
    const win = this.wins[id];
    win.max = !win.max;
    this.place(win);
    this.persist();
  }

  showDesktop() {
    const open = Object.values(this.wins).filter(w => w.open && !w.min);
    if(open.length){
      this.desktopGroup=open;
      for(const w of open){dismissTouchInput(w.w);w.min=true;w.w.hidden=true;}
    }else{
      const group=this.desktopGroup||Object.values(this.wins);
      for(const w of group)if(w.open&&this.wins[w.app.id]===w){w.min=false;w.w.hidden=false;}
      this.desktopGroup=null;
    }
    this.active = null;
    const top = this.topOpen();
    if (top) this.focus(top.app.id); else {this.syncWindowAccess();this.renderTasks();}
  }

  renderTasks() {
    const scroll = this.tasksEl.scrollLeft;
    const focused = document.activeElement?.dataset?.task;
    this.tasksEl.textContent = '';
    for (const win of Object.values(this.wins)) {
      if (!win.open) continue;
      const b = el('button', 'task' + (this.active === win.app.id && !win.min ? ' on' : ''));
      b.dataset.task = win.app.id;
      b.title = win.title.textContent;
      b.classList.toggle('minimized',win.min);
      b.addEventListener('contextmenu',e=>{e.preventDefault();this.windowMenu(win,b,e.clientX||undefined,e.clientY||undefined);});
      b.setAttribute('aria-label', win.title.textContent);
      b.setAttribute('aria-pressed', String(this.active === win.app.id && !win.min));
      b.innerHTML = win.app.glyph;
      b.appendChild(el('span', 'task-label', win.title.textContent));
      if (win.badge) b.appendChild(el('span', 'badge', win.badge));
      b.addEventListener('click', () => {
        if (this.active === win.app.id && !win.min) this.minimize(win.app.id);
        else this.activate(win.app.id);
      });
      this.tasksEl.appendChild(b);
      if (focused === win.app.id) b.focus({ preventScroll: true });
    }
    this.tasksEl.scrollLeft = scroll;
    if(this.mobile.matches&&this.tasksEl.clientWidth){
      const current=this.tasksEl.querySelector('.task.on'),a=current?.getBoundingClientRect(),b=this.tasksEl.getBoundingClientRect();
      if(a&&a.left<b.left)this.tasksEl.scrollLeft-=b.left-a.left;
      else if(a&&a.right>b.right)this.tasksEl.scrollLeft+=a.right-b.right;
    }
  }

  setBadge(id, value) {
    const win = this.wins[id];
    if (win && win.badge !== value) { win.badge = value; this.renderTasks(); }
  }

  setTitle(id, text) {
    const win = this.wins[id];
    if (win && win.title.textContent !== text) { win.title.textContent = text;win.w.setAttribute('aria-description',text); this.renderTasks(); }
  }

  refresh() {
    for (const win of Object.values(this.wins)) if (win.open && !win.min && win.app.refresh) win.app.refresh(win);
  }

  persist() {
    const out = { ...this.saved };
    for (const [id, w] of Object.entries(this.wins)) if(w.app.resourceKind!=='playerApp'&&!w.app.transient)out[id] = { ...w.rect, snap:w.snap, max: w.max, open: w.open };
    out._open = Object.values(this.wins).filter(w => w.open&&w.app.resourceKind!=='playerApp'&&!w.app.transient).map(w => w.app.id);
    this.saved=out;
    try { localStorage.setItem(UI_KEY, JSON.stringify(out)); } catch {}
  }

  restore(defaults) {
    const ids = this.saved._open && this.saved._open.length ? this.saved._open : defaults;
    for (const id of ids) if (this.apps[id]) this.open(id);
    if (this.wins.terminal && this.wins.terminal.open) this.focus('terminal');
  }
}
