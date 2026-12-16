import {linkDifficulty} from './living.js';
import {introGuidance,guidanceMode,setGuidanceMode} from './onboarding.js';
import {NoticePresenter,MailToastPresenter,acknowledgeNotice,noticesMuted,setNoticesMuted,normalizeSound,readSound,writeSound,soundEnabled} from './notifications.js';
import {readUI,writeUI,applyUI,DEFAULT_UI} from './ui-preferences.js';
import { Terminal, parse, terminalEditor, terminalMonitor } from './terminal.js';
import { explicitInputMode, focusForTyping, dismissTouchInput } from './input-focus.js';
import { installMobileViewport } from './mobile-viewport.js';
import { TouchAssistant, GreyClipboard, TOUCH_MODES, touchEnabled, touchSuggestions, commandArgument } from './touch-terminal.js';
import { Game } from './game.js';
import { developerSession } from './deployment.js';
import { foregroundDelta,dateOf,fmt } from './clock.js';
import { COMMANDS, complete, resolveCommand, expandAlias, shellArgs, textPlan, runTextPlan, terminalPrompt } from './commands.js';
import { normalize } from './fs.js';
import * as writingFS from './fs.js';
import {NPC_PACKAGES as writingPackages} from './software.js';
import {PARTS as writingParts} from './rig.js';
import {hostingStatus as writingHosting} from './hosting-status.js';
import {publishResidentWriting} from './social.js';
import {seedDigitalHistory} from '../local-writing/v14-content.js';
import {installLiveWriting,writingMonitorSnapshot} from '../local-writing/live.js';
import {mobileWritingDevice} from '../local-writing/v14-policy.js';
import {listExecutables,readExecutable} from './program-package.js';
import {appShortcuts,setAppShortcut} from './program-app-settings.js';
import {localFileSession as writingLocalSession} from './file-access.js';
import {desktopLayout,setDesktopPin,addWebsiteShortcut,removeWebsiteShortcut} from './desktop-layout.js';
import {newsHost,POS_WIKI_HOST} from './web.js';
import {UNDERGROUND} from './underground.js';
import { WindowManager } from './wm.js';
import { WindowSwitcher } from './window-switcher.js';
import {openApplicationWindow,syncApplicationShortcuts} from './program-window.js';
import { makeApps, makeExplorer, makeNotepad, GLYPHS } from './apps.js';
import { downloadSessionFile, uploadSessionFile, sessionLive, explorerError, readSessionNode, localFileSession } from './file-access.js';
import { DISTRICTS, LOCATIONS, INTERNET } from './living.js';
import {mapLogin} from './network-discovery.js';

const $ = id => document.getElementById(id);
installMobileViewport();
// Only an explicit preview build can enable the #dev testing shortcut.
// Published builds always run at normal speed, regardless of URL fragments.
const DEV = developerSession(location.hash);
const SPEED = DEV ? 90 : 1;
let g = null, mode = 'login';
let soundStorage=null;try{soundStorage=window.localStorage;}catch{}
let soundPrefs=readSound(soundStorage),audioContext=null,lastWarning=-Infinity;
// Original, quiet synthesized UI effects. Never fetch an audio asset.
function unlockAudio(){
 if(soundPrefs.muted||!soundPrefs.volume)return;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;audioContext??=new C();if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});}catch{}
}
for(const event of ['pointerdown','keydown'])document.addEventListener(event,e=>{if(e.isTrusted)unlockAudio();},{passive:true});
function playSound(kind){
 if(!soundEnabled(soundPrefs,kind)||!audioContext||audioContext.state!=='running'||document.hidden)return false;
 if(kind==='warning'&&performance.now()-lastWarning<1600)return false;
 if(kind==='warning')lastWarning=performance.now();
 try{
  const notes=kind==='startup'?[392,523.25,659.25]:kind==='mail'?[587.33,783.99]:[293.66,220];
  const start=audioContext.currentTime;
  for(const [i,f] of notes.entries()){
   const at=start+i*.105,osc=audioContext.createOscillator(),gain=audioContext.createGain();
   osc.type='sine';osc.frequency.value=f;gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(.07*soundPrefs.volume/100,at+.018);gain.gain.exponentialRampToValueAtTime(.0001,at+.19);
   osc.connect(gain);gain.connect(audioContext.destination);osc.start(at);osc.stop(at+.20);osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }return true;
 }catch{return false;}
}
const terminals = [];
let activeTerm = null, seq = 0;
const greyClipboard=new GreyClipboard(),touchMedia=window.matchMedia('(pointer: coarse)');
const TOUCH_KEY='greyline.touch-assistance';
let touchMode='auto';
try{const stored=localStorage.getItem(TOUCH_KEY);if(TOUCH_MODES.includes(stored))touchMode=stored;}catch{}
const assistEnabled=()=>touchEnabled(touchMode,touchMedia.matches);
function refreshTouch(){for(const entry of terminals)entry.touch?.refresh();}
function canPrepare(entry,line){
  if(mode!=='play'||!g||!entry.open||!entry.shell||g.s.busted)return false;
  const [name]=parse(line),cmd=resolveCommand(g,entry.shell.sess,name);if(!cmd||cmd.item&&!g.hasItem(cmd.item))return false;
  if(entry.shell.sess.kind==='file'&&!cmd.file)return false;
  if(!g.livingOnline()&&cmd.group==='net'&&!['ifconfig','exit','exploits','browse'].includes(name))return false;
  if(['jobs','submit','shop'].includes(name)&&!g.livingWorkReady())return false;
  return true;
}
touchMedia.addEventListener?.('change',refreshTouch);

const wm = new WindowManager({ desk: $('desk'), icons: $('icons'), tasks: $('tasks') });
const os = {
  devMode:DEV,writingSnapshot:writingMonitorSnapshot,browserTransport:true,
  devSpeed(value){if(DEV&&g&&[1,90].includes(value))g.timeScale=value;},
  get g() { return mode === 'play' ? g : null; },
  wm,
  shell() { return activeTerm && activeTerm.shell; },
  refresh: () => refresh(),
  openApp: id => wm.launch(id),
  openTerminal: () => createTerminal(),
  async copyText(value){const text=String(value);greyClipboard.add(text,commandArgument(text)||text);refreshTouch();try{await navigator.clipboard.writeText(text);return true;}catch{return false;}} ,
  async mapConnect(id){
    const entry=(activeTerm?.open?activeTerm:terminals.filter(t=>t.open).at(-1))||createTerminal();
    if(!entry){window.alert('Cannot open a terminal with the available memory.');return;}
    wm.open(entry.id);
    if(entry.term.busy){entry.term.out('Terminal is busy. Finish or cancel the current command first.','warn');return;}
    const login=mapLogin(g,entry.shell,id);
    if(login.err){entry.term.out(login.err,'err');return;}
    const user=commandArgument(login.user+'@'+login.address),pw=commandArgument(login.password);
    if(!user||!pw){entry.term.out('Saved login cannot be represented by the terminal command.','err');return;}
    entry.term.echo('ssh '+user+' [saved password] '+login.port);
    await run(entry,'ssh '+user+' '+pw+' '+login.port,id);
  },
  // Run a command with no terminal echo; used by app buttons (money/jobs, not sessions).
  quiet(name, args) {
    const lines = [];
    if (!g || mode !== 'play') return lines;
    const sh = {sess:localFileSession(g),remote:false,sessions:[localFileSession(g)]};
    const ctx = {
      g, sh,
      out: (t, c) => lines.push({ t, c }),
      wait: async () => true, progress: async () => true,
      res: p => { const s = sh.sess; return normalize(p, s.cwd, s.user === 'root' ? '/root' : `/home/${s.user}`); },
      clear() {}, history: [], openApp: id => wm.launch(id), openTerminal: () => createTerminal(), browse: url => os.browse(url), restart: () => location.reload(),
    };
    if(['jobs','submit','shop'].includes(name)&&!g.livingWorkReady())return [{t:'Connect and join Accomplice to access work and tools. Read your invitation in Mail.',c:'err'}];
    const cmd=resolveCommand(g,sh.sess,name);if(!cmd)return [{t:'Command unavailable.',c:'err'}];
    cmd.run(ctx,args);
    g.checkJobs(); saveCurrent();
    return lines;
  },
  openNote(path=null,s=null){
    if(path&&explorerError(g,s))return;
    const id='notepad'+(++seq);wm.define(makeNotepad(os,id));
    const win=wm.open(id);if(path&&!win.app.load(path,s))wm.close(id);return win;
  },
  openFile(path,s){return os.openNote(path,s);},
  openExecutable(path,s){if(!s?.local||!sessionLive(g,s)||!readSessionNode(g,s,path)?.x||!path.endsWith('.pex'))return;const result=openApplicationWindow(os,path,GLYPHS.resources);if(result.ok)return;const win=wm.open('programs');win.app.openPath(path);},
  openExplorer(s){
    if(explorerError(g,s))return;
    if(s.local&&s.user===g.p.user){wm.open('files');return;}
    const existing=Object.values(wm.wins).find(w=>w.open&&w.app.resourceKind==='files'&&w.app.session===s);
    if(existing){wm.open(existing.app.id);return;}
    const id='explorer'+(++seq);wm.define(makeExplorer(os,id,s));wm.open(id);
  },
  async downloadFile(s,path,folder=null,expected=null,onProgress=null){return os.fileTransfer(s,(game,progress)=>downloadSessionFile(game,s,path,progress,folder,expected),onProgress);},
  async uploadFile(s,source,folder,expected=null,onProgress=null){return os.fileTransfer(s,(game,progress)=>uploadSessionFile(game,s,source,folder,progress,expected),onProgress);},
  async fileTransfer(s,transfer,onProgress=null){
    const entry=terminals.find(t=>t.open&&t.shell?.sessions.includes(s));
    if(!entry||entry.term.busy)return {err:'Originating terminal is unavailable or busy.'};
    entry.term.setBusy(true);
    try{
      const r=await transfer(g,(l,w,k)=>progressTask(entry,l,w,k,false,onProgress));
      if(r.ok){g.checkJobs();saveCurrent();}
      return r;
    }catch(e){return {err:'Transfer could not complete: '+e.message};}
    finally{entry.term.setBusy(false);refresh();}
  },
  browse(url) { const win = wm.open('browser'); if (url) win.app.goTo(url); },
  openMethodLesson(id){const win=wm.open('developer');return win?.app.openLesson(id)===true;},
};
const launcherIds=new Set();
wm.onIconOrder=ids=>{
  if(!os.g)return;
  desktopLayout(g).order=ids;
  saveCurrent();
};
function syncDesktopLayout(){
 if(!os.g)return;
 const layout=desktopLayout(g);
 for(const id of launcherIds){
  const allowed=!['netscope','scanlan'].includes(id)||g.hasItem(id);
  if(allowed&&layout.pins.includes(id))wm.pinLauncher(id);else wm.unpinLauncher(id);
 }
 const wanted=new Set(layout.websites.map(x=>x.id));
 for(const a of Object.values(wm.apps))if(a.websiteShortcut&&!wanted.has(a.id))wm.removeLauncher(a.id);
 for(const x of layout.websites)if(!wm.apps[x.id])wm.register({id:x.id,title:x.title,glyph:GLYPHS.browser,websiteShortcut:true,onLaunch:()=>os.browse(x.url)});
 if(Array.isArray(layout.order)){
  const icons=new Map([...$('icons').querySelectorAll('button.icon')].map(icon=>[icon.dataset.app,icon]));
  let cursor=$('icons').firstElementChild;
  for(const id of layout.order){
   const icon=icons.get(id);if(!icon)continue;
   if(cursor!==icon)$('icons').insertBefore(icon,cursor);
   cursor=icon.nextElementSibling;icons.delete(id);
  }
 }
}
let startSection='apps';
function selectStartSection(name){
 startSection=name;
 $('start-apps').hidden=name==='settings';
 $('start-options').hidden=name!=='settings';
 for(const b of $('start-nav').children)b.setAttribute('aria-pressed',String(b.dataset.section===name));
 $('start-search').value='';
 $('start-apps').scrollTop=0;
 renderStartApplications();
}
function renderStartApplications(){
 if(!os.g||startSection==='settings')return;
 syncDesktopLayout();
 const root=$('start-apps'),layout=desktopLayout(g),filter=$('start-search').value.trim().toLowerCase();
 const oldScroll=root.scrollTop;
 root.replaceChildren();
 function group(label,items,grid=false){
  const matches=items.filter(x=>!filter||x.title.toLowerCase().includes(filter));
  if(!matches.length)return;
  const section=document.createElement('section'),heading=document.createElement('h3');
  heading.className='start-category';heading.textContent=label;
  section.append(heading);
  if(grid)section.className='quick-grid';
  for(const x of matches){
   const line=document.createElement('div');line.className='start-app-row';
   const b=document.createElement('button');b.type='button';b.innerHTML=x.glyph;
   const title=document.createElement('span');title.textContent=x.title;b.append(title);
   if(x.note){const note=document.createElement('small');note.textContent=x.note;b.append(note);}
   b.title=x.title;b.className='launch-app';b.onclick=()=>{setStart(false);x.launch();};
   line.append(b);
   if(x.pin){
    const p=document.createElement('button');p.type='button';p.className='start-pin';
    p.textContent=x.label;p.setAttribute('aria-label',x.label+' '+x.title);p.title=x.label==='Remove'?'Remove website shortcut':x.label==='Pin'?'Pin to desktop':'Unpin from desktop';
    p.onclick=()=>{x.pin();renderStartApplications();};line.append(p);
   }
   section.append(line);
  }
  root.append(section);
 }
 const windows=Object.values(wm.wins).filter(w=>w.open).sort((a,b)=>Number(b.w.style.zIndex)-Number(a.w.style.zIndex));
 if(startSection==='windows'||filter)group('Open windows',windows.map(w=>({title:w.title.textContent,glyph:w.app.glyph,note:w.min?'Minimized':wm.active===w.app.id?'Active':'Open',launch:()=>wm.activate(w.app.id)})));
 if(startSection!=='windows'){
  const ids=[...launcherIds].filter(id=>!['netscope','scanlan'].includes(id)||g.hasItem(id));
  const appInfo=id=>({title:wm.apps[id].title,glyph:wm.apps[id].glyph,launch:()=>wm.launch(id)});
  if(!filter)group('On your desktop',[...$('icons').children].map(x=>x.dataset.app).filter(id=>wm.apps[id]?.launcher).slice(0,8).map(appInfo),true);
  for(const [name,items] of [['All applications',ids.filter(id=>!['jobs','news','shop'].includes(id))],['Web services',ids.filter(id=>['jobs','news','shop'].includes(id))]]){
   group(name,items.map(id=>{
    const pinned=layout.pins.includes(id);
    return {...appInfo(id),label:pinned?'Unpin':'Pin',pin:()=>{setDesktopPin(g,id,!pinned);saveCurrent();}};
   }).sort((a,b)=>a.title.localeCompare(b.title)));
  }
  const packages=listExecutables(g).map(x=>({path:x.path,r:readExecutable(g,x.path)})).filter(x=>x.r.ok&&x.r.program.interface);
  group('Your applications',packages.map(({path,r})=>{
   const pinned=appShortcuts(g).some(x=>x.path===path);
   return {title:r.name,glyph:GLYPHS.resources,label:pinned?'Unpin':'Pin',launch:()=>os.openExecutable(path,writingLocalSession(g)),pin:()=>{
    const result=setAppShortcut(g,path,!pinned,r.text);
    if(!result.ok){$('start-error').textContent=result.error;return;}
    syncApplicationShortcuts(os,GLYPHS.resources);saveCurrent();
   }};
  }));
  group('Website shortcuts',layout.websites.map(x=>({title:x.title,glyph:GLYPHS.browser,label:'Remove',launch:()=>os.browse(x.url),pin:()=>{removeWebsiteShortcut(g,x.id);saveCurrent();}})));
 }
 if(!root.childElementCount){const empty=document.createElement('p');empty.className='start-empty';empty.textContent=filter?'No matches. Try a different name.':'No windows open.';root.append(empty);}
 root.scrollTop=filter?0:oldScroll;
}

for(const app of makeApps(os)){
 if(app.id==='jobs')app.onLaunch=()=>os.browse(UNDERGROUND.host+'/work');
 if(app.id==='news')app.onLaunch=()=>os.browse(newsHost(g));
 if(app.id==='shop')app.onLaunch=()=>os.browse(UNDERGROUND.host+'/tools');
 launcherIds.add(app.id);wm.register(app,false);
}
wm.register({id:'new-term',title:'Terminal',glyph:GLYPHS.terminal,onLaunch:()=>createTerminal()},false);launcherIds.add('new-term');
wm.register({id:'pos-wiki',title:'POS Wiki',glyph:GLYPHS.wiki,onLaunch:()=>os.browse(POS_WIKI_HOST)},false);launcherIds.add('pos-wiki');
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
    '<button data-k="keyboard" aria-label="Toggle keyboard" aria-pressed="false" title="Toggle keyboard">Keyboard</button>' +
    '<button data-k="enter" class="go" aria-label="Execute command">&crarr;</button></nav>';
  return {
    wrap,
    out: wrap.querySelector('.out'), input: wrap.querySelector('.cmd'),
    prompt: wrap.querySelector('.prompt'), screen: wrap.querySelector('.screen'), keys: wrap.querySelector('.keys'),
  };
}

function createTerminal() {
  if (mode !== 'play' || !g) return null;
  if (terminals.filter(t => t.open).length >= g.maxTerminals() || !g.resourceCanOpenTerminal()) {
    const t = activeTerm && activeTerm.term;
    if (t) {
      wm.open(activeTerm.id);
      t.out(`Opened your existing terminal. Available memory limits additional windows. Check Resource Monitor. One window is enough for contracts.`, 'dim');
    }else window.alert('Not enough available memory to open a terminal. Close an unused application and try again.');
    return null;
  }
  const id = 'term' + (++seq);
  const dom = buildTerminalDOM();
  const term = new Terminal(dom);term.onAlert=()=>playSound('warning');
  const entry = { id, term, dom: dom.wrap, shell: null, open: true };
  terminals.push(entry);
  entry.touch=new TouchAssistant({wrap:dom.wrap,term,clipboard:greyClipboard,enabled:assistEnabled,
    context:()=>touchSuggestions(entry.shell?.sess,g?.livingOnline()),
    allowed:line=>canPrepare(entry,line)});
  entry.touch.refresh();

  term.onSubmit = line => run(entry, line);
  term.onComplete = line => (g && mode === 'play' && entry.shell ? complete(g, entry.shell, line) : null);
  const keyboard=dom.keys.querySelector('[data-k="keyboard"]');
  const syncKeyboard=()=>keyboard.setAttribute('aria-pressed',String(document.activeElement===dom.input));
  dom.input.addEventListener('focus',syncKeyboard);
  dom.input.addEventListener('blur',syncKeyboard);
  dom.keys.addEventListener('pointerdown',e=>{if(explicitInputMode()||e.target.closest('[data-k="keyboard"]'))e.preventDefault();});
  dom.keys.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    const k = b.dataset.k;
    if (k === 'keyboard') { term.toggleKeyboard(); return; }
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
      if(entry.terminalPanel)return entry.terminalPanel.close();
      if (!term.busy) return true;
      term.out('A command is still running. Press Ctrl+C to cancel before closing.', 'warn');
      return false;
    },
    mount(body) { body.classList.add('term-body'); body.append(dom.wrap); },
    onFocus(win, focusInput = true) {
      activeTerm = entry;
      if (entry.shell) refresh();
      if (focusInput && !explicitInputMode()) setTimeout(() => { if (entry.open && wm.active === id && !entry.dom.closest('.win')?.hidden) entry.terminalPanel?entry.terminalPanel.focus():term.focus(); }, 0);
    },
    onClosed() {
      entry.open = false;
      g.resourceEndTask(entry.id);
      if (entry.shell) { entry.shell.disconnectAll(); g.dropShell(entry.shell); entry.shell = null; }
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
// Foreground work is registered for the duration of each progress operation.
async function progressTask(entry,label,work,kind,useRemote=true,onProgress=null){
  const game=g,session=entry.shell?.sess;
  if(!g.resourceStartTask(entry.id,label,kind,undefined,useRemote?session:null)){entry.term.out('Insufficient memory for this operation. Close unused apps.','warn');return false;}
  const slow=kind==='net'&&game.livingWired()&&game.livingStarterLine();
  const amount=slow&&!['transferring','uploading'].includes(label)?work*.02:work;
  try{return await entry.term.progress(label,amount,()=>{
    if(g!==game||!entry.open||entry.shell?.sess!==session||!game.resourceTaskValid(entry.id)){entry.term.cancelled=true;return 0;}
    return Math.min(Math.max(slow ? .000001 : .02,game.resourceTaskRate(entry.id,kind)),Math.max(slow ? .000001 : .02,amount/.4));
  },onProgress);}
  finally{game.resourceEndTask(entry.id);}
}

let noticePresenter=null,mailToastPresenter=null,noticeKey='';
function renderNotices(){
 if(!g||mode!=='play'||!noticePresenter)return;
 const now=performance.now(),q=noticePresenter.update(g,now),incoming=mailToastPresenter?.update(g,now,noticesMuted(g));
 if(q.freshCritical)playSound('warning');if(incoming?.fresh)playSound('mail');
 const key=JSON.stringify([noticePresenter.key,q.transient?.id,noticesMuted(g),mailToastPresenter?.revision]);
 if(key===noticeKey)return;noticeKey=key;
 const critical=$('critical-notices'),brief=$('brief-notice'),list=$('notice-list');
 const make=(r,full)=>{const card=document.createElement('article');card.className='notice-card notice-'+r.level;
  const title=document.createElement('strong');title.textContent=(r.level==='critical'?'Critical · ':r.level==='important'?'Important · ':'')+r.title+(r.count>1?' ×'+r.count:'');
  const text=document.createElement('p');text.textContent=full?r.body:r.from;
  const open=document.createElement('button');open.type='button';open.textContent='Open Mail';open.onclick=()=>{setNoticePanel(false);const win=wm.open('mail'),message=g.s.mail.find(m=>r.ids.includes(m.id));if(message)win.app.openMessage(message);};
  card.append(title,text,open);
  if(['Rental office','Electric utility','Prestige OS Network'].includes(r.from)||r.from==='Civic Office'){
    const action=document.createElement('button'),civic=r.from==='Civic Office';
    action.type='button';action.textContent=civic?'Case Desk':'Living & Network';
    action.onclick=()=>{setNoticePanel(false);wm.open(civic?'justice':'living');};
    card.append(action);
  }
  if(r.unread){const ack=document.createElement('button');ack.type='button';ack.textContent='Mark read';ack.onclick=()=>{acknowledgeNotice(g,r.id);renderNotices();saveCurrent();};card.append(ack);}
  return card;
 };
 critical.replaceChildren(...q.critical.map(r=>make(r,false)));critical.hidden=!q.critical.length;
 brief.replaceChildren();brief.classList.toggle('mail-popup',!!incoming?.message);
 if(incoming?.message){
  const m=incoming.message,header=document.createElement('div');header.className='mail-toast-header';
  const brand=document.createElement('strong');brand.textContent='Prestige Mail';const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Dismiss new mail notification');close.onclick=()=>{mailToastPresenter.dismiss();renderNotices();};header.append(brand,close);
  const open=document.createElement('button');open.type='button';open.className='mail-toast-open';open.setAttribute('aria-label','Open new mail');
  const sender=document.createElement('strong');sender.textContent=m.from;
  const subject=document.createElement('span');subject.className='mail-toast-subject';subject.textContent=m.subj||m.subject||'(no subject)';
  const preview=document.createElement('span');preview.className='mail-toast-preview';preview.textContent=String(m.body||'').replace(/\s+/g,' ').slice(0,135);
  open.append(sender,subject,preview);open.onclick=()=>{const win=wm.open('mail');if(win.app.openMessage(m)){mailToastPresenter.dismiss();renderNotices();}};
  brief.append(header,open);
 }else if(q.transient){const b=document.createElement('span');b.textContent=q.transient.title+' · '+q.transient.from;brief.append(b);}
 brief.hidden=!incoming?.message&&!q.transient;
 list.replaceChildren(...q.history.map(r=>make(r,true)));if(!q.history.length)list.textContent='No notices.';
 $('notice-mute').checked=noticesMuted(g);
 const unread=q.history.reduce((sum,r)=>sum+r.unread,0);$('notice-button').textContent=unread?'Notices ('+unread+')':'Notices';
}
function setNoticePanel(open){if(open){setStart(false);showNetwork(false);dismissTouchInput();}$('notice-panel').hidden=!open;$('notice-button').setAttribute('aria-expanded',String(open));if(open){noticeKey='';renderNotices();}}
$('notice-button').addEventListener('click',()=>setNoticePanel($('notice-panel').hidden));
$('notice-close').addEventListener('click',()=>setNoticePanel(false));
$('notice-mute').addEventListener('change',()=>{if(!g||mode!=='play')return;setNoticesMuted(g,$('notice-mute').checked);renderNotices();saveCurrent();});
function connectionLabel(){
  if(g.livingRestricted())return 'RESTRICTED';
  return g.livingAttachment()?.publicIp || (g.livingOnline()?'CONNECTED':'OFFLINE');
}
function status() {
  if (!g || mode !== 'play') return;
  renderNotices();
  $('connection-kind').textContent=g.livingAttachment()?.publicIp?'Public IP':'Network';
  $('s-ip').textContent = connectionLabel();
  $('s-ip').title=g.livingStatus();
  refreshNetworkTray();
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
  const u = g.unreadInbox();
  $('s-mail').textContent = u ? `${u} new` : 'none';
  $('mailstat').classList.toggle('new', u > 0);
  const mi = document.querySelector('.icon[data-app="mail"]');
  if (mi) mi.dataset.badge = u || '';
  wm.setBadge('mail', u || '');
  const f = g.timeText();
  $('s-date').textContent = `${f.date} ${f.time}`;
  $('clock').textContent=f.time;$('clock').title=f.date+' '+f.time;renderCalendar();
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
  const resourceWindow=wm.wins.resources;
  if(resourceWindow?.open&&!resourceWindow.min)resourceWindow.app.liveUpdate();
  const netWindow=wm.wins.netscope;
  if(netWindow?.open&&!netWindow.min&&g.hasItem('netscope'))netWindow.app.liveUpdate();
  const jobsWindow=wm.wins.jobs;
  if(jobsWindow?.open&&!jobsWindow.min)jobsWindow.app.liveUpdate();
  const browserWindow=wm.wins.browser;if(browserWindow?.open&&!browserWindow.min)browserWindow.app.liveUpdate();
  const caseStatus=g.justiceStatus(),caseBadge=g.s.justice.phase!=='clear'?'!':'';
  const caseIcon=document.querySelector('.icon[data-app="justice"]');
  if(caseIcon)caseIcon.dataset.badge=caseBadge;
  wm.setBadge('justice',caseBadge);
  $('heat').title=caseStatus.label+' · '+caseStatus.points+' unresolved evidence points';
  const caseWindow=wm.wins.justice;
  if(caseWindow?.open&&!caseWindow.min)caseWindow.app.liveUpdate();
  $('s-chain').textContent = sh && sh.remote ? sh.sessions.map(s => s.m.host).join(' > ') : '';
  for(const w of Object.values(wm.wins))if(w.open&&(w.app.resourceKind==='files'||w.app.resourceKind==='notepad')){
    if(w.app.session&&!sessionLive(g,w.app.session)||w.app.doc&&!sessionLive(g,w.app.doc.s))w.app.refresh();
  }
  for(const w of Object.values(wm.wins))if(w.open&&w.app.resourceKind==='playerApp')w.app.refresh();
  const programsWindow=wm.wins.programs;
  if(programsWindow?.open&&!programsWindow.min)programsWindow.app.liveUpdate();
  const mapWindow=wm.wins.map;
  if(mapWindow?.open&&!mapWindow.min)mapWindow.app.liveUpdate();
  const scanWindow=wm.wins.scanlan;if(scanWindow?.open&&!scanWindow.min)scanWindow.app.liveUpdate();
  const monitorWindow=wm.wins['writing-monitor'];
  if(monitorWindow?.open&&!monitorWindow.min)monitorWindow.app.liveUpdate();
  const studioWindow=wm.wins.developer;
  if(studioWindow?.open)studioWindow.app.liveUpdate();
  for (const t of terminals) {
    if (!t.open || !t.shell) continue;
    t.terminalPanel?.refresh?.();
    t.term.setPrompt(terminalPrompt(g,t.shell));
    t.touch?.refresh();
    wm.setTitle(t.id, `Terminal - ${t.shell.sess.user}@${t.shell.sess.m.host}`);
  }
}

function refresh() { status(); if (g && mode === 'play') {wm.refresh();if(!$('start-menu').hidden)refreshIntroMenu();} }

function makeCtx(entry) {
  const game=g,session=entry.shell.sess,epoch=g.connectionEpoch||0;
  const valid=()=>g===game&&mode==='play'&&entry.open&&entry.shell.sess===session&&(game.connectionEpoch||0)===epoch;
  const checked=async work=>{const ok=await work;if(ok&&!valid()){entry.term.out('Operation cancelled: connection or session changed.','warn');return false;}return ok;};
  return {
    g, sh: entry.shell,
    out: (t, c, actions) => entry.term.out(t,c,actions?.map(a=>({...a,valid}))),
    wait: ms => checked(entry.term.wait(ms)),
    cancelled:()=>entry.term.cancelled||!valid(),
    progress: (l, s, kind) => checked(progressTask(entry,l,s,kind,!['transferring','uploading'].includes(l))),
    res: p => { const s = entry.shell.sess; return normalize(p, s.cwd, s.user === 'root' ? '/root' : `/home/${s.user}`); },
    clear: () => entry.term.clear(),
    history: entry.term.history,
    monitor:(read,control)=>terminalMonitor(entry,read,control),
    openEditor:draft=>terminalEditor(entry,draft,path=>{
      entry.term.out('Saved '+path,'dim');saveCurrent();refresh();
    }),
    openApp: id => wm.launch(id),
    openExplorer: s=>os.openExplorer(s),
    openTerminal: () => createTerminal(),
    browse: url => os.browse(url),
    restart: () => location.reload(),
  };
}

async function run(entry, line, expectedMapTarget=null) {
  const term = entry.term;
  if (mode !== 'play' || !g || !entry.shell) return;
  if(entry.terminalPanel)return;
  const typed=line;
  line=expandAlias(g,entry.shell.sess,line);
  const words = parse(line);
  if (!words.length) return;
  const [name] = words;
  const cmd = resolveCommand(g,entry.shell.sess,name);
  if(!cmd){if(Object.hasOwn(COMMANDS,name)&&!entry.shell.sess.local)return term.out(`${name}: unavailable in this session. Type help for permitted commands or exit to return to the previous session.`, 'err');return term.out(`${name}: command not found or executable unavailable. Check /bin, Mail or POS Wiki.`, 'err');}
  if(cmd.item&&!g.hasItem(cmd.item))return term.out(`${name}: required tool is not installed. Review available tools after joining Accomplice.`, 'err');
  if (g.s.busted && !['newgame', 'help', 'clear', 'status'].includes(name)) return term.out('Access revoked following arrest. Use Start > Log out to close the session.', 'err');
  if(!g.livingOnline()&&cmd.group==='net'&&!['ifconfig','exit','exploits','browse'].includes(name))return term.out('Offline. Click the network icon in the taskbar to connect.','err');
  if(['jobs','submit','shop'].includes(name)&&!g.livingWorkReady())return term.out('Connect and join Accomplice using the address in your anonymous invitation. Read Mail or open POS Wiki for guidance.','err');
  if (entry.shell.sess.kind === 'file' && !cmd.file) return term.out(`${name}: unavailable in file-access mode. Use exit to return to your previous session; no second terminal needed. Type tutorial for contract help.`, 'err');
  term.setBusy(true);
  try {
    const ctx=makeCtx(entry);
    ctx.line=line;
    ctx.viaAlias=typed!==line;
    ctx.expectedMapTarget=expectedMapTarget;
    const plan=textPlan(line,entry.shell.sess);
    if(plan){
      const work=runTextPlan(ctx,plan);
      if(work)await work;
    }else await cmd.run(ctx,shellArgs(line,entry.shell.sess));
  }
  catch (e) { term.out('error: ' + e.message, 'err'); if(DEV)console.error(e); }
  term.setBusy(false);
  if (mode === 'play' && g && !g.saveDisabled) { g.checkJobs(); saveCurrent(); refresh(); }
}

function welcome(entry, fresh) {
  const t = entry.term;
  t.out('');
  t.out(fresh ? `Welcome, ${g.p.user}.` : `Welcome back, ${g.p.user}.`, 'ok');
  t.out(`Network · ${connectionLabel()}   Balance · $${g.p.money.toLocaleString('en-US')}   Mail · ${g.unreadInbox()} unread`);
  if (g.s.busted) t.out('This profile has ended. Use Start > Log out to create a new world without deleting this one.', 'warn');
  const intro=introGuidance(g);
  if(intro.automatic){t.out(intro.text,'dim');t.out('Type "tutorial" for help, "tutorial skip" to disable introductory guidance.','dim');}
  else if(!g.s.busted)t.out('Type "help" for commands or "tutorial" for optional guidance.','dim');
  refresh();
}

function hook(entry) {
  g.onMessage = (t, c) => { (activeTerm && activeTerm.term || entry.term).out(t, c); refresh(); };
  g.timeScale = SPEED; // developer mode accelerates in-game time (not trace/autosave)
  // Preview-only fixture tools. The preview build uses isolated profile storage.
  if (DEV) { g.p.money = Math.max(g.p.money, 100000); window.__greyline = g; }
}

// ---- login screen / independent local save profiles ----
function loginError(text = '') { $('login-error').textContent = text; }
let backupURL=null;
function clearBackup(){
  if(backupURL){URL.revokeObjectURL(backupURL);backupURL=null;}
  const link=$('backup-download');link.hidden=true;link.removeAttribute('href');
}
$('backup-import').addEventListener('change',async e=>{
  const input=e.currentTarget,file=input.files?.[0];input.value='';
  if(!file||mode!=='login')return;
  loginError();clearBackup();
  if(file.size>100*1024*1024)return loginError('Backup exceeds the 100 MiB limit.');
  if(!confirm('Import this trusted Bad Connection backup as a new profile? Existing profiles will not be overwritten.'))return;
  mode='importing';input.disabled=true;
  try{
    await Game.importBackup(await file.text());
    mode='login';await renderLogin();loginError('Backup imported as a new profile.');
  }catch(err){loginError('Import failed: '+(err?.message||'Storage unavailable.'));}
  finally{mode='login';input.disabled=false;}
});
window.addEventListener('pagehide',clearBackup);
async function renderLogin() {
  clearBackup();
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
    meta.textContent = slot.valid ? [slot.town, slot.date, slot.done + ' contracts', slot.reviews ? slot.reviews+' review'+(slot.reviews===1?'':'s') : '', slot.busted ? 'Arrested' : ''].filter(Boolean).join(' · ') : 'Incompatible or unreadable save';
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
    const exp=document.createElement('button');exp.className='profile-delete';exp.textContent='Export';exp.setAttribute('aria-label','Export profile '+slot.user);
    exp.disabled=!slot.valid;
    exp.addEventListener('click',async()=>{
      if(mode!=='login')return;
      mode='exporting';exp.disabled=true;loginError();clearBackup();
      try{
        const text=await Game.exportBackup(slot.key);
        backupURL=URL.createObjectURL(new Blob([text],{type:'application/json'}));
        const link=$('backup-download');link.href=backupURL;link.download='bad-connection-'+String(slot.user).replace(/[^a-z0-9_-]/gi,'_')+'-'+new Date().toISOString().slice(0,10)+'.json';link.hidden=false;
        loginError('Backup prepared. Tap Download backup and save it to Files.');
        link.focus();
      }catch(err){loginError('Export failed: '+(err?.message||'Storage unavailable.'));}
      finally{mode='login';exp.disabled=!slot.valid;}
    });
    row.append(sign,exp,del); list.append(row);
  }
}
async function saveCurrent() {
  if (!g || mode !== 'play' || g.saveDisabled) return false;
  const game=g;
  const ok = await game.save();
  if(g!==game||mode!=='play')return ok;
  $('save-warning').hidden = ok;
  if(!ok)$('start-saved').textContent='Unsaved session';
  if (ok) $('start-saved').textContent = 'Session saved · ' + game.stamp();
  return ok;
}
function enterDesktop(game, fresh) {
  clearBackup();
  greyClipboard.clear();
  wsReset();
  g = game; g.showExactHeat=presentation.heat==='on'; mode = 'play';noticePresenter=new NoticePresenter(g,performance.now());mailToastPresenter=new MailToastPresenter(g);noticeKey='';playSound('startup');
  g.resourceWindows=()=>Object.values(wm.wins).filter(w=>w.open).map(w=>({id:w.app.id,name:w.app.title,kind:w.app.resourceKind||(w.app.id.startsWith('term')?'terminal':w.app.id)}));
  dismissTouchInput($('login'));
  $('login').hidden = true; $('os').hidden = false;
  $('start-user').textContent = g.p.user;
  syncApplicationShortcuts(os,GLYPHS.resources);syncDesktopLayout();
  const entry = createTerminal(); hook(entry);
  saveCurrent(); welcome(entry, fresh);
  if(!g.livingOnline())showNetwork(true);else entry.term.focus();
}
$('new-profile').addEventListener('submit', async e => {
  e.preventDefault(); loginError();
  const h = $('profile-handle').value.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,11}$/.test(h)) return loginError('Choose a valid 2–12 character handle.');
  if(mode!=='login')return;
  mode='creating';
  try {
    const pw=$('profile-root-password').value;
    if(!/^[^\s\x00-\x1f\x7f]{4,48}$/.test(pw)||h==='root'){mode='login';return loginError('Choose a non-root handle and a fictional password of 4–48 non-space characters.');}
    const game = Game.newGame(h,undefined,pw);$('profile-root-password').value='';
    // Only new cities get initial digital history. Loaded/imported profiles are never backfilled.
    seedDigitalHistory(game,writingFS);
    game.saveKey = Game.newSlotKey();
    if (!await game.save()) { mode='login'; return loginError('Could not create a save. Check browser storage availability and retry.'); }
    enterDesktop(game, true);
  } catch (err) { mode='login'; console.error(err); loginError('Could not create this profile. Existing saves are unchanged.'); }
});
// Network tray: only fictional Bad Connection links, no access to host Wi-Fi.
const networkSvg=(wired,signal=0)=>wired
  ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4M7 21h10M7 8h10v5H7zM9 11v2m3-2v2m3-2v2"/></svg>'
  : '<svg viewBox="0 0 24 24" aria-hidden="true"><path opacity="'+(signal>=4?1:.32)+'" d="M2 7a16 16 0 0 1 20 0"/><path opacity="'+(signal>=3?1:.32)+'" d="M5 11a11 11 0 0 1 14 0"/><path opacity="'+(signal>=2?1:.32)+'" d="M8 15a6 6 0 0 1 8 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>'+(signal===0?'<path d="M17 17l5 5m0-5-5 5"/>':'')+'</svg>';
let networkKey='',selectedAP=null;
const netEl=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
function showNetwork(open){
  $('network-flyout').hidden=!open;$('network-tray').setAttribute('aria-expanded',String(open));
  if(open){setNoticePanel(false);dismissTouchInput();$('start-menu').hidden=true;$('start-button').setAttribute('aria-expanded','false');selectedAP=g.s.living.linkLab.work?.id||null;networkKey='';$('network-feedback').textContent='';refreshNetworkTray();}
}
function networkAction(fn){
  const r=fn();$('network-feedback').textContent=r.err||r.message||'Connection updated.';
  $('network-feedback').className=r.err?'err':'ok';
  if(!r.err){selectedAP=g.s.living.linkLab.work?.id||selectedAP;networkKey='';saveCurrent();refresh();const w=wm.wins.browser;if(w?.app?.cur())w.app.go(w.app.cur(),false);}
}
function refreshNetworkTray(){
  if(!g||mode!=='play')return;
  const l=g.s.living,tray=$('network-tray'),wired=g.livingWired(),ap=l.wifi&&g.world.nets[l.wifi];
  const strength=l.link==='borrowed'?g.livingSignal(l.wifi):['shared','coffee'].includes(l.link)?3:0;
  const iconKey=wired?'wired':String(strength);
  if(tray.dataset.icon!==iconKey){tray.dataset.icon=iconKey;tray.innerHTML=networkSvg(wired,strength);}
  const label=wired?(g.livingStarterLine()?'56 kbps included wired':(l.rentalLimits?l.rentalLimits.speed+' Mbps included':g.internetPlan()?.name||'Wired')+' · Ethernet'):l.link==='borrowed'?(ap?.name||'Borrowed')+' Wi-Fi · '+strength+'/4 signal · '+g.resourceNetworkCapacity().toFixed(1)+' Mbps':l.link==='shared'?'Rental Wi-Fi · Connected':l.link==='coffee'?'Coffee shop Wi-Fi · Restricted':'Wi-Fi · Not connected';
  tray.title=label;tray.setAttribute('aria-label',label+'; open connections');
  if($('network-flyout').hidden)return;
  const aps=g.livingAccessPoints(),lab=g.linkStatus(),attachment=g.livingAttachment(),key=[attachment?.publicIp,attachment?.lan,g.livingToolsReady(),l.revision,l.link,l.wifi,l.district,l.location,selectedAP,lab?.stage,lab?.percent,...aps.map(a=>a.id+':'+a.security+':'+a.signal)].join('|');
  if(key===networkKey)return;networkKey=key;
  const cur=$('network-current'),list=$('network-list');cur.textContent='';list.textContent='';
  const current=netEl('div','net-row'),symbol=netEl('span','net-symbol');symbol.innerHTML=networkSvg(wired,strength);
  const details=netEl('div','net-details');details.append(netEl('strong','',label),netEl('small','',g.livingRestricted()?'Restricted access · rentals, banking and mail':attachment?'Internet access · Public IP '+attachment.publicIp+' · LAN '+attachment.lan:'No internet access'));
  current.append(symbol,details);cur.append(current);
  if(l.housing==='street'&&l.m25Start){
    if(l.link!=='coffee'){const coffee=netEl('button','btn','Connect to coffee shop Wi-Fi');coffee.onclick=()=>networkAction(()=>g.livingCoffee());list.append(coffee);}
  }
  if((g.livingStarterLine()||l.owned&&l.netUntil!=null)&&l.link!=='wired'&&!l.utility?.suspended){const guest=netEl('button','btn','Reconnect to personal wired internet');guest.onclick=()=>networkAction(()=>g.livingGuest());list.append(guest);}
  if(l.housing==='street'&&!l.m25Start){
    const area=netEl('label','net-area','Neighborhood'),sel=netEl('select','field');
    for(const [i,name] of DISTRICTS.entries()){const opt=netEl('option','',name);opt.value=i;sel.append(opt);}
    sel.value=l.district;sel.addEventListener('change',()=>networkAction(()=>g.livingMove(Number(sel.value))));area.append(sel);list.append(area);
    const street=netEl('label','net-area','Street location'),location=netEl('select','field');
    for(const spot of LOCATIONS){const opt=netEl('option','',spot.name);opt.value=spot.id;location.append(opt);}
    location.value=l.location;location.addEventListener('change',()=>{selectedAP=null;networkAction(()=>g.livingMoveLocation(Number(location.value)));});street.append(location);list.append(street);
    list.append(netEl('small','dim',aps.length+' access points within range. Move to another street to discover more.'));
  }
  if(wired){list.append(netEl('p','dim','Personal wired connection active. Nearby wireless networks are listed below.'));}if(g.livingWirelessAllowed()&&!g.livingToolsReady())list.append(netEl('p','dim','Install the networking executables from Mail into /bin to use LinkLab.'));
  if(l.housing!=='street')cur.append(netEl('small','dim','Housing + internet: $'+g.livingDailyCost()+'/day'));
  if(l.link==='shared')list.append(netEl('p','dim','Rental Wi-Fi is included with rent.'));
  if(g.livingWirelessAllowed()&&l.link==='borrowed'){
    const disconnect=netEl('button','btn ghost','Disconnect');disconnect.onclick=()=>networkAction(()=>{g.livingDisconnect();if(g.livingStarterLine()||l.owned&&l.netUntil!=null)g.livingGuest();return {ok:true};});cur.append(disconnect);
  }
  for(const a of aps){
    const row=netEl('div','net-access'),button=netEl('button','net-row'),sym=netEl('span','net-symbol');sym.innerHTML=networkSvg(false,a.signal);
    const desc=netEl('div','net-details');desc.append(netEl('strong','',a.name),netEl('small','',l.wifi===a.id?'Connected · '+a.signal+'/4 signal':linkDifficulty(a.security)+' · '+a.signal+'/4 signal'+(a.security>2?'':!g.livingWirelessAllowed()?' · not needed':g.linkKnown(a.id)?' · saved pass':'')));
    button.append(sym,desc,netEl('span','net-lock','🔒'));
    button.disabled=!g.livingWirelessAllowed()||a.security>2||l.wifi===a.id;
    button.setAttribute('aria-expanded',String(selectedAP===a.id));button.onclick=()=>{selectedAP=selectedAP===a.id?null:a.id;networkKey='';refreshNetworkTray();};
    row.append(button);
    if(selectedAP===a.id&&!button.disabled){
      const panel=netEl('div','net-connect linklab'),action=(label,fn)=>{const b=netEl('button','btn',label);b.onclick=()=>networkAction(fn);panel.append(b);return b;};
      panel.append(netEl('strong','','LinkLab · offline utility'));
      if(g.linkKnown(a.id)){
        panel.append(netEl('small','ok','Saved link pass · ready to connect'));
        action(a.signal?'Connect':'Waiting for signal',()=>g.livingConnect(a.id)).disabled=!a.signal;
      }else if(lab?.id===a.id){
        if(lab.stage==='ready'){
          const q=lab.report;
          if(q){
            panel.append(netEl('div','link-diagnostics','Survey complete · '+q.revision+'\nSignal: '+q.signal+'/4 · Sample: '+q.quality+'%\nConfiguration exposure: '+q.exposure+'% · Resistance: '+q.resistance+'%'));
            if(q.diagnostic)panel.append(netEl('small','dim',q.diagnostic));
            for(const method of q.methods){const b=action(method.label+' · '+method.estimate+'s',()=>g.linkSelect(a.id,method.id));b.disabled=method.id==='extend'&&(!q.signal||q.quality>=100);panel.append(netEl('small','dim',method.detail));}
          }
        }else{
          panel.append(netEl('small','dim',(lab.stage==='survey'?'Surveying network':lab.stage==='extend'?'Collecting more samples':'Processing link pass')+' · '+lab.percent+'%'));
          const bar=netEl('progress','link-progress');bar.max=100;bar.value=lab.percent;panel.append(bar);
        }
        action('Cancel',()=>g.linkCancel()).className='btn ghost';
      }else if(lab){
        panel.append(netEl('small','dim','LinkLab is working on another network.'));
        action('Cancel current session',()=>g.linkCancel()).className='btn ghost';
      }else{
        panel.append(netEl('small','dim','Analyze the selected network. Signal quality and computer performance affect processing time.'));
        action(a.signal?'Survey network':'Waiting for signal',()=>g.linkStart(a.id)).disabled=!a.signal;
      }
      row.append(panel);
    }
    list.append(row);
  }
  if(!aps.length&&!(l.housing==='street'&&l.m25Start))list.append(netEl('p','dim','No nearby networks found. Try another street or neighborhood.'));
}
$('network-tray').addEventListener('click',()=>showNetwork($('network-flyout').hidden));
$('network-close').addEventListener('click',()=>{showNetwork(false);$('network-tray').focus();});
$('network-settings').addEventListener('click',()=>{showNetwork(false);wm.open('living');});

// Optional introductory guidance is available without opening a terminal.
const introMenu=document.createElement('details');introMenu.className='writing-settings';
const introSummary=document.createElement('summary');introSummary.textContent='Getting started';
const introText=document.createElement('p');introText.className='dim';introText.setAttribute('role','status');
const introToggle=document.createElement('button');introToggle.type='button';
const introAction=document.createElement('button');introAction.type='button';
const introWiki=document.createElement('button');introWiki.type='button';introWiki.textContent='Read in POS Wiki';
const introCases=document.createElement('button');introCases.type='button';introCases.textContent='Open private inquiries';
introCases.addEventListener('click',()=>{
  if(!g||mode!=='play')return;
  setStart(false);
  const r=g.s.rentReview;
  os.browse('citydirectory.net/inquiries'+(r&&r.paid==null&&g.clock.min<r.until?'?id='+r.id:''));
});
introMenu.append(introSummary,introText,introCases,introAction,introWiki,introToggle);
introWiki.addEventListener('click',()=>{if(!g||mode!=='play')return;const q=introGuidance(g);setStart(false);os.browse(POS_WIKI_HOST+'/'+q.article);});
$('start-options').prepend(introMenu);
function refreshIntroMenu(){
  if(!g||mode!=='play')return;
  const q=introGuidance(g),off=guidanceMode(g)==='off';
  const label='Getting started'+(off?' · disabled':q.complete?' · complete':'');if(introSummary.textContent!==label)introSummary.textContent=label;
  if(introText.textContent!==q.text)introText.textContent=q.text;
  introToggle.textContent=off?'Enable introductory guidance':'Disable introductory guidance';
  const action={connect:'Open network connections',rent:'Open Prestige Rentals',invitation:'Open Mail',review:'Open Mail','first-job':'Open Contracts',assignment:'Open Contracts',reconnect:'Open network connections','restore-power':'Open network connections','restore-service':'Open Living & Network'}[q.stage];
  introCases.hidden=!['invitation','review','first-job','assignment','independent'].includes(q.stage);
  introAction.hidden=!action;introAction.textContent=action||'';
}
introToggle.addEventListener('click',()=>{if(!g||mode!=='play')return;setGuidanceMode(g,guidanceMode(g)==='off'?'resume':'skip');refreshIntroMenu();saveCurrent();});
introAction.addEventListener('click',()=>{
  if(!g||mode!=='play')return;
  const stage=introGuidance(g).stage;setStart(false);
  if(['connect','reconnect','restore-power'].includes(stage))showNetwork(true);
  else if(stage==='rent')os.browse('rentals.prestige');
  else if(stage==='invitation'||stage==='review')wm.open('mail');
  else if(['first-job','assignment'].includes(stage))wm.open('jobs');
  else if(stage==='restore-service')wm.open('living');
});
let calendarKey='';
function renderCalendar(){
 if(!os.g||$('calendar-panel').hidden)return;
 const now=dateOf(g.clock.min),year=now.getUTCFullYear(),month=now.getUTCMonth(),day=now.getUTCDate(),agenda=g.billingAgenda(),key=JSON.stringify([year,month,day,agenda]);
 $('calendar-today').textContent=g.timeText().long+' · '+g.timeText().time;
 if(calendarKey===key)return;calendarKey=key;
 $('calendar-title').textContent=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(now);
 const list=$('calendar-agenda');list.replaceChildren();
 const dates=new Set();
 for(const item of agenda){
   const d=fmt(item.at),button=document.createElement('button');
   dates.add(d.date);button.type='button';button.classList.toggle('warn',item.urgent);
   button.textContent=d.date+' · '+d.time+'  '+item.label;
   button.onclick=()=>{setCalendar(false);wm.open('living');};
   list.append(button);
 }
 const grid=$('calendar-grid');grid.textContent='';
 const add=(text,cls='')=>{const e=document.createElement('span');e.className=cls;e.textContent=text;grid.append(e);return e;};
 for(const d of ['S','M','T','W','T','F','S'])add(d,'dim');
 const offset=new Date(Date.UTC(year,month,1)).getUTCDay(),days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
 for(let i=0;i<offset;i++)add('');
 for(let i=1;i<=days;i++){const e=add(String(i),i===day?'today':'');if(i===day)e.setAttribute('aria-current','date');if(dates.has(fmt(g.clock.min+(i-day)*1440).date))e.classList.add('due');}
}
function setCalendar(open){$('calendar-panel').hidden=!open;$('clock').setAttribute('aria-expanded',String(open));if(open){calendarKey='';renderCalendar();}}
$('clock').addEventListener('click',()=>{if(!os.g)return;const open=$('calendar-panel').hidden;if(open){setStart(false);setNoticePanel(false);showNetwork(false);}setCalendar(open);});
function setSoundPanel(open){$('sound-panel').hidden=!open;$('sound-tray').setAttribute('aria-expanded',String(open));}
function syncSound(persist=false){
 soundPrefs=normalizeSound(soundPrefs);
 $('sound-volume').value=soundPrefs.volume;$('sound-level').textContent=soundPrefs.volume+'%';
 for(const k of ['muted','startup','mail','warning'])$('sound-'+k).checked=soundPrefs[k];
 $('sound-tray').classList.toggle('muted',soundPrefs.muted||!soundPrefs.volume);
 if(persist)$('sound-feedback').textContent=writeSound(soundStorage,soundPrefs)?'Sound settings saved.':'Sound settings applied for this session.';
}
syncSound();
$('sound-tray').addEventListener('click',()=>{const open=$('sound-panel').hidden;if(open){setStart(false);setNoticePanel(false);showNetwork(false);setCalendar(false);}setSoundPanel(open);});
$('sound-close').addEventListener('click',()=>{setSoundPanel(false);$('sound-tray').focus();});
$('sound-volume').addEventListener('input',()=>{soundPrefs={...soundPrefs,volume:Number($('sound-volume').value)};syncSound(true);});
for(const k of ['muted','startup','mail','warning'])$('sound-'+k).addEventListener('change',()=>{soundPrefs={...soundPrefs,[k]:$('sound-'+k).checked};syncSound(true);});
$('sound-preview').addEventListener('click',()=>{unlockAudio();const played=playSound('mail');$('sound-feedback').textContent=played?'Test chime played.':'Enable mail sound and volume; browser audio may need a user gesture.';});
function setStart(open) {
  if(open){setSoundPanel(false);setCalendar(false);setNoticePanel(false);showNetwork(false);dismissTouchInput();}
  else dismissTouchInput($('start-menu'));
  $('start-menu').hidden = !open;
  $('start-button').setAttribute('aria-expanded', String(open));
  if(open){$('start-error').textContent='';selectStartSection('apps');refreshIntroMenu();focusForTyping($('start-search'));}
}
$('start-button').addEventListener('click', () => setStart($('start-menu').hidden));
for(const b of $('start-nav').children)b.addEventListener('click',()=>selectStartSection(b.dataset.section));
$('start-search').addEventListener('input',()=>{
 const value=$('start-search').value;
 if(startSection!=='apps'){selectStartSection('apps');$('start-search').value=value;}
 renderStartApplications();
});
$('start-menu').addEventListener('keydown',e=>{
 if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
 const search=$('start-search'),buttons=[...$('start-apps').querySelectorAll('.launch-app')];
 if(e.target!==search&&!buttons.includes(e.target))return;
 if(e.target===search&&e.key==='Enter'&&search.value.trim()){e.preventDefault();buttons[0]?.click();return;}
 if(!['ArrowUp','ArrowDown'].includes(e.key)||startSection==='settings')return;
 e.preventDefault();
 const i=buttons.indexOf(e.target);
 (e.key==='ArrowUp'?(i<0?buttons.at(-1):buttons[i-1]):buttons[i+1])?.focus();
 if(i===0&&e.key==='ArrowUp')search.focus();
});
$('start-add-site').addEventListener('click',()=>{if(!os.g)return;const r=addWebsiteShortcut(g,$('start-site-title').value,$('start-site-url').value);$('start-error').textContent=r.err||'Website shortcut added.';if(r.ok){$('start-site-title').value='';$('start-site-url').value='';saveCurrent();renderStartApplications();}});
let presentationStorage=null;try{presentationStorage=window.localStorage;}catch{}
let presentation=applyUI(document.documentElement,readUI(presentationStorage));
function syncPresentation(value,persist=false){
 presentation=applyUI(document.documentElement,value);
 $('bar').hidden=presentation.hud!=='on';
 $('heat').hidden=presentation.heat!=='on';
 if(g)g.showExactHeat=presentation.heat==='on';
 for(const key of ['text','motion','contrast','wallpaper','hud','heat'])$('ui-'+key).value=presentation[key];
 if(persist)$('ui-feedback').textContent=writeUI(presentationStorage,presentation)?'Display settings saved on this device.':'Applied for this session; local storage unavailable.';
}
syncPresentation(presentation);
for(const key of ['text','motion','contrast','wallpaper','hud','heat'])$('ui-'+key).addEventListener('change',()=>syncPresentation({...presentation,[key]:$('ui-'+key).value},true));
$('ui-reset').addEventListener('click',()=>syncPresentation(DEFAULT_UI,true));
$('touch-preference').value=touchMode;
$('touch-preference').addEventListener('change',()=>{const v=$('touch-preference').value;if(!TOUCH_MODES.includes(v))return;touchMode=v;try{localStorage.setItem(TOUCH_KEY,v);}catch{}refreshTouch();});
$('start-desktop').addEventListener('click', () => { setStart(false); wm.showDesktop(); });
$('save-retry').addEventListener('click',()=>saveCurrent());
$('start-save').addEventListener('click', async () => {
  $('start-error').textContent = await saveCurrent() ? 'Saved.' : 'Save failed. Local storage may be full.';
});
$('start-logout').addEventListener('click', async () => {
  if(mode!=='play')return;
  if (g.programs.active) { $('start-error').textContent = 'Stop active programs in Program Manager or MAD Studio before logging out.'; return; }
  if (terminals.some(t=>t.terminalPanel)) { $('start-error').textContent='Exit the full-screen Terminal view before logging out.';return; }
  if (terminals.some(t => t.term.busy)) { $('start-error').textContent = 'Wait for running commands or cancel them before logging out.'; return; }
  mode='logging-out'; // stop ticks before the final durable snapshot
  if (!await g.save()) { mode='play'; $('save-warning').hidden=false; $('start-saved').textContent='Unsaved progress'; $('start-error').textContent = 'Save failed. Log out cancelled to protect your session.'; return; }
  mode = 'login';
  location.reload(); // discard all windows, sessions and pending UI state
});
$('os').addEventListener('contextmenu',e=>e.preventDefault());
$('login').addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerdown', e => {
  if(!$('sound-panel').hidden&&!$('sound-panel').contains(e.target)&&!$('sound-tray').contains(e.target))setSoundPanel(false);
  if(!$('calendar-panel').hidden&&!$('calendar-panel').contains(e.target)&&!$('clock').contains(e.target))setCalendar(false);
  if(!$('notice-panel').hidden&&!$('notice-panel').contains(e.target)&&!$('notice-button').contains(e.target))setNoticePanel(false);
  if(!$('network-flyout').hidden&&!$('network-flyout').contains(e.target)&&!$('network-tray').contains(e.target))showNetwork(false);
  if (!$('start-menu').hidden && !$('start-menu').contains(e.target) && !$('start-button').contains(e.target)) setStart(false);
});
// ---- Window switcher and keyboard window management ----
// Reachable by mouse/touch (the taskbar switcher button), by a browser-capturable
// shortcut (Alt+`), and by Ctrl+Tab / Alt+Tab in standalone or packaged shells
// (a regular browser tab may reserve Ctrl+Tab, and the OS reserves Alt+Tab).
const ws = new WindowSwitcher(wm);
const switcher = document.createElement('section');
switcher.id = 'window-switcher';
switcher.hidden = true;
switcher.setAttribute('role', 'dialog');
switcher.setAttribute('aria-label', 'Window switcher');
const wsList = document.createElement('div');
wsList.className = 'ws-list';
wsList.setAttribute('role', 'listbox');
const wsFoot = document.createElement('div');
wsFoot.className = 'ws-foot dim';
wsFoot.textContent = 'Alt+` or Ctrl+Tab to switch · Enter to open · Esc to cancel';
switcher.append(wsList, wsFoot);
$('os').appendChild(switcher);
function wsRender() {
  const wins = ws.windows();
  if (!wins.length || !ws.isOpen) { switcher.hidden = true; return; }
  switcher.hidden = false;
  wsList.textContent = '';
  wins.forEach((win, i) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'ws-item' + (i === ws.index ? ' sel' : '') + (win.min ? ' min' : '');
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(i === ws.index));
    item.dataset.app = win.app.id;
    const glyph = document.createElement('span');
    glyph.className = 'ws-glyph';
    glyph.innerHTML = win.app.glyph || '';
    const title = document.createElement('span');
    title.className = 'ws-title';
    title.textContent = win.title.textContent;
    item.append(glyph, title);
    if (win.min) { const state = document.createElement('span'); state.className = 'ws-state dim'; state.textContent = 'Minimized'; item.append(state); }
    item.addEventListener('click', () => { ws.select(i); ws.commit(); wsRender(); });
    item.addEventListener('mouseenter', () => {
      if (ws.index === i) return;
      ws.select(i);
      for (const b of wsList.children) { b.classList.toggle('sel', b === item); b.setAttribute('aria-selected', String(b === item)); }
    });
    wsList.appendChild(item);
  });
  const sel = wsList.querySelector('.sel');
  if (sel) { sel.scrollIntoView({ block: 'nearest' }); if (!wsList.contains(document.activeElement)) sel.focus({ preventScroll: true }); }
}
let wsReturnFocus = null;
function wsOpen(dir) {
  if (ws.isOpen) return false;
  wsReturnFocus = document.activeElement;
  if (!ws.open(dir)) { wsReturnFocus = null; return false; }
  wsRender();
  return true;
}
function wsCycle(dir) {
  if (ws.isOpen) { ws.advance(dir); wsRender(); }
  else wsOpen(dir);
}
function wsCommit() { ws.commit(); wsReturnFocus = null; wsRender(); }
function wsCancel() {
  const focusInside = !switcher.hidden && switcher.contains(document.activeElement);
  const returnFocus = wsReturnFocus;
  ws.cancel(); wsReturnFocus = null; wsRender();
  if (focusInside) {
    if (returnFocus && returnFocus.isConnected && typeof returnFocus.focus === 'function') returnFocus.focus({ preventScroll: true });
    else if (wm.active) wm.focus(wm.active, false);
  }
}
function wsReset() { ws.cancel(); ws.index = 0; wsReturnFocus = null; if (!switcher.hidden) switcher.hidden = true; }
switcher.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); wsCancel(); }
  else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); wsCommit(); }
  else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); wsCycle(e.shiftKey ? -1 : 1); }
  else if (['ArrowDown', 'ArrowRight'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); wsCycle(1); }
  else if (['ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); wsCycle(-1); }
});
const wsButton = $('switchwindows');
if (wsButton) wsButton.addEventListener('click', () => {
  if (mode !== 'play' || !g) return;
  if (ws.isOpen) wsCancel(); else wsOpen(1);
});
const isTypingTarget = el => !!el && typeof el.matches === 'function' && el.matches('input, textarea, select, [contenteditable="true"]');
function wsShortcut(e) {
  if (e.key === 'Tab' && (e.ctrlKey || e.altKey) && !e.metaKey) return e.shiftKey ? -1 : 1;
  if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'Backquote' || e.key === '`')) return e.shiftKey ? -1 : 1;
  return 0;
}
document.addEventListener('keydown', e => {
  if (mode !== 'play' || !g) return;
  if (e.key === 'Escape' && !switcher.hidden) { e.preventDefault(); wsCancel(); return; }
  const dir = wsShortcut(e);
  if (dir) { e.preventDefault(); wsCycle(dir); return; }
  if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && !isTypingTarget(e.target)) {
    const win = wm.wins[wm.active];
    if (win && win.open && !win.min && !wm.mobile.matches) {
      e.preventDefault();
      wm.arrange(win, { ArrowUp: 'max', ArrowDown: 'restore', ArrowLeft: 'left', ArrowRight: 'right' }[e.key]);
    }
  }
});


document.addEventListener('keydown', e => {
  if(e.key==='Escape'&&!$('sound-panel').hidden){setSoundPanel(false);$('sound-tray').focus();return;}
  if(e.key==='Escape'&&!$('calendar-panel').hidden){setCalendar(false);$('clock').focus();return;}
  if(e.key==='Escape'&&!$('notice-panel').hidden){setNoticePanel(false);$('notice-button').focus();return;}
  if(e.key==='Escape'&&!$('network-flyout').hidden){showNetwork(false);$('network-tray').focus();return;}
  if (e.key === 'Escape' && !$('start-menu').hidden) {
    setStart(false); $('start-button').focus();
  }
});
window.addEventListener('pagehide', () => { if (mode === 'play' && g && !g.saveDisabled) g.save(); });

document.addEventListener('visibilitychange', () => {
  // Reset the wall-time baseline on both transitions; background time is never simulated.
  last = performance.now();
  if (document.hidden && mode === 'play' && g && !g.saveDisabled) saveCurrent();
});
window.addEventListener('pageshow', () => { last = performance.now(); });

const phoneRender=mobileWritingDevice(navigator);
let last = performance.now(),lastStatus=0;
setInterval(() => {
  const now = performance.now();
  const dt = foregroundDelta((now - last) / 1000, document.visibilityState === 'visible');
  last = now;
  if (g && mode === 'play' && dt > 0) {
    g.tick(dt); // No hidden catch-up; foreground callback gaps capped to one second.
    if(document.visibilityState==='visible'&&(!phoneRender||now-lastStatus>=500)){lastStatus=now;status();$('clock').textContent=g.timeText().time;}
  }else if(document.visibilityState==='visible')$('clock').textContent = new Date().toTimeString().slice(0, 5);
}, 250);
setInterval(() => { if (mode === 'play' && g && !g.saveDisabled) saveCurrent(); }, 10000);

installLiveWriting({getGame:()=>mode==='play'?g:null,fs:writingFS,sources:{packages:writingPackages,parts:writingParts,hostingStatus:writingHosting,publishResidentWriting},save:()=>saveCurrent()});
document.getElementById('new-profile').dataset.ready='true';
document.getElementById('new-profile').querySelector('button[type=submit]').disabled=false;
renderLogin();
