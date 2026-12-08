// Desktop apps. Each app: { id, title, glyph, size:[w,h], mount(body, win, wm), refresh?(win), onOpen?(win) }
// `os` (from main.js) gives: g (current Game), term, wm, quiet(cmd, args) -> lines, refresh()

import { el } from './wm.js';
import { focusForTyping,explicitInputMode,dismissTouchInput } from './input-focus.js';
import { makeSoftwareApp } from './software-app.js';
import {makeNotebook} from './notebook-app.js';
import {isWorldReview,worldReviewChoices} from './investigations.js';
import {sendPlayerMail,saveMailAttachment,mailReviewStatus} from './structured-mail.js';
import {composeMarkup,syncCompose,composeChange,composeValues} from './mail-composer.js';
import { makeDeveloperStudio } from './developer-studio.js';
import { makeProgramManager } from './program-manager.js';
import { getNode, canRead, canWrite, parentOf, normalize } from './fs.js';
import { localFileSession, explorerError, readSessionNode, writeSessionFile, canEditSessionFile, canModifyNode, deleteSessionNode, createSessionNode, copySessionNode, sessionMetadata, explorerCopySource, explorerCopyTo } from './file-access.js';
import * as D from './data.js';
import { fmt } from './clock.js';
import { DiscoveredMapView } from './map.js';
import { buildDiscoveredGraph,discoveryRevision,saveLogin,forgetLogin } from './network-discovery.js';
import * as web from './web.js';
import { CRYPTO } from './crypto.js';
import { DEFENSE } from './defense.js';
import { COMPUTE } from './compute.js';
import { DISTRICTS, LOCATIONS, HOUSING, INTERNET, dailyRent, dailyInternet } from './living.js';
import { PARTS, SLOTS } from './rig.js';

const svg = (inner, color) => `<svg class="glyph" style="--gc:${color}" viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
export const GLYPHS = {
  developer: svg('<rect x="3" y="5" width="26" height="22" rx="2"/><path d="M12 11l-5 5 5 5M20 11l5 5-5 5M18 9l-4 14"/>','#d2a8ff'),
  netscope: svg('<rect x="3" y="5" width="26" height="22" rx="2"/><path d="M5 21l6-7 4 4 7-9 5 4"/>', '#60b68b'),
  resources: svg('<rect x="3" y="5" width="26" height="22" rx="2"/><path d="M6 18h5l3-8 4 13 3-7h5"/>', '#79c0ff'),
  terminal: svg('<rect x="3" y="6" width="26" height="20" rx="3"/><path d="M8 13l4 3-4 3M14 20h8"/>', '#7ee787'),
  files: svg('<path d="M3 9a2 2 0 0 1 2-2h7l3 3h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', '#e3b341'),
  notepad: svg('<path d="M8 4h12l6 6v18H8z"/><path d="M20 4v6h6M12 16h10M12 20h10M12 24h6"/>', '#c9d1d9'),
  mail: svg('<rect x="3" y="7" width="26" height="18" rx="2"/><path d="M3 9l13 9 13-9"/>', '#79c0ff'),
  jobs: svg('<rect x="3" y="10" width="26" height="16" rx="2"/><path d="M11 10V7h10v3M3 16h26"/>', '#d2a8ff'),
  shop: svg('<path d="M6 10h20l-2 16H8z"/><path d="M11 13V8a5 5 0 0 1 10 0v5"/>', '#ffa657'),
  exploits: svg('<ellipse cx="16" cy="18" rx="6" ry="8"/><path d="M16 10v16M10 14l-5-3M22 14l5-3M10 20H4M22 20h6M11 25l-4 3M21 25l4 3M13 9l-2-4M19 9l2-4"/>', '#ff7b72'),
  map: svg('<circle cx="8" cy="9" r="3"/><circle cx="24" cy="12" r="3"/><circle cx="14" cy="23" r="3"/><path d="M10.5 10.5l11 1M10 11l3.2 9M22 14l-6.5 7"/>', '#7ee787'),
  hardware: svg('<rect x="9" y="9" width="14" height="14" rx="1"/><path d="M13 3v4M19 3v4M13 25v4M19 25v4M3 13h4M3 19h4M25 13h4M25 19h4"/>', '#ffa657'),
  news: svg('<rect x="4" y="6" width="24" height="20" rx="2"/><path d="M9 11h9M9 15h9M9 19h6M22 11v8"/>', '#c9d1d9'),
  browser: svg('<circle cx="16" cy="16" r="12"/><path d="M4 16h24M16 4c4 4 4 20 0 24M16 4c-4 4-4 20 0 24M7 9c5 3 13 3 18 0M7 23c5-3 13-3 18 0"/>', '#79c0ff'),
  compute: svg('<rect x="4" y="5" width="24" height="9" rx="2"/><rect x="4" y="18" width="24" height="9" rx="2"/><path d="M9 9h2m4 0h8M9 22h2m4 0h8"/>', '#79c0ff'),
  justice: svg('<path d="M16 4v23M8 27h16M4 9h24M8 9l-5 10h10L8 9zM24 9l-5 10h10L24 9z"/>', '#e3b341'),
  living: svg('<path d="M3 15l13-11 13 11M6 13v15h20V13M12 28V18h8v10"/>', '#79c0ff'),
  defense: svg('<path d="M16 3l11 5v8c0 6-5 10-11 13-6-3-11-7-11-13V8z"/><path d="M10 16l4 4 8-9"/>', '#7ee787'),
  wallet: svg('<rect x="4" y="8" width="24" height="17" rx="3"/><path d="M4 13h24M22 18h3"/><circle cx="22" cy="18.5" r="1.2"/>', '#f2cc60'),
};

function row(cls, ...kids) { const r = el('div', cls); r.append(...kids); return r; }
function btn(text, fn, cls = 'btn') { const b = el('button', cls, text); b.addEventListener('click', fn); return b; }

// Each explorer holds one session identity. Local Files is always available
// without an open terminal; remote windows never silently follow another shell.
const explorerTransfers=new WeakMap();
function transferState(os){if(!explorerTransfers.has(os))explorerTransfers.set(os,{drag:null,clipboard:null});return explorerTransfers.get(os);}
export function makeExplorer(os,id='files',session=null){
  return {
    id,title:'Files',glyph:GLYPHS.files,size:[560,430],transient:id!=='files',resourceKind:'files',
    mount(body){
      body.classList.add('app','file-explorer');this.body=body;
      this.bar=el('div','toolbar');this.list=el('div','list files-list');this.foot=el('div','foot dim');
      this.details=el('div','foot dim file-properties');
      body.append(this.bar,this.list,this.details,this.foot);
      this.bindDrop(this.list,()=>this.path);
      this.list.addEventListener('contextmenu',e=>{
        if(e.target.closest('.card-head'))return;
        e.preventDefault();this.openContext(e,this.folderActions());
      });
      body.addEventListener('keydown',e=>{
        if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest('input,textarea,select,[contenteditable]'))return;
        if(e.key.toLowerCase()==='v'){e.preventDefault();this.paste();}
      });
    },
    onOpen(){
      if(!this.session){
        const g=os.g;
        if(!g)return;
        this.session=session||{net:g.homeNet,m:g.homeNet.machines[1],user:g.p.user,kind:'shell',cwd:'/home/'+g.p.user,local:true};
        this.path=this.session.cwd;this.history=[this.path];this.historyIndex=0;
      }
      this.refresh();
    },
    onClosed(){this.closeContext();},
    closeContext(restore=false){
      this.menuEvents?.abort();this.menuEvents=null;
      this.contextMenu?.remove();this.contextMenu=null;
      const anchor=this.menuAnchor;this.menuAnchor=null;
      if(restore&&anchor?.isConnected)anchor.focus({preventScroll:true});
    },
    folderActions(folder=this.path){
      const g=os.g,s=this.session,state=transferState(os);
      const available=!explorerError(g,s)&&readSessionNode(g,s,folder)?.t==='d';
      return [
        {label:'Paste',disabled:!available||!canModifyNode(g,s,folder)||!state.clipboard||state.clipboard.game!==g,run:()=>this.paste(state.clipboard,folder)},
        {label:'Refresh',disabled:!available,run:()=>this.refresh()}
      ];
    },
    openContext(event,actions,anchor=null){
      this.closeContext();
      if(!actions.length)return;
      const menu=el('div','file-context-menu');menu.setAttribute('role','menu');menu.setAttribute('aria-label','File actions');
      this.contextMenu=menu;this.menuAnchor=anchor;
      for(const action of actions){
        const b=btn(action.label,()=>{this.closeContext();action.run();},'file-context-action');
        b.setAttribute('role','menuitem');b.disabled=!!action.disabled;menu.append(b);
      }
      this.body.append(menu);
      const bounds=this.body.getBoundingClientRect(),anchorRect=anchor?.getBoundingClientRect();
      const x=event.type==='keydown'?(anchorRect?.left??bounds.left):event.clientX;
      const y=event.type==='keydown'?(anchorRect?.bottom??bounds.top):event.clientY;
      menu.style.left=Math.max(0,Math.min(x-bounds.left,bounds.width-menu.offsetWidth))+'px';
      menu.style.top=Math.max(0,Math.min(y-bounds.top,bounds.height-menu.offsetHeight))+'px';
      const controller=new AbortController();this.menuEvents=controller;const options={signal:controller.signal};
      document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))this.closeContext();},{...options,capture:true});
      window.addEventListener('resize',()=>this.closeContext(),options);
      menu.addEventListener('contextmenu',e=>e.preventDefault(),options);
      menu.addEventListener('focusout',e=>{if(e.relatedTarget&&!menu.contains(e.relatedTarget))this.closeContext();},options);
      menu.addEventListener('keydown',e=>{
        const items=[...menu.querySelectorAll('button:not(:disabled)')],i=items.indexOf(document.activeElement);
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();this.closeContext(true);}
        else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
          e.preventDefault();if(items.length)items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
        }
        else if(e.key==='Tab'){this.closeContext(true);}
      },options);
      menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    },
    async paste(source=transferState(os).clipboard,folder=this.path){
      if(this.transferring)return;
      this.transferring=true;this.foot.textContent='Copying virtual item…';
      try{
        const result=await explorerCopyTo(os.g,source,this.session,folder,{download:os.downloadFile,upload:os.uploadFile});
        if(result.ok){os.g.checkJobs();os.g.save();os.refresh();}
        this.refresh();this.foot.textContent=result.err||result.message;
      }catch(e){this.foot.textContent='Copy failed: '+String(e?.message||e);}
      finally{this.transferring=false;}
    },
    bindDrop(element,folder){
      const state=transferState(os);
      const valid=e=>state.drag?.game===os.g&&!!state.drag&&Array.from(e.dataTransfer?.types||[]).includes('application/x-greyline-file')&&canModifyNode(os.g,this.session,folder());
      element.addEventListener('dragover',e=>{if(!valid(e))return;e.preventDefault();e.stopPropagation();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';element.classList.add('file-drop-target');});
      element.addEventListener('dragleave',e=>{if(!element.contains(e.relatedTarget))element.classList.remove('file-drop-target');});
      element.addEventListener('drop',e=>{element.classList.remove('file-drop-target');if(!valid(e))return;e.preventDefault();e.stopPropagation();const source=state.drag;state.drag=null;this.paste(source,folder());});
    },
    navigate(path,record=true){
      const n=readSessionNode(os.g,this.session,path);
      if(!n||n.t!=='d'){this.foot.textContent='Folder unavailable or permission denied.';return false;}
      if(path!==this.path){this.path=path;this.filter='';this.propertyPath=null;
        if(record){this.history=this.history.slice(0,this.historyIndex+1);this.history.push(path);this.historyIndex=this.history.length-1;}}
      this.refresh();return true;
    },
    historyMove(delta){
      const i=this.historyIndex+delta;if(i<0||i>=this.history.length)return;
      if(this.navigate(this.history[i],false)){this.historyIndex=i;this.refresh();}
    },
    refresh(){
      this.closeContext();
      const g=os.g,s=this.session;
      const error=explorerError(g,s);
      if(error){
        this.bar.textContent='';this.list.textContent='';this.details.textContent='';
        this.foot.textContent=error;
        os.wm.setTitle(id,'Files - disconnected');return;
      }
      let node=readSessionNode(g,s,this.path);
      if(!node||node.t!=='d'){this.path='/';node=readSessionNode(g,s,'/');this.history=['/'];this.historyIndex=0;this.propertyPath=null;}
      if(!node){this.list.textContent='';this.foot.textContent='Folder access denied.';return;}
      const active=document.activeElement;
      const editing=this.toolbarPath===this.path&&this.bar.contains(active)&&active.matches('input,select');
      this.details.textContent='';
      const home=s.user==='root'?'/root':'/home/'+s.user;
      if(!editing){
      this.toolbarPath=this.path;
      this.bar.textContent='';
      const back=btn('Back',()=>this.historyMove(-1)),forward=btn('Forward',()=>this.historyMove(1));
      back.disabled=this.historyIndex<=0;forward.disabled=this.historyIndex>=this.history.length-1;
      const address=el('input','field');address.value=this.path;address.setAttribute('aria-label','Virtual folder path');
      const go=()=>{const target=normalize(address.value,this.path,home);address.blur();this.navigate(target);};
      address.addEventListener('keydown',e=>{if(e.key==='Enter')go();});
      this.bar.append(back,forward,btn('Up',()=>this.navigate(parentOf(this.path)[0])),btn('Home',()=>this.navigate(home)),address,btn('Go',go));
      if(s.local&&os.shell()?.remote&&!explorerError(g,os.shell().sess))this.bar.append(btn('Open remote',()=>os.openExplorer(os.shell().sess)));
      if(canModifyNode(g,s,this.path))this.bar.append(btn('New folder',()=>{
        const name=window.prompt('Folder name');if(!name)return;
        if(name.includes('/')){this.foot.textContent='Enter one folder name.';return;}
        const r=createSessionNode(g,s,(this.path==='/'?'':this.path)+'/'+name,'d');
        if(r.ok){g.checkJobs();g.save();os.refresh();}else this.foot.textContent=r.err;
      }));
      const sort=el('select','field');sort.setAttribute('aria-label','Sort files');
      for(const [key,label] of [['name','Name'],['modified','Newest modified'],['created','Newest created'],['size','Largest file']]){const opt=el('option','',label);opt.value=key;sort.append(opt);}
      sort.value=this.sort||'name';sort.addEventListener('change',()=>{this.sort=sort.value;this.refresh();});this.bar.append(sort);
      if(canModifyNode(g,s,this.path))this.bar.append(btn('New file',()=>{
        const name=window.prompt('New text file name');if(!name)return;
        if(name.includes('/')){this.foot.textContent='Enter one file name.';return;}
        const path=(this.path==='/'?'':this.path)+'/'+name,r=createSessionNode(g,s,path,'f');
        if(r.ok){g.checkJobs();g.save();os.refresh();os.openFile(path,s);}else this.foot.textContent=r.err;
      }));
      const filter=el('input','field');filter.placeholder='Filter names';filter.value=this.filter||'';filter.setAttribute('aria-label','Filter current folder');
      const applyFilter=()=>{this.filter=filter.value;filter.blur();this.refresh();};filter.onchange=applyFilter;filter.addEventListener('keydown',e=>{if(e.key==='Enter')applyFilter();});
      this.bar.append(filter,btn('Refresh',()=>this.refresh()));
      const paste=btn('Paste',()=>this.paste());paste.title='Paste a copied virtual item into this folder';paste.disabled=!canModifyNode(g,s,this.path);this.bar.append(paste);
      if(!s.local&&canModifyNode(g,s,this.path))this.bar.append(btn('Upload',async()=>{
        const folder=this.path,source=window.prompt('Existing file on your computer','~/Downloads/');if(!source)return;
        const local=localFileSession(g),r=await os.uploadFile(s,normalize(source,local.cwd,local.cwd),folder);this.refresh();this.foot.textContent=r.err||r.message;
      }));
      }
      const scroll=this.list.scrollTop;
      this.list.textContent='';
      const info=k=>sessionMetadata(g,s,(this.path==='/'?'':this.path)+'/'+k);
      const names=Object.keys(node.c).filter(k=>!this.filter||k.toLowerCase().includes(this.filter.toLowerCase())).sort((a,b)=>{const folder=(node.c[b].t==='d')-(node.c[a].t==='d');if(folder)return folder;
        if(this.sort&&this.sort!=='name'){const av=info(a)?.[this.sort]??-Infinity,bv=info(b)?.[this.sort]??-Infinity;if(av!==bv)return bv>av?1:-1;}
        return a.localeCompare(b);});
      if(!names.length)this.list.append(el('div','empty',this.filter?'No matching files':'Empty folder'));
      for(const name of names){
        const c=node.c[name],p=(this.path==='/'?'':this.path)+'/'+name,ok=!!readSessionNode(g,s,p);
        const it=el('button','item'+(ok?'':' locked'));
        it.innerHTML=c.t==='d'?GLYPHS.files:GLYPHS.notepad;
        const meta=ok?sessionMetadata(g,s,p):null;
        it.append(el('span','name',name),el('span','meta',meta?meta.owner+(meta.size==null?'':' · '+meta.size+' B'):'locked'));
        it.addEventListener('click',()=>{
          const current=readSessionNode(os.g,s,p);
          if(!current||current!==c){this.foot.textContent='File unavailable or permission denied.';return;}
          if(current.t==='d')this.navigate(p);else if(s.local&&current.x&&p.endsWith('.pex'))os.openExecutable(p,s);else os.openFile(p,s);
        });
        const line=row('card-head',it);
        const state=transferState(os);
        const copy=()=>{const source=explorerCopySource(os.g,s,p);if(!source||source.node!==c){this.foot.textContent='Item unavailable.';return;}state.clipboard=source;this.foot.textContent='Copied '+name+' — use Paste in a destination folder.';};
        if(ok){
          it.draggable=!explicitInputMode();
          it.addEventListener('dragstart',e=>{const source=explorerCopySource(os.g,s,p);if(!source||source.node!==c){e.preventDefault();return;}state.drag=source;if(e.dataTransfer){e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-greyline-file','virtual-item');}it.classList.add('file-dragging');});
          it.addEventListener('dragend',()=>{state.drag=null;it.classList.remove('file-dragging');document.querySelectorAll('.file-drop-target').forEach(x=>x.classList.remove('file-drop-target'));});
          it.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'){e.preventDefault();copy();}});
          if(c.t==='d')this.bindDrop(it,()=>p);
          line.append(btn('Copy item',copy));
        }
        const showProperties=()=>{
          const m=sessionMetadata(os.g,s,p);if(!m){this.details.textContent=name+' · Read denied · Write denied · Current account: '+s.user;return;}
          const date=v=>v==null?'Unknown (legacy)':fmt(v).long+' '+fmt(v).time;
          this.details.textContent=name+' · '+m.type+' · Owner: '+m.owner+' · Account: '+s.user+' · Read allowed · '+(canModifyNode(g,s,p)?'Write allowed':'Write denied')+' · '+(m.public?'Public read':'Private')+(m.size==null?'':' · '+m.size+' B')+' | Created: '+date(m.created)+' | Modified: '+date(m.modified);
        };
        if(this.propertyPath===p)showProperties();
        line.append(btn('Properties',()=>{this.propertyPath=p;showProperties();}));
        if(meta&&s.kind==='shell')line.append(btn('Copy',()=>{
          const target=window.prompt('Copy to folder or new path',p+'.copy');if(!target)return;
          const r=copySessionNode(g,s,p,normalize(target,this.path,s.user==='root'?'/root':'/home/'+s.user),false,c,false);
          if(r.ok){g.checkJobs();g.save();os.refresh();}else this.foot.textContent=r.err;
        }));
        if(canModifyNode(g,s,p))line.append(btn('Rename',()=>{
          const name2=window.prompt('New name',name);if(!name2||name2===name)return;
          if(name2.includes('/')||name2==='.'||name2==='..'){this.foot.textContent='Enter one new name.';return;}
          const dest=(this.path==='/'?'':this.path)+'/'+name2;
          if(Object.hasOwn(node.c,name2)){this.foot.textContent='Destination already exists.';return;}
          const r=copySessionNode(g,s,p,dest,true,c,false);
          if(r.ok){g.checkJobs();g.save();os.refresh();}else this.foot.textContent=r.err;
        }));
        if(canModifyNode(g,s,p))line.append(btn('Move',()=>{
          const target=window.prompt('Move to folder or new path',this.path);if(!target)return;
          const r=copySessionNode(g,s,p,normalize(target,this.path,home),true,c,false);
          if(r.ok){g.checkJobs();g.save();os.refresh();}else this.foot.textContent=r.err;
        }));
        if(ok&&c.t==='f'&&!s.local){
          const download=btn('Download',async()=>{
            download.disabled=true;
            const r=await os.downloadFile(s,p,null,c);
            this.refresh();this.foot.textContent=r.err||r.message;
            download.disabled=false;
          });
          line.append(download);
        }
        if(canModifyNode(g,s,p))line.append(btn('Delete',()=>{
          if(!window.confirm('Delete '+name+(c.t==='d'?' and its contents?':'?')))return;
          const r=deleteSessionNode(g,s,p,c.t==='d',c);
          if(r.ok){g.checkJobs();g.save();os.refresh();}else this.foot.textContent=r.err;
        }));
        const actions=()=>{
          const current=readSessionNode(os.g,s,p);
          if(current&&current!==c)return [];
          const options=[{label:'Open',disabled:!current,run:()=>it.click()}];
          for(const control of [...line.querySelectorAll('button.file-inline-action')]){
            const label=control.textContent;
            options.push({label:label==='Copy item'?'Copy':label==='Copy'?'Copy to…':label,disabled:control.disabled,run:()=>control.click()});
          }
          if(current?.t==='d')options.push(this.folderActions(p)[0]);
          return options;
        };
        for(const control of [...line.querySelectorAll('button')].slice(1))control.classList.add('file-inline-action');
        const more=btn('More',()=>this.openContext({type:'keydown'},actions(),it),'btn file-more');more.setAttribute('aria-label','Actions for '+name);line.append(more);
        line.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();this.openContext(e,actions(),it);});
        it.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();this.openContext(e,actions(),it);}});
        this.list.append(line);
      }
      this.list.scrollTop=scroll;
      const env=s.m.environment;
      const detail=env&&s.kind==='shell'?' · '+env.hardware.cores+' cores · '+env.hardware.ram+' GB RAM':'';
      this.foot.textContent=s.m.host+' · '+(s.local?'local':s.m.lan)+' · '+s.user+' · '+(s.kind==='file'?'File access (read-only)':'Shell access')+detail;
      os.wm.setTitle(id,'Files - '+s.m.host);
    },
  };
}

// Every editor owns its document and its exact virtual filesystem session.
export function makeNotepad(os,id='notepad'){
  return {
    id,title:'Notepad',glyph:GLYPHS.notepad,size:[560,430],transient:id!=='notepad',resourceKind:'notepad',
    mount(body){
      body.classList.add('app');
      this.bar=el('div','toolbar');this.text=el('textarea','note');this.text.spellcheck=false;
      this.foot=el('div','foot dim');this.pathEl=el('span','path','Untitled');
      this.save=btn('Save',()=>this.write());this.saveAs=btn('Save As',()=>this.chooseSave());
      this.bar.append(btn('New',()=>os.openNote?.()),this.save,this.saveAs,this.pathEl);
      this.location=el('div','toolbar');this.location.hidden=true;
      this.target=el('select','field');this.target.setAttribute('aria-label','Save computer');
      this.address=el('input','field');this.address.setAttribute('aria-label','Save file path');
      this.location.append(this.target,this.address,btn('Save file',()=>this.writeAs(this.address.value,this.target.value==='document'?this.doc?.s:localFileSession(os.g))),btn('Cancel',()=>{this.location.hidden=true;}));
      this.target.onchange=()=>this.defaultPath();
      this.address.addEventListener('keydown',e=>{if(e.key==='Enter')this.writeAs(this.address.value,this.target.value==='document'?this.doc?.s:localFileSession(os.g));});
      body.append(this.bar,this.location,this.text,this.foot);
      this.text.addEventListener('input',()=>{this.dirty=true;this.foot.textContent='Unsaved changes';});
      this.reset();
    },
    reset(message='New text document',keep=false){
      this.doc=null;this.pathEl.textContent='Untitled';this.location.hidden=true;
      if(!keep){this.text.value='';this.dirty=false;}
      this.text.readOnly=false;this.save.disabled=false;this.saveAs.disabled=false;
      this.foot.textContent=message;os.wm.setTitle(id,'Notepad - Untitled');
    },
    canClose(){return !this.dirty||window.confirm('Discard unsaved Notepad changes?');},
    onClosed(){this.reset();},
    load(path,s){
      if(explorerError(os.g,s))return false;
      const n=readSessionNode(os.g,s,path);
      if(!n||n.t!=='f')return false;
      if(this.dirty&&!window.confirm('Discard unsaved changes?'))return false;
      this.doc={s,path,node:n,original:n.c};this.location.hidden=true;
      this.pathEl.textContent=s.m.host+':'+path;
      this.text.value=n.x?'(binary file)':n.c;
      const editable=canEditSessionFile(os.g,s,path);
      this.text.readOnly=!editable;this.save.disabled=!editable;this.saveAs.disabled=!!n.x;
      this.dirty=false;this.foot.textContent=editable?'Editable':'Read-only';
      os.wm.setTitle(id,'Notepad - '+parentOf(path)[1]);return true;
    },
    refresh(){
      const d=this.doc;if(!d)return;
      const n=readSessionNode(os.g,d.s,d.path);
      if(n!==d.node){
        const keep=!!this.dirty&&!this.text.readOnly;
        this.reset(keep?'Connection closed or file unavailable. Unsaved text retained; Save As to recover.':'Connection closed or file unavailable.',keep);return;
      }
      const editable=canEditSessionFile(os.g,d.s,d.path);
      this.text.readOnly=!editable;this.save.disabled=!editable;this.saveAs.disabled=!!n.x;
      if(!this.dirty&&n.c!==d.original){d.original=n.c;this.text.value=n.x?'(binary file)':n.c;}
      else if(this.dirty&&n.c!==d.original)this.foot.textContent='File changed since opening. Save As or reopen before saving.';
    },
    defaultPath(){
      const s=this.target.value==='document'?this.doc?.s:localFileSession(os.g);
      if(s)this.address.value=(s.user==='root'?'/root':'/home/'+s.user)+'/'+(this.doc?parentOf(this.doc.path)[1]:'Untitled.txt');
    },
    chooseSave(){
      this.refresh();if(this.doc?.node.x)return;
      this.target.textContent='';
      this.target.append(new Option('My computer','local'));
      const s=this.doc?.s;
      if(s&&!s.local&&!explorerError(os.g,s)&&s.kind==='shell')this.target.append(new Option(s.m.host+' ('+s.user+')','document'));
      this.target.value=this.target.options.length>1?'document':'local';
      this.defaultPath();this.location.hidden=false;focusForTyping(this.address);
    },
    writeAs(raw,s){
      if(!raw?.trim()||explorerError(os.g,s)||this.doc?.node.x){this.foot.textContent='Choose a valid writable file location.';return false;}
      const path=normalize(raw.trim(),s.cwd,s.user==='root'?'/root':'/home/'+s.user);
      const old=readSessionNode(os.g,s,path);
      if(old){this.foot.textContent='Destination already exists. Choose a new name.';return false;}
      const result=createSessionNode(os.g,s,path,'f',this.text.value);
      if(!result.ok){this.foot.textContent=result.err;return false;}
      this.dirty=false;this.load(path,s);this.foot.textContent='Saved';
      os.g.checkJobs();os.g.save();os.refresh();return true;
    },
    write(){
      const d=this.doc;if(!d){this.chooseSave();return;}
      if(d.node.c!==d.original){this.foot.textContent='File changed since opening. Save As or reopen before saving.';return;}
      if(!writeSessionFile(os.g,d.s,d.path,d.node,this.text.value)){this.refresh();this.foot.textContent='Save denied: connection, file or permissions changed.';return;}
      d.original=d.node.c;this.dirty=false;this.foot.textContent='Saved';
      os.g.checkJobs();os.g.save();os.refresh();
    },
  };
}

// Developer-only display. No simulation decisions or persistent state.
export function makeWritingMonitor(os){
  return {
    id:'writing-monitor',title:'SLM Monitor',glyph:GLYPHS.resources,size:[680,510],
    mount(body){body.classList.add('app');this.bar=el('div','toolbar');this.head=el('div','section');this.list=el('div','list cards');body.append(this.bar,this.head,this.list);this.bar.append(btn('Normal speed (SLM)',()=>{os.devSpeed?.(1);this.refresh();}),btn('Accelerated (90×)',()=>{os.devSpeed?.(90);this.refresh();}));},
    liveUpdate(){this.refresh();},
    refresh(){
      const s=os.writingSnapshot?.();if(!s){this.head.textContent='Waiting for the local writing session.';return;}
      const status=(s.ready?'Model installed':'Model unavailable')+' · '+(s.enabled?'Enabled':'Disabled')+' · '+(s.active?'Generating':s.fault?'Paused: '+s.fault:'Idle')+' · '+(s.backend||'auto')+' · '+s.budget+'% budget · '+os.g.timeScale+'× game speed';
      this.head.textContent=status+(os.g.timeScale!==1?' · Generation requires normal speed.':'');
      if(this.lastEvent===s.revision)return;this.lastEvent=s.revision;
      const scroll=this.list.scrollTop,atEnd=this.list.scrollHeight-this.list.clientHeight-scroll<30;
      this.list.textContent='';
      for(const e of s.events){
        const line=el('div','card');
        line.append(el('div','card-title',fmt(e.minute).time+' · '+e.name+' · '+e.kind+' · '+e.phase),el('div','dim','Day '+(Math.floor(e.minute/1440)+1)+' · '+e.slot+(e.ms!=null?' · '+(e.ms/1000).toFixed(2)+'s':'')+(e.backend?' · '+e.backend:'')));
        if(e.flags?.length)line.append(el('div','warn',e.flags.join('; ')));
        if(e.text||e.context){const details=el('details');details.append(el('summary','','Inspect context / text'));if(e.context)details.append(el('pre','slm-detail',JSON.stringify(e.context,null,2)));if(e.text)details.append(el('div','msg',e.text));line.append(details);}
        this.list.append(line);
      }
      if(!s.events.length)this.list.append(el('div','dim','No writing activity recorded in this session.'));
      this.list.scrollTop=atEnd?this.list.scrollHeight:scroll;
    },
  };
}

export function makeApps(os) {
  const files=makeExplorer(os);

  const notepad=makeNotepad(os);notepad.onLaunch=()=>os.openNote?.();

  // Native Mail displays the operator notices separately from the actual
  // simulated player mailbox, using the same delivery function as webmail.
  const mail={
    id:'mail',title:'Mail',glyph:GLYPHS.mail,size:[620,480],
    mount(body){
      body.classList.add('app');
      this.bar=el('div','toolbar');this.pane=el('div','mail-pane split');
      this.list=el('div','list mail-list');this.view=el('div','reader');this.pane.append(this.list,this.view);
      this.foot=el('div','foot dim');body.append(this.bar,this.pane,this.foot);
      this.box='notices';this.sel=null;this.draft=null;this.detail=false;
    },
    boxes(){const g=os.g;return {notices:g.s.mail,inbox:g.p.mail||[],sent:g.p.sent||[]};},
    choose(box){if(this.draft&&!this.discard())return;this.box=box;this.sel=null;this.detail=false;this.list.scrollTop=0;this.view.scrollTop=0;this.foot.textContent='';this.refresh();},
    discard(){if(this.draft&&(this.draft.to||this.draft.subj||this.draft.body||this.draft.attachments||this.draft.intent!=='general')&&!window.confirm('Discard unsent message?'))return false;this.draft=null;return true;},
    canClose(){return this.discard();},
    refresh(){
      const g=os.g,boxes=this.boxes(),unread=b=>boxes[b].filter(m=>!m.read).length;
      const listScroll=this.list.scrollTop,readerScroll=this.view.scrollTop;
      this.pane.classList.toggle('mail-detail',this.detail||!!this.draft);
      this.bar.textContent='';
      for(const [box,label] of [['notices','Notices'],['inbox','Inbox'],['sent','Sent']]){
        const b=btn(label+(box!=='sent'&&unread(box)?' ('+unread(box)+')':''),()=>this.choose(box));b.disabled=!this.draft&&this.box===box;this.bar.append(b);
      }
      this.bar.append(btn('Compose',()=>{if(!this.draft||this.discard())this.compose();}));
      if(this.detail||this.draft)this.bar.append(btn('Messages',()=>{if(!this.discard())return;this.detail=false;this.refresh();},'btn mail-back'));
      this.list.textContent='';
      const rows=this.box==='notices'?boxes.notices:boxes[this.box].slice().reverse();
      if(!rows.length)this.list.append(el('div','empty','No messages'));
      for(const m of rows){
        const it=el('button','item mail-item'+(!m.read?' unread':'')+(m===this.sel?' sel':''));
        it.append(el('span','name',m.subj||m.subject||'(no subject)'),el('span','meta',this.box==='sent'?'To '+m.to:m.from));
        it.onclick=()=>{if(this.draft&&!this.discard())return;this.sel=m;this.detail=true;this.view.scrollTop=0;m.read=true;g.save();this.refresh();os.refresh();};
        this.list.append(it);
      }
      this.list.scrollTop=listScroll;
      if(this.draft)return; // do not destroy unsent form inputs on a world refresh
      this.view.textContent='';
      const m=this.sel;if(!rows.includes(m)){this.sel=null;this.view.append(el('div','empty','Select a message'));return;}
      const subject=m.subj||m.subject||'(no subject)',stamp=typeof m.t==='number'?fmt(m.t).long+' '+fmt(m.t).time:m.t;
      this.view.append(el('div','subj',subject),el('div','dim','From '+m.from+(m.to?' · To '+m.to:'')+' · '+stamp),el('div','msg',m.body));
      if(this.box!=='notices'){
        const reviewStatus=this.box==='sent'?mailReviewStatus(g,m):null;
        if(reviewStatus)this.view.append(el('p','dim',reviewStatus));
        for(const a of m.attachments||[]){
          const line=row('actions',el('span','dim',a.name+' · '+a.content.length+' characters'),btn('Save attachment',()=>{const r=saveMailAttachment(g,a);this.foot.textContent=r.err||r.message;}));
          this.view.append(line);
        }
        const prefix=(p,s)=>s.toLowerCase().startsWith(p.toLowerCase())?s:p+' '+s;
        const quoted='\n\n--- Original message ---\nFrom: '+m.from+'\nTo: '+m.to+'\nSubject: '+subject+'\n\n'+m.body;
        const actions=row('actions');
        if(this.box==='inbox'&&g.personByEmail(m.from))actions.append(btn('Reply',()=>this.compose(m.from,prefix('Re:',subject),quoted)));
        actions.append(btn('Forward',()=>this.compose('',prefix('Fwd:',subject),quoted)));this.view.append(actions);
      }
      this.view.scrollTop=readerScroll;
    },
    compose(to='',subj='',body='',prefill={}){
      this.draft={intent:'general',to,subj:subj.slice(0,80),body:body.slice(0,2000),...prefill};this.detail=true;this.view.textContent='';this.view.scrollTop=0;this.foot.textContent='';this.refresh();
      this.view.append(el('div','subj','New message'),el('div','dim','From '+os.g.p.email));
      const form=el('div','mail-compose');form.innerHTML=composeMarkup(os.g,this.draft);this.view.append(form);syncCompose(form);
      const update=()=>{Object.assign(this.draft,composeValues(form));};
      form.addEventListener('input',()=>{syncCompose(form);update();});
      form.addEventListener('change',e=>{composeChange(form,e.target);update();});
      this.composeForm=form;
      this.view.append(row('actions',btn('Send',()=>this.send()),btn('Cancel',()=>{if(this.discard())this.refresh();})));focusForTyping(form.querySelector('[name=to]'));
    },
    composeReport(report){
      if(this.draft&&!this.discard())return false;
      const refs=report.records.filter(x=>/^EV-[1-9][0-9]*$/.test(x)),files=report.records.filter(x=>!/^EV-[1-9][0-9]*$/.test(x));
      this.compose(report.recipient,'','',{intent:'investigation.submit',event:report.event,conclusion:report.conclusion,references:refs.join('\n'),attachments:files.join('\n')});return true;
    },
    send(){
      const g=os.g,d=this.draft;if(!d)return;
      const fields=this.composeForm?composeValues(this.composeForm):d;
      const result=sendPlayerMail(g,fields);
      if(!result?.ok){this.foot.textContent=result?.err||'Message not delivered.';return;}
      this.draft=null;this.composeForm=null;this.box='sent';this.sel=g.p.sent.at(-1);this.detail=true;this.view.scrollTop=0;this.foot.textContent=result.message;g.save();this.refresh();os.refresh();
    },
  };

  // ---------------- Jobs ----------------
  const jobs = {
    id: 'jobs', title: 'Contracts', glyph: GLYPHS.jobs, size: [630, 510],
    mount(body) {
      body.classList.add('app');
      this.list = el('div', 'list cards');
      this.foot = el('div', 'foot dim');
      body.append(this.list, this.foot);
    },
    say(lines) { const l = lines[0]; if (l) { this.foot.textContent = l.t; this.foot.className = 'foot ' + (l.c || 'dim'); } },
    card(j, active) {
      const g=os.g;
      const c = el('div', 'card' + (active ? ' active' : ''));
      c.append(row('card-head', el('span', 'card-title', j.title), el('span', 'reward', g.rewardText(j))));
      const srcLabel = { espionage: 'corporate espionage', debt: 'debt', personal: 'personal', investigation:'investigation', defensive:'authorized defense' }[j.source];
      c.append(el('div', 'dim', `${srcLabel ? srcLabel + ' · ' : ''}${j.where} · ${j.netType} · security ${j.sec}/5`));
      if(g.beginnerContract(j))c.append(el('div','ok','Beginner · direct route · starter tools'));
      if(j.sponsor)c.append(el('div','ok','Switchboard · private referral'));
      if(g.advancedJob(j)){
        const status=el('div','warn mono',g.operationTime(j));this.timers[j.id]=status;c.append(status);
        if(active){
          const count=j.type==='audit'?2:3,stages=el('div','operation-stages');
          for(let i=0;i<count;i++)stages.append(el('span',i<j.stage?'done':i===j.stage?'current':'',i<j.stage?'✓ '+(i+1):String(i+1)));
          c.append(stages);
        }else c.append(el('div','desc','Time after acceptance: '+Math.round(j.duration/60)+' game hours'+(j.type==='operation'&&!j.sponsor?' · rivals may claim aged offers':'')));
      }
      c.append(el('div', 'desc', j.desc));
      const act = el('div', 'actions');
      if (active) {
        if(isWorldReview(j)){
          const inp=el(j.stage<2?'input':'select','field');
          if(j.stage<2){inp.placeholder='local record path or public event reference';inp.autocapitalize='off';}
          else{const blank=el('option',null,'Select a conclusion');blank.value='';inp.append(blank);for(const answer of worldReviewChoices(j))inp.append(el('option',null,answer));}
          act.append(inp,btn('Submit finding',()=>{this.say(os.quiet('submit',[String(j.id),inp.value.trim()]));os.refresh();}));
          if((j.verified||[]).some(v=>v.kind!=='public report'))act.append(btn('Close with limited findings',()=>{if(confirm('Close the review for reduced pay?')){this.say(os.quiet('submit',[String(j.id),'inconclusive']));os.refresh();}}));
          if(j.stage<2&&!j.requestedRecord)act.append(btn('Ask client for a retained record',()=>{this.say(os.quiet('jobs',['request-record',String(j.id)]));os.refresh();}));
        }else if (j.type === 'creds' || (g.advancedJob(j)&&j.stage===0)) {
          const inp = el('input', 'field');
          inp.placeholder = j.type==='creds'?'password':'observed service version';
          inp.autocapitalize = 'off';
          act.append(inp, btn('Submit', () => { this.say(os.quiet('submit', [String(j.id), inp.value.trim()])); os.refresh(); }));
        }
        if(j.type==='audit'&&j.stage===1)act.append(btn('Complete remediation',()=>{this.say(os.quiet('jobs',['remediate',String(j.id)]));os.refresh();}));
        act.append(btn('Drop', () => { if(g.advancedJob(j)&&!confirm('Abandon this operation? Escrow returns to the client.'))return;this.say(os.quiet('jobs', ['drop', String(j.id)])); os.refresh(); }, 'btn ghost'));
      } else {
        act.append(btn('Accept', () => { this.say(os.quiet('jobs', ['accept', String(j.id)])); os.refresh(); }));
        if(g.advancedJob(j)&&j.currency==='fiat'&&!j.negotiated)act.append(btn('Request +15%',()=>{this.say(os.quiet('jobs',['negotiate',String(j.id)]));os.refresh();},'btn ghost'));
      }
      c.append(act);
      return c;
    },
    refresh() {
      const J = os.g.s.jobs;
      const focusId = document.activeElement && this.list.contains(document.activeElement) && ['INPUT','SELECT'].includes(document.activeElement.tagName);
      if (focusId) return; // don't wipe an answer being typed
      const scroll=this.list.scrollTop;this.timers={};
      this.list.textContent = '';
      if(!os.g.livingWorkReady()){this.list.append(el('div','desc','Connect through Living & Network, then join Accomplice using the anonymous invitation.'));this.lastJobsKey=this.key();return;}
      this.list.append(el('div', 'section', `Active (${J.active.length}/3)`));
      if (!J.active.length) this.list.append(el('div', 'empty', 'No active contracts'));
      J.active.forEach(j => this.list.append(this.card(j, true)));
      this.list.append(el('div', 'section', 'Open'));
      J.open.forEach(j => this.list.append(this.card(j, false)));
      if(J.history?.length){
        this.list.append(el('div','section','Recent advanced operations'));
        for(const h of J.history.slice(0,8))this.list.append(row('card',el('span','card-title',h.title),el('span',h.status==='completed'?'ok':'dim',h.status+(h.reward?' · '+h.reward:''))));
      }
      this.lastJobsKey=this.key();this.list.scrollTop=scroll;
    },
    key(){const J=os.g.s.jobs;return [os.g.livingWorkReady(),J.done,J.history?.[0]?.id,...[...J.open,...J.active].map(j=>[j.id,j.stage,j.deadline,j.reward,j.negotiated].join(':'))].join('|');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastJobsKey)this.refresh();
      for(const [id,timer] of Object.entries(this.timers||{})){const j=os.g.jobById(Number(id));if(j)timer.textContent=os.g.operationTime(j);}
    }
  };

  // ---------------- Shop ----------------
  const shop = {
    id: 'shop', title: 'Shop', glyph: GLYPHS.shop, size: [480, 420],
    mount(body) {
      body.classList.add('app');
      this.list = el('div', 'list cards');
      this.foot = el('div', 'foot dim');
      body.append(this.list, this.foot);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      this.list.append(el('div', 'section', `Balance $${g.p.money}`));
      for (const it of D.SHOP_ITEMS) {
        const owned = g.hasItem(it.id);
        const c = el('div', 'card' + (owned ? ' owned' : ''));
        c.append(row('card-head', el('span', 'card-title', it.name), el('span', 'reward', '$' + it.price)));
        c.append(el('div', 'desc', it.desc));
        const b = btn(owned ? 'Installed' : 'Buy', () => {
          const lines = os.quiet('shop', ['buy', it.id]);
          const l = lines[lines.length - 1];
          if (l) { this.foot.textContent = l.t; this.foot.className = 'foot ' + (l.c || ''); }
          os.refresh();
        });
        b.disabled = owned || g.p.money < it.price;
        if(owned&&it.id==='netscope')c.append(btn('Open NetScope',()=>os.openApp('netscope')));
        c.append(row('actions', b));
        this.list.append(c);
      }
    },
  };

  // ---------------- Exploit notes ----------------
  const exploits = {
    id: 'exploits', title: 'Exploit DB', glyph: GLYPHS.exploits, size: [500, 380],
    mount(body) {
      body.classList.add('app');
      this.list = el('div', 'list');
      body.append(this.list);
    },
    refresh() {
      const db = os.g.p.db;
      this.list.textContent = '';
      const keys = Object.keys(db).sort();
      if (!keys.length) { this.list.append(el('div', 'empty', 'Nothing yet. Scan something and it shows up here.')); return; }
      for (const k of keys) {
        const [lib, ver] = k.split('@');
        this.list.append(row('db-head', el('span', 'card-title', lib), el('span', 'dim', ver)));
        if (!db[k].length) this.list.append(el('div', 'db-row dim', 'no holes'));
        for (const v of db[k]) {
          this.list.append(row('db-row', el('span', 'mono hi', v.addr), el('span', 'mono', v.key), el('span', v.result ? 'ok' : 'dim', v.result || 'untested')));
        }
      }
    },
  };

  // ---------------- Player-discovered Network Map ----------------
  const map={
    id:'map',title:'Network Map',glyph:GLYPHS.map,size:[820,560],
    mount(body){body.classList.add('map-app');this.host=el('div','map-wrap');body.append(this.host);},
    onOpen(){
      if(!os.g)return;
      if(!this.view){
        this.view=new DiscoveredMapView(this.host,{save:(id,login)=>{const r=saveLogin(os.g,id,login);if(r.ok)os.g.save();return r;},forget:id=>{forgetLogin(os.g,id);os.g.save();},refresh:()=>this.refresh(true),connect:id=>os.mapConnect(id)});
        this.view.onRefresh=()=>this.refresh(true);
      }
      this.refresh(true);
    },
    liveUpdate(){this.refresh();},
    refresh(force=false){
      if(!this.view||!os.g)return;
      const sh=os.shell(),key=discoveryRevision(os.g,sh);
      if(force!==true&&this.lastKey===key)return;
      this.lastKey=key;this.view.setGraph(buildDiscoveredGraph(os.g,sh));
    },
  };

  // ---------------- Hardware ----------------
  const hardware = {
    id:'hardware',title:'Hardware',glyph:GLYPHS.hardware,size:[700,570],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,r=g.s.rig,scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=fn=>{const x=fn();this.foot.textContent=x.err||x.message||'Saved.';this.foot.className='foot '+(x.err?'err':'ok');if(!x.err)g.save();os.refresh();};
      const c=el('div','card');
      c.append(el('div','card-title',r.active==='desktop'?'Desktop workstation':'Worn laptop'));
      c.append(el('div','desc','CPU '+g.cpuMult().toFixed(2)+'× · GPU '+g.gpuMult().toFixed(2)+'× · '+g.maxTerminals()+' terminal(s) · '+Math.round(g.rigFactor()*100)+'% condition. Minimum 20%.'));
      const actions=row('actions',btn('ReByte · used',()=>os.browse('rebyte.market')),btn('CircuitDirect · new',()=>os.browse('circuitdirect.shop')));
      if(r.active==='desktop')actions.append(btn('Switch to laptop',()=>say(()=>g.rigUseLaptop()),'btn ghost'));
      if(r.active==='laptop'&&Object.keys(r.installed).length)actions.append(btn('Disassemble stored desktop',()=>say(()=>g.rigDisassemble()),'btn ghost'));
      const cost=g.rigServiceQuote(),repair=btn('Service · $'+cost,()=>say(()=>g.rigService()),'btn ghost');
      repair.disabled=!cost||g.rigBusy()||g.p.money<cost;actions.append(repair);c.append(actions);this.list.append(c);
      const build=el('div','card'),selects={};
      build.append(el('div','card-title','Desktop assembly'),el('div','desc','CPU fits any board. Match RAM generation and rated PSU power. Housing and wired internet required.'));
      for(const slot of SLOTS){
        const sel=el('select','field'),empty=el('option','','Select '+slot);empty.value='';sel.append(empty);
        for(const p of Object.values(r.parts).filter(p=>PARTS[p.model].slot===slot)){
          const m=PARTS[p.model],o=el('option','',m.name+' · '+(p.condition/100).toFixed(1)+'% · '+(m.supply?m.supply+' W rated':m.watts+' W'));o.value=p.id;sel.append(o);
        }
        sel.value=this.selection?.[slot]||r.installed[slot]||'';selects[slot]=sel;build.append(row('defense-setting',el('span','card-title',slot.toUpperCase()),sel));
      }
      const report=el('div','desc'),assemble=btn('Assemble & use desktop',()=>say(()=>g.rigAssemble(Object.fromEntries(SLOTS.map(k=>[k,selects[k].value])))));
      const update=()=>{this.selection=Object.fromEntries(SLOTS.map(k=>[k,selects[k].value]));const q=g.rigCheck(this.selection);report.textContent=q.watts+' W required / '+q.supply+' W supplied · '+(q.ok?'Compatible':q.errors.join(' '));report.className=q.ok?'ok':'warn';assemble.disabled=!q.ok||!g.livingWired()||g.s.living.housing==='street'||g.rigBusy();};
      for(const sel of Object.values(selects))sel.addEventListener('change',update);update();build.append(report,row('actions',assemble));this.list.append(build);
      this.list.append(el('div','section','Component inventory'));
      for(const p of Object.values(r.parts)){
        const m=PARTS[p.model],installed=Object.values(r.installed).includes(p.id),item=el('div','card');
        item.append(el('div','card-title',m.name+' · '+(p.condition/100).toFixed(1)+'%'));
        item.append(el('div','desc',installed?'Installed / stored desktop':'Loose inventory'));
        const sell=btn('Sell · $'+g.rigResale(p.id),()=>{if(confirm('Sell this component permanently?'))say(()=>g.rigSell(p.id));},'btn ghost');sell.disabled=installed||!g.livingOnline();item.append(row('actions',sell));this.list.append(item);
      }
      this.list.scrollTop=scroll;
    }
  };
  const living={
    id:'living',title:'Living & Network',glyph:GLYPHS.living,size:[680,560],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,l=g.s.living,scroll=this.list.scrollTop;this.list.textContent='';
      const say=fn=>{const x=fn();this.foot.textContent=x.err||x.message||'Saved.';this.foot.className='foot '+(x.err?'err':'ok');if(!x.err){g.save();const w=os.wm.wins.browser;if(w?.app?.cur())w.app.go(w.app.cur(),false);}os.refresh();};
      const c=el('div','card');
      c.append(el('div','card-title',g.livingStatus()),el('div','desc','Checking $'+g.p.money.toLocaleString()+' · '+DISTRICTS[l.district]+' · '+LOCATIONS[l.location].name));
      const bills=g.livingBills();c.append(el('div','desc','Daily housing + internet: (el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · ,()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<dailyInternet(p)+(l.netArrears||0);net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.rate+' · Outstanding: (el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.arrears+(bills.runway==null?'':' · Cash runway '+bills.runway.toFixed(1)+' days')));
      if(l.paidUntil!=null)c.append(el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+dailyRent(h)+'/day',()=>{if(confirm('Pay first day and outstanding bills, then move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.rate+' · Outstanding: (el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.arrears+(bills.runway==null?'':' · Cash runway '+bills.runway.toFixed(1)+' days')));
      if(l.paidUntil!=null)c.append(el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+dailyInternet(p)+'/day',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.rate+' · Outstanding: (el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.arrears+(bills.runway==null?'':' · Cash runway '+bills.runway.toFixed(1)+' days')));
      if(l.paidUntil!=null)c.append(el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+dailyRent(h)+'/day',()=>{if(confirm('Pay first day and outstanding bills, then move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.rate+' · Outstanding: (el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
+bills.arrears+(bills.runway==null?'':' · Cash runway '+bills.runway.toFixed(1)+' days')));
      if(l.paidUntil!=null)c.append(el('div','desc','Rent due in '+Math.max(0,Math.ceil((l.paidUntil-g.s.clock.min)/1440))+' game days'+(l.graceUntil?' · OVERDUE':'')));
      if(l.netUntil!=null)c.append(el('div','desc','Internet renewal in '+Math.max(0,Math.ceil((l.netUntil-g.s.clock.min)/1440))+' game days'));
      this.list.append(c);
      if(l.housing==='street'){
        const districts=el('div','card');districts.append(el('div','card-title','Neighborhoods'),el('div','desc','Use the taskbar wireless icon to view nearby networks and connect.'));
        for(const [i,name] of DISTRICTS.entries()){const b=btn(name,()=>say(()=>g.livingMove(i)),'btn ghost');b.disabled=l.district===i;districts.append(row('actions',b));}
        const street=el('div','card');street.append(el('div','card-title','Street locations'),el('div','desc','Move within this neighborhood. Nearby Wi-Fi availability and signal strength change with location.'));
        const spots=el('div','actions');for(const spot of LOCATIONS){const b=btn(spot.name,()=>say(()=>g.livingMoveLocation(spot.id)),'btn ghost');b.disabled=l.location===spot.id;spots.append(b);}street.append(spots);
        this.list.append(districts,street);
      }
      const rent=el('div','card');rent.append(el('div','card-title','Rent a home'),el('div','desc','30 days prepaid, shared Wi-Fi included. Three-day grace period; equipment retained if evicted.'));
      for(const [id,h] of Object.entries(HOUSING))if(h.rent){
        const b=btn(h.name+' · $'+h.rent+'/month',()=>{if(confirm('Pay first month and move? Active workloads stop.'))say(()=>g.livingRent(id));});
        b.disabled=!g.livingOnline()||l.housing===id||g.p.money<h.rent;rent.append(row('actions',b,el('span','desc',h.servers+' server slots')));
      }
      this.list.append(rent);
      if(l.housing!=='street'){
        const net=el('div','card');net.append(el('div','card-title','Personal wired internet'),el('div','desc','30 days prepaid. Enables desktop assembly, public forwarding and sustained compute.'));
        for(const [i,p] of INTERNET.entries()){const b=btn(p.name+' · $'+p.monthly+'/month',()=>say(()=>g.livingSubscribe(i)));b.disabled=(l.link==='wired'&&l.wiredTier===i)||g.p.money<p.monthly;net.append(row('actions',b));}
        this.list.append(net);
      }
      this.list.scrollTop=scroll;
    }
  };

  // ---------------- Newspaper ----------------
  const news = {
    id: 'news', title: 'News', glyph: GLYPHS.news, size: [520, 460],
    mount(body) {
      body.classList.add('app', 'split');
      this.list = el('div', 'list mail-list');
      this.view = el('div', 'reader paper');
      body.append(this.list, this.view);
    },
    refresh() {
      const g = os.g;
      this.list.textContent = '';
      if (!g.s.news.length) { this.list.append(el('div', 'empty', 'First edition at 5am.')); this.view.textContent = ''; return; }
      g.s.news.forEach((ed, i) => {
        const it = el('button', 'item mail-item' + (ed.read ? '' : ' unread') + (i === this.sel ? ' sel' : ''));
        it.append(el('span', 'name', ed.date), el('span', 'meta', i === 0 ? 'latest' : ''));
        it.addEventListener('click', () => { this.sel = i; ed.read = true; g.save(); os.refresh(); });
        this.list.append(it);
      });
      if (this.sel == null) this.sel = 0;
      const ed = g.s.news[this.sel];
      this.view.textContent = '';
      if (!ed) return;
      ed.read = true;
      this.view.append(el('div', 'masthead', `THE ${ed.town.toUpperCase()} DISPATCH`), el('div', 'dim', ed.date));
      for (const it of ed.items) { this.view.append(el('div', 'art-h', it.h), el('div', 'art-b', it.b)); }
    },
  };

  // ---------------- Web browser ----------------
  const DEFAULT_BOOKMARKS = () => [
    { url: web.SEARCH_HOST, title: 'WebSeek' },
    { url: web.DIR_HOST, title: 'City Directory' },
    { url: web.newsHost(os.g), title: 'Dispatch' },
  ];
  const browser = {
    id: 'browser', title: 'Web Browser', glyph: GLYPHS.browser, size: [900, 620],
    mount(body) {
      body.classList.add('browser-app');
      this.sessions = {};this.authRevision=0;
      this.history = []; this.hidx = -1;this.tabs=[{history:this.history,hidx:-1}];this.activeTab=0;
      this.tabBar=el('div','wtabs');this.tabBar.setAttribute('role','tablist');this.tabBar.setAttribute('aria-label','Browser tabs');
      this.tabBar.addEventListener('keydown',e=>{const tabs=[...this.tabBar.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;this.switchTab(next);this.tabBar.querySelectorAll('[role=tab]')[next]?.focus({preventScroll:true});});
      const bar = el('div', 'wtoolbar');
      this.bBack = btn('‹', () => this.back(), 'wtb');
      this.bFwd = btn('›', () => this.fwd(), 'wtb');
      this.bReload = btn('⟳', () => this.go(this.cur(), false), 'wtb');
      this.addr = el('input', 'waddr'); this.addr.setAttribute('aria-label','Web address or search'); this.addr.placeholder = 'Search WebSeek or type an address'; this.addr.spellcheck = false; this.addr.autocapitalize = 'off';
      this.addr.addEventListener('keydown', e => { if (e.key === 'Enter') this.open(this.addr.value); });
      this.bStar = btn('☆', () => this.toggleBookmark(), 'wtb');
      for(const [control,label] of [[this.bBack,'Back'],[this.bFwd,'Forward'],[this.bReload,'Reload'],[this.bStar,'Bookmark']])control.setAttribute('aria-label',label);
      bar.append(this.bBack, this.bFwd, this.bReload, this.addr, btn('Go', () => this.open(this.addr.value), 'wtb'), this.bStar);
      this.bmBar = el('div', 'wbookmarks');
      this.content = el('div', 'wcontent');
      body.append(this.tabBar,bar, this.bmBar, this.content);this.renderTabs();
      this.content.addEventListener('click', e => {
        const a = e.target.closest('[data-url]'); if (a) { e.preventDefault(); this.open(a.dataset.url); return; }
        const act = e.target.closest('[data-action]'); if (act && act.tagName !== 'FORM') { e.preventDefault(); this.action(act.dataset.action, act.closest('form')); }
      });
      this.content.addEventListener('submit', e => { e.preventDefault(); this.action(e.target.dataset.action, e.target); });
      this.content.addEventListener('change',e=>{const form=e.target.closest('[data-mail-compose]');if(form)composeChange(form,e.target);});
      this.content.addEventListener('input',e=>{const form=e.target.closest('[data-mail-compose]');if(form)syncCompose(form);});
    },
    onOpen() {
      if (!os.g) return;
      if (!os.g.p.bookmarks || !os.g.p.bookmarks.length) os.g.p.bookmarks = DEFAULT_BOOKMARKS();
      this.renderBookmarks();
      if (!this.history.length) this.go(this.pending || web.SEARCH_HOST, true);
      this.pending = null;
    },
    // One active DOM surface, independent histories and unsent field values.
    // Authentication is browser-wide; never restore a draft across auth changes.
    captureTab(){
      const t=this.tabs[this.activeTab];if(!t)return;
      Object.assign(t,{history:this.history,hidx:this.hidx,page:this.page,scroll:this.content.scrollTop,address:this.addr.value,auth:this.authRevision});
      t.fields=Array.from(this.content.querySelectorAll('input,select,textarea')).map(i=>({name:i.name,type:i.type,value:i.type==='password'?null:i.value}));
    },
    newTab(url=web.SEARCH_HOST){
      if(this.tabs.length>=16)return false;
      this.captureTab();
      this.tabs.push({history:[],hidx:-1});this.activeTab=this.tabs.length-1;
      this.history=[];this.hidx=-1;this.page=null;this.go(url,true);return true;
    },
    switchTab(index,capture=true){
      if(index===this.activeTab&&capture||!this.tabs[index])return;
      if(capture)this.captureTab();
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.activeTab=index;const t=this.tabs[index];this.history=t.history;this.hidx=t.hidx;
      this.go(this.cur()||web.SEARCH_HOST,false);
      if(t.auth===this.authRevision&&this.page?.ok&&t.page?.ok&&t.page.title===this.page.title){
        Array.from(this.content.querySelectorAll('input,select,textarea')).forEach((i,n)=>{const f=t.fields?.[n];if(f&&f.name===i.name&&f.type===i.type&&f.value!==null)i.value=f.value;});
        for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
        this.content.scrollTop=t.scroll||0;this.addr.value=t.address||this.addr.value;
      }
    },
    closeTab(index){
      if(!this.tabs[index])return;
      if(this.tabs.length===1){this.history=[];this.hidx=-1;this.tabs=[{history:[],hidx:-1}];this.activeTab=0;this.go(web.SEARCH_HOST,true);return;}
      const active=this.activeTab;this.captureTab();this.tabs.splice(index,1);
      if(index===active){this.activeTab=-1;this.switchTab(Math.min(index,this.tabs.length-1),false);}
      else{this.activeTab=active-(index<active?1:0);this.renderTabs();}
    },
    renderTabs(){
      if(!this.tabBar)return;const scroll=this.tabBar.scrollLeft;this.tabBar.textContent='';
      for(const [i,t] of this.tabs.entries()){
        const label=i===this.activeTab?(this.page?.title||this.cur()):(t.page?.title||t.history[t.hidx]);
        const b=btn((label||'New tab').slice(0,26),()=>this.switchTab(i),'wtb');b.setAttribute('aria-selected',String(i===this.activeTab));b.setAttribute('role','tab');
        const close=btn('×',()=>this.closeTab(i),'wtb');close.setAttribute('aria-label','Close tab '+(i+1));
        this.tabBar.append(row('wtab'+(i===this.activeTab?' active':''),b,close));
      }
      const add=btn('+',()=>this.newTab(),'wtb');add.setAttribute('aria-label','New browser tab');add.disabled=this.tabs.length>=16;this.tabBar.append(add);this.tabBar.scrollLeft=scroll;
      const current=this.tabBar.querySelector('.wtab.active');if(current&&this.tabBar.clientWidth){const a=current.getBoundingClientRect(),b=this.tabBar.getBoundingClientRect();if(a.left<b.left)this.tabBar.scrollLeft-=b.left-a.left;else if(a.right>b.right)this.tabBar.scrollLeft+=a.right-b.right;}
    },
    goTo(url) { this.pending = url; if (this.history.length) this.open(url); },
    cur() { return this.history[this.hidx]; },
    open(url) {
      url = (url || '').trim(); if (!url) return;
      if (!url.includes('.') && !url.includes('/') && !url.includes(':')) url = web.SEARCH_HOST + '?q=' + encodeURIComponent(url); // bare words → search
      dismissTouchInput(this.content);dismissTouchInput(this.tabBar.parentElement);
      this.go(url, true);
    },
    go(url, push) {
      if (!os.g) return;
      url = (url == null ? '' : String(url));
      let pg;
      try { pg = web.resolve(os.g, url, this.sessions); }
      catch (e) { pg = { ok: false, title: 'Error', url: (url.split('?')[0] || url), body: `<div class="wpad"><h1>This page couldn't load</h1><p class="wdim">Something went wrong rendering that address.</p></div>` }; }
      if (!pg || typeof pg.body !== 'string') pg = { ok: false, title: 'Not found', url, body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">The address may be malformed.</p></div>` };
      const landed = pg.url || web.hostOf(url) || url;
      if(os.g.livingOnline()&&pg.ok!==false)os.g.trafficRecord({lan:os.g.homeNet.machines[1].lan,app:'Browser',peer:web.hostOf(landed)||'Web',direction:'in',kind:'Page loaded'});
      if (push) { this.history = this.history.slice(0, this.hidx + 1); this.history.push(landed); this.hidx = this.history.length - 1; }
      this.content.innerHTML = pg.body;
      for(const f of this.content.querySelectorAll('[data-mail-compose]'))syncCompose(f);
      this.content.scrollTop = 0;
      this.addr.value = landed;
      this.page = pg;
      os.wm.setTitle('browser', 'Browser - ' + (pg.title || landed));
      this.bBack.disabled = this.hidx <= 0;
      this.bFwd.disabled = this.hidx >= this.history.length - 1;
      this.updateStar();this.renderTabs();
    },
    back() { if (this.hidx > 0) { this.hidx--; this.go(this.history[this.hidx], false); } },
    fwd() { if (this.hidx < this.history.length - 1) { this.hidx++; this.go(this.history[this.hidx], false); } },
    action(name, form) {
      if (!os.g || !name) return;
      const fields = {};
      if (form && form.querySelectorAll) form.querySelectorAll('input,select,textarea').forEach(i => { if (i.name&&!i.disabled) fields[i.name] = i.value; });
      const host = web.hostOf(this.cur());
      let res;
      try { res = web.submit(os.g, host, name, fields, this.sessions); }
      catch (e) { res = { goto: host }; }
      if (!res) res = { goto: host };
      if (res.setSession) {this.sessions[res.setSession.host] = res.setSession.data;this.authRevision++;}
      if (res.clearSession) {delete this.sessions[res.clearSession];this.authRevision++;}
      if(res.reaction&&form){
        const card=form.closest('.wart'),counter=card?.querySelector('[data-like-count]'),button=form.querySelector('button[type=submit]');
        if(counter&&button){counter.textContent=res.reaction.count+' likes';button.textContent=res.reaction.liked?'Unlike':'Like';form.querySelector('.werr')?.remove();return;}
      }
      if(res.mailError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('p','werr');form.prepend(msg);}msg.textContent=res.mailError;return;}
      if(res.reactionError&&form){let msg=form.querySelector('.werr');if(!msg){msg=el('span','werr');form.append(msg);}msg.textContent=res.reactionError;return;}
      this.go(res.goto, true);
    },
    renderBookmarks() {
      this.bmBar.textContent = '';
      for (const b of (os.g.p.bookmarks || [])) {
        const a = el('button', 'wbm', b.title || b.url);
        a.title = b.url;
        a.addEventListener('click', () => this.open(b.url));
        this.bmBar.append(a);
      }
    },
    isBookmarked() { const u = this.cur(); return (os.g.p.bookmarks || []).some(b => b.url === u); },
    updateStar() { this.bStar.textContent = this.isBookmarked() ? '★' : '☆'; this.bStar.classList.toggle('on', this.isBookmarked());this.bStar.setAttribute('aria-pressed',String(this.isBookmarked())); },
    toggleBookmark() {
      const u = this.cur(); if (!u) return;
      const bm = os.g.p.bookmarks || (os.g.p.bookmarks = []);
      const i = bm.findIndex(b => b.url === u);
      if (i >= 0) bm.splice(i, 1);
      else bm.push({ url: u, title: (this.page && this.page.title || u).slice(0, 24) });
      os.g.save(); this.renderBookmarks(); this.updateStar();
    },
  };

  // ---------------- Wallet (HushCoin) ----------------
  const wallet = {
    id: 'wallet', title: 'Wallet', glyph: GLYPHS.wallet, size: [560, 520],
    mount(body) {
      body.classList.add('app', 'wallet-app');
      this.sel = null; this.reveal = null;
      this.head = el('div', 'section');
      this.list = el('div', 'list');
      this.foot = el('div', 'foot dim');
      body.append(this.head, this.list, this.foot);
    },
    say(msg, err) { this.foot.textContent = msg || ''; this.foot.className = 'foot ' + (err ? 'err' : 'ok'); },
    refresh() {
      const g = os.g; if (!g.s.crypto) return;
      const wallets = g.playerWallets();
      if (!this.sel || !g.wallet(this.sel)) this.sel = (g.s.crypto.player.software || (wallets[0] && wallets[0].id));
      const total = g.totalPlayerNits();
      this.head.textContent = '';
      this.head.append(
        el('div', 'wal-total', `${g.fmtNul(total)} HUSH`),
        el('div', 'dim', `≈ $${Math.round(g.fiatOf(total)).toLocaleString()} · HUSH $${g.s.crypto.price.toFixed(2)}`),
      );
      const bar = el('div', 'actions');
      bar.append(btn('Open HushX exchange', () => os.browse(CRYPTO.exHost)));
      this.head.append(bar);

      this.list.textContent = '';
      // Wallet cards
      for (const w of wallets) {
        const c = el('div', 'card' + (w.id === this.sel ? ' on' : ''));
        const typeLabel = w.type === 'exchange' ? 'exchange' : w.type === 'cold' ? 'cold (offline)' : 'software';
        c.append(row('card-head', el('span', 'card-title', w.label), el('span', 'reward', `${g.fmtNul(w.balance)}`)));
        c.append(el('div', 'desc mono', w.addr));
        c.append(el('div', 'desc', `${typeLabel} · ${w.prov} funds`));
        const act = el('div', 'actions');
        act.append(btn('Select', () => { this.sel = w.id; this.reveal = null; os.refresh(); }, 'btn ghost'));
        if (w.type !== 'exchange') act.append(btn(this.reveal === w.id ? 'Hide recovery' : 'Recovery', () => { this.reveal = this.reveal === w.id ? null : w.id; os.refresh(); }, 'btn ghost'));
        c.append(act);
        if (this.reveal === w.id) c.append(el('div', 'wal-seed mono', `recovery phrase: ${w.seed}`));
        this.list.append(c);
      }

      // Create wallet
      const mk = el('div', 'card');
      mk.append(el('div', 'card-title', 'New wallet'));
      const typeSel = el('select'); typeSel.append(new Option('Software (convenient)', 'software'), new Option('Cold (offline, safer)', 'cold'));
      const labelIn = el('input'); labelIn.placeholder = 'label (optional)';
      const mkRow = el('div', 'actions'); mkRow.append(typeSel, labelIn, btn('Create', () => {
        const res = g.createPlayerWallet(typeSel.value, labelIn.value.trim());
        this.say(res.err || `Created ${res.wallet.label}.`, !!res.err); g.save(); os.refresh();
      }));
      mk.append(mkRow);
      this.list.append(mk);

      // Send panel
      const sel = g.wallet(this.sel);
      if (sel) {
        const sp = el('div', 'card');
        sp.append(el('div', 'card-title', `Send from ${sel.label} (${g.fmtNul(sel.balance)})`));
        const toIn = el('input'); toIn.placeholder = 'destination address HUSH1…';
        const amtIn = el('input'); amtIn.placeholder = `amount HUSH (${Math.round(CRYPTO.transferFee * 100)}% fee)`;
        const sRow = el('div', 'actions'); sRow.append(toIn, amtIn, btn('Send', () => {
          const res = g.cryptoTransfer(sel.id, toIn.value.trim(), g._nits(+amtIn.value || 0));
          this.say(res.err || `Sent ${g.fmtNul(res.recv)} (fee ${g.fmtNul(res.fee)}).`, !!res.err); g.save(); os.refresh();
        }));
        sp.append(sRow);
        // History of selected wallet
        const h = el('div', 'wal-hist');
        const rows = sel.history.slice().reverse().slice(0, 10);
        if (!rows.length) h.append(el('div', 'dim', 'No transactions yet.'));
        for (const t of rows) {
          h.append(row('wal-row', el('span', '', t.desc), el('span', t.amt < 0 ? 'err' : 'ok', `${t.amt < 0 ? '−' : '+'}${g.fmtNul(Math.abs(t.amt))}`)));
        }
        sp.append(el('div', 'card-title', 'Recent'), h);
        this.list.append(sp);
      }
    },
  };

  // ---------------- Personal Network & Security ----------------
  const defense = {
    id:'defense',title:'Network & Security',glyph:GLYPHS.defense,size:[740,580],
    mount(body){
      body.classList.add('app','defense-app');
      this.list=el('div','list cards');this.foot=el('div','foot dim');this.reveal=null;
      body.append(this.list,this.foot);
    },
    onOpen(){this.reveal=null;},
    refresh(){
      const g=os.g,d=g.s.defense,a=g.defenseAudit(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const summary=el('div','card defense-summary');
      summary.append(row('card-head',el('span','card-title','Personal network'),el('span',a.safe?'ok':'warn',a.safe?'INBOUND CLOSED':'PUBLIC SERVICES OPEN')));
      summary.append(el('div','desc',g.p.ip+' · '+g.homeNet.machines.length+' devices · '+a.exposed.length+' public services'));
      summary.append(el('div','desc',(a.weak?a.weak+' device(s) with default credentials':'Credentials hardened')+' · '+(a.stale?a.stale+' outdated libraries':'Libraries current')));
      summary.append(el('div','desc','Rivals require a reachable weakness. Keep services private or maintain their security.'));
      summary.append(el('div','desc',d.stats.attempts+' operations · '+d.stats.blocked+' stopped/failed · '+d.stats.compromises+' compromises'));
      if(d.operation?.detected){
        const op=d.operation,alert=el('div','card');
        alert.append(el('div','card-title warn','LIVE SECURITY ALERT'),el('div','desc',op.stage==='recon'?'Suspicious inbound reconnaissance':'Attempted intrusion'),el('div','desc mono',op.lan+':'+op.port+' · '+(op.method==='credentials'?'Default credentials':'Outdated software')),el('div','desc','Close the public rule, isolate inbound traffic, or correct the identified weakness.'));
        this.timer=el('div','warn mono',Math.ceil(op.remaining)+' seconds to next stage');alert.append(this.timer,row('actions',btn('Contain now',()=>say(()=>g.defenseContain()))));this.list.append(alert);
      }else this.timer=null;
      const quick=el('div','actions');
      quick.append(btn('Run security exercise',()=>say(()=>g.defenseExercise())),btn(d.isolated?'End inbound isolation':'Isolate inbound traffic',()=>say(()=>g.defenseSet('isolated',!d.isolated)),d.isolated?'btn':'btn ghost'));
      summary.append(quick);this.list.append(summary);
      const settings=el('div','card');settings.append(el('div','card-title','Protection'));
      for(const [key,label,desc] of [['firewall','Firewall','Default deny; explicit public rules remain open. Turning it off exposes active services.'],['monitor','Intrusion monitoring','Detects inbound rival operations and sends security alerts.'],['autoContain','Automatic containment','With monitoring on, closes the affected public service as soon as a threat is detected.'],['autoPatch','Automatic updates','Keeps local libraries current once per game day.'],['isolated','Inbound isolation','Closes all public forwards regardless of other settings.']]){
        const item=row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(d[key]?'On':'Off',()=>say(()=>g.defenseSet(key,!d[key])),d[key]?'btn':'btn ghost'));settings.append(item);
      }
      settings.append(row('actions',btn('Patch all devices',()=>say(()=>g.defensePatch()))));this.list.append(settings);
      this.list.append(el('div','section','Private LAN'));
      for(const m of g.homeNet.machines){
        const spec=DEFENSE.serverTypes[d.devices[m.lan]?.kind],c=el('div','card');
        c.append(row('card-head',el('span','card-title',m.host),el('span','meta mono',m.lan)));
        c.append(el('div','desc',m.isRouter?'Gateway':spec?spec.name+' · compute capacity '+spec.capacity:'Primary workstation'));
        const actions=el('div','actions');
        actions.append(btn('Rotate credentials',()=>say(()=>g.defenseRotate(m.lan)),'btn ghost'),btn(this.reveal===m.lan?'Hide credentials':'View credentials',()=>{this.reveal=this.reveal===m.lan?null:m.lan;this.refresh();},'btn ghost'));
        c.append(actions);
        if(this.reveal===m.lan)for(const u of m.users)c.append(el('div','desc mono',u+': '+m.pw[u]));
        if(!m.isRouter){
          for(const name of ['ssh','ftp','http']){
            const svc=m.services.find(x=>x.name===name),port=D.SERVICES[name].port,publicRule=d.rules[port]===m.lan,quarantine=d.quarantine[m.lan+':'+port];
            const sr=row('defense-service',el('span','mono',name.toUpperCase()+' :'+port),el('span','desc',svc?(g.homeNet.fwd[port]===m.lan?'Public':'LAN only')+' · '+svc.ver:quarantine?'Quarantined · '+(quarantine.method==='credentials'?'rotate credentials':'patch libraries'):'Stopped'));
            const toggle=btn(svc?'Stop':'Start',()=>say(()=>g.defenseService(m.lan,name,!svc)),'btn ghost');toggle.disabled=!!quarantine;sr.append(toggle);
            if(svc)sr.append(btn(publicRule?'Remove public rule':'Allow public',()=>{if(!publicRule&&!confirm('Expose this service to the public network?'))return;say(()=>g.defenseRule(m.lan,port,!publicRule));},'btn ghost'));
            c.append(sr);
          }
          if(spec)c.append(el('div','desc mono','Use your terminal: ssh '+g.p.user+'@'+m.lan+' <device password>'));
        }
        this.list.append(c);
      }
      const buy=el('div','card');buy.append(el('div','card-title','Expand personal infrastructure'),el('div','desc','Additional private machines have their own filesystems. Open Compute Manager to assign workloads.'));
      for(const [id,spec] of Object.entries(DEFENSE.serverTypes)){
        const b=btn(spec.name+' · $'+spec.price.toLocaleString(),()=>say(()=>g.defenseBuyServer(id)));b.disabled=g.p.money<spec.price||g.homeNet.machines.length-2>=DEFENSE.maxServers;buy.append(row('actions',b));
      }
      this.list.append(buy);
      const backup=el('div','card');backup.append(el('div','card-title','Local backup'),el('div','desc',d.backup?'Snapshot saved: '+Math.round(d.backup.size/1024*10)/10+' KB':'No backup yet.'),el('div','desc','Restores missing files in your workstation home folder only. Does not replace current files or restore currency.'));
      const restore=btn('Restore missing files',()=>say(()=>g.defenseRestore()),'btn ghost');restore.disabled=!d.backup;
      backup.append(row('actions',btn('Create backup',()=>say(()=>g.defenseBackup())),restore));this.list.append(backup);
      const logs=el('div','card');logs.append(row('card-head',el('span','card-title','Security activity'),btn('Mark read',()=>{g.defenseRead();g.save();os.refresh();},'btn ghost')));
      for(const event of d.events.slice(0,15))logs.append(row('defense-event',el('span',event.read?'dim':'warn',event.level.toUpperCase()),el('span','desc',event.message)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastSecurityKey=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
    },
    liveUpdate(){
      const d=os.g?.s.defense;if(!d||!this.list)return;
      const key=[d.seq,d.operation?.stage,d.operation?.detected,d.operation?.id,d.stats.compromises].join(':');
      if(key!==this.lastSecurityKey){this.refresh();return;}
      if(this.timer&&d.operation?.detected)this.timer.textContent=Math.ceil(d.operation.remaining)+' seconds to next stage';
    }
  };

  // ---------------- Compute Manager ----------------
  const compute={
    id:'compute',title:'Compute Manager',glyph:GLYPHS.compute,size:[740,580],
    mount(body){body.classList.add('app','defense-app');this.list=el('div','list cards');this.foot=el('div','foot dim');body.append(this.list,this.foot);},
    refresh(){
      const g=os.g,c=g.s.compute,scroll=this.list.scrollTop;
      this.list.textContent='';this.timers={};
      const say=(fn)=>{const r=fn();this.foot.textContent=r.err||'Settings saved.';this.foot.className='foot '+(r.err?'err':'ok');if(!r.err)g.save();os.refresh();};
      const overview=el('div','card');
      overview.append(row('card-head',el('span','card-title','Personal computing'),el('span','reward',g.computeUsed()+' / '+g.computeBandwidth()+' units')));
      overview.append(el('div','desc','HushCoin $'+g.nulPrice().toFixed(2)+' · Regional difficulty '+c.regional.toFixed(2)+'× · Current pool difficulty '+c.difficulty.toFixed(2)+'×'));
      overview.append(el('div','desc','Lifetime: '+g.fmtNul(c.totals.nits)+' HUSH mined · $'+c.totals.fiat.toLocaleString()+' distributed income · $'+(c.totals.cost+c.totals.maintenance).toLocaleString()+' operating and maintenance costs'));
      overview.append(el('div','desc','Research '+c.research.toFixed(1)+' / '+COMPUTE.researchGoal+' · '+c.totals.discoveries+' library references discovered'));
      overview.append(el('div','desc','Six game hours per cycle. Costs are prepaid; work pauses when logged out. Desktop workloads reduce relevant CPU or GPU performance. Mining payouts go to your HushX balance; no guaranteed profit.'));
      for(const [key,label,desc] of [['autoService','Automatic maintenance','Service servers below 75% and the primary workstation below 40% before repeating work, if funds allow.'],['profitGuard','Mining profitability guard','Stop repeating mining when estimated sale proceeds no longer cover cycle costs. Does not auto-restart.']]){
        overview.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',desc)),btn(c[key]?'On':'Off',()=>say(()=>g.computeSet(key,!c[key])),c[key]?'btn':'btn ghost')));
      }
      this.list.append(overview);
      for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
        const d=c.devices[m.lan];if(!d)continue;
        const card=el('div','card'),condition=(d.condition/100).toFixed(1);
        card.append(row('card-head',el('span','card-title',m.host+' · '+m.lan),el('span','reward',g.computeCapacity(m.lan)+' units')));
        card.append(el('div','desc','Condition '+condition+'% · '+d.cycles+' completed cycles'));
        if(g.computeQuarantined(m.lan))card.append(el('div','warn','Security quarantine — remediate in Network & Security.'));
        if(d.run){
          card.append(el('div','ok',d.run.mode.toUpperCase()+(d.repeat?' · repeating':' · stopping after cycle')));
          const timer=el('div','desc mono','');this.timers[m.lan]=timer;card.append(timer);
          const actions=el('div','actions');
          const stop=btn('Stop after cycle',()=>say(()=>g.computeStop(m.lan)),'btn ghost');stop.disabled=!d.repeat;
          actions.append(stop,btn('Cancel now',()=>{if(confirm('Cancel current work? Prepaid costs will not be refunded.'))say(()=>g.computeStop(m.lan,true));},'btn ghost'));card.append(actions);
        }else{
          for(const [mode,label] of [['mining','Mine HUSH'],['distributed','Distributed computing'],['research','Background research']]){
            const q=g.computeQuote(m.lan,mode);if(!q)continue;
            const forecast=mode==='mining'?'~'+q.nul.toFixed(3)+' HUSH/cycle · ~$'+(g.quoteSell(g._nits(q.nul)).net-q.cost).toFixed(2)+' estimated net before maintenance':mode==='distributed'?'~$'+q.fiat+'/cycle before costs':'~'+q.research.toFixed(1)+' research points/cycle';
            const b=btn(label+' · $'+q.cost,()=>say(()=>g.computeStart(m.lan,mode)));
            b.disabled=g.p.money<q.cost||d.condition<COMPUTE.minCondition||g.computeUsed()+q.capacity>g.computeBandwidth()||g.computeQuarantined(m.lan);
            card.append(row('defense-setting',row('defense-setting-text',el('div','card-title',label),el('div','desc',forecast)),b));
          }
          const cost=g.computeRepairQuote(m.lan),b=btn('Service hardware · $'+cost,()=>say(()=>g.computeRepair(m.lan)),'btn ghost');b.disabled=!cost||g.p.money<cost;card.append(row('actions',b));
        }
        this.list.append(card);
      }
      const logs=el('div','card');logs.append(el('div','card-title','Recent workload activity'));
      for(const event of c.history.slice(0,15))logs.append(row('defense-event',el('span',event.kind==='warn'?'warn':'dim',event.lan),el('span','desc',event.text)));
      this.list.append(logs);this.list.scrollTop=scroll;
      this.lastComputeKey=this.key();this.liveUpdate();
    },
    key(){const g=os.g;return [g.s.compute.revision,g.s.compute.lastDay,g.p.money,g.p.hw.gpu,g.p.hw.net,g.s.defense.seq,g.s.crypto.price].join(':');},
    liveUpdate(){
      if(!os.g||!this.list)return;
      if(this.key()!==this.lastComputeKey){this.refresh();return;}
      for(const [lan,timer] of Object.entries(this.timers||{})){
        const run=os.g.s.compute.devices[lan]?.run;
        if(run)timer.textContent=Math.max(0,Math.ceil(run.due-os.g.s.clock.min))+' game minutes remaining · $'+run.cost+' prepaid';
      }
    }
  };

  // ---------------- Case Desk ----------------
  const justice={
    id:'justice',title:'Case Desk',glyph:GLYPHS.justice,size:[640,510],
    mount(body){body.classList.add('app');this.list=el('div','list cards');body.append(this.list);},
    key(){const g=os.g;return [g.s.justice.revision,g.p.heat,Math.floor(g.s.clock.min/60)].join(':');},
    liveUpdate(){if(os.g&&this.list&&this.key()!==this.lastKey)this.refresh();},
    refresh(){
      const g=os.g,j=g.s.justice,s=g.justiceStatus(),scroll=this.list.scrollTop;
      this.list.textContent='';
      const summary=el('div','card');
      summary.append(row('card-head',el('span','card-title','Civic case status'),el('span',s.restricted?'warn':j.phase==='inquiry'?'warn':'ok',s.label)));
      summary.append(el('div','desc','Heat '+g.p.heat+'/10 · '+s.points+' unresolved evidence points'));
      summary.append(el('div','desc',s.hours===null?'No scheduled decision.':s.hours+' game hours until '+(j.phase==='restricted'?'restrictions lift':'scheduled review')));
      summary.append(el('div','desc','Heat and evidence are separate. Documented incidents may remain relevant after heat falls. Reviews resolve automatically in game time.'));
      if(g.s.busted)summary.append(el('div','warn','This profile ended under the previous rules. It is preserved as an archived game.'));
      if(s.restricted)summary.append(el('div','warn','Outgoing third-party transfers from your bank accounts and new HushX purchases are restricted. Internal transfers, contract income, withdrawals via exchange sales, local computing, and security controls remain available.'));
      if(g.justiceScrutiny())summary.append(el('div','desc','Active inquiry: administrator reviews have a modest increased chance of detection.'));
      this.list.append(summary);
      const guide=el('div','card');guide.append(el('div','card-title','How Case Desk works'));
      for(const [title,body] of [
        ['Detection vs attribution','A detected intrusion can trigger a local administrator response. Only a completed live trace, a linked incident review, or a fraudulent transfer attributable to your account increases your heat. An unlinked report is not evidence against you.'],
        ['Heat','Heat represents current enforcement exposure. It falls by one point after each five quiet in-game hours while playing. New attributed incidents restart that interval. At heat 10 your remote sessions close; heat alone does not end a new profile.'],
        ['Evidence','An attributed log report counts one point; a completed trace or attributed fraudulent transaction counts two. Related incidents may be consolidated. Heat decay does not erase evidence.'],
        ['Preliminary inquiry','Three unresolved points open a two-day inquiry. Ordinary play remains available; reviews become slightly more likely to detect recorded incidents. An inquiry can close without an assessment.'],
        ['Formal review','Six unresolved points, or at least three points at heat 10, trigger a one-day review and temporary outgoing third-party transfer / new HushX purchase restrictions.'],
        ['Scheduled decision','A formal review resolves automatically at its deadline, can collect a bounded fine and restitution, reduces heat to at most three and imposes one to three game days of limited financial restrictions. Existing assets and ordinary contract play remain available.'],
        ['Recovery','Unresolved evidence in a clear case expires after 14 game days. Active-case evidence remains until a decision. Closed cases remain in your history; restrictions lift automatically.']
      ]){guide.append(el('div','card-title',title),el('div','desc',body));}
      this.list.append(guide);
      const ecard=el('div','card');ecard.append(el('div','card-title','Recorded evidence'));
      if(!j.evidence.length)ecard.append(el('div','desc','No recorded incidents.'));
      const kinds={trace:'Completed trace',log:'Attributed administrator report',fraud:'Attributed bank transaction'};
      for(const e of j.evidence.slice(0,16)){
        ecard.append(row('defense-event',el('span',e.resolved?'dim':'warn',e.resolved?'CLOSED':'OPEN'),el('span','desc',(kinds[e.kind]||'Incident')+' · '+e.target+' · '+e.points+' pt · game day '+(Math.floor(e.t/1440)+1))));
      }
      this.list.append(ecard);
      const hcard=el('div','card');hcard.append(el('div','card-title','Case history'),el('div','desc',j.convictions+' assessments · $'+j.totalFines.toLocaleString()+' fines · $'+j.totalRestitution.toLocaleString()+' restitution'));
      if(!j.history.length)hcard.append(el('div','desc','No prior decisions.'));
      for(const h of j.history.slice(0,12)){
        hcard.append(el('div','desc',h.status+' · '+h.points+' evidence points · game day '+(Math.floor(h.t/1440)+1)+(h.status==='assessment'?' · $'+h.fine+' fine · $'+h.restitution+' restitution · '+h.days+' restriction day(s)':'')));
      }
      this.list.append(hcard);this.list.scrollTop=scroll;this.lastKey=this.key();
    }
  };
  // Read-only monitor: all numbers come from simulated work and open windows.
  const resources={
    id:'resources',title:'Resource Monitor',glyph:GLYPHS.resources,size:[570,490],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Owned computer');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Computer'),this.select),this.list);
    },
    refresh(){
      const g=os.g,devices=g.homeNet.machines.filter(m=>!m.isRouter);
      const key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){this.select.textContent='';for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}this.deviceKey=key;}
      if(!devices.some(m=>m.lan===this.lan))this.lan=devices[0]?.lan;
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.resourceSnapshot(this.lan);if(!q)return;
      const h=q.hardware,key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';const card=el('div','card');card.append(row('card-head',el('span','card-title',h.host),el('span',h.active?'ok':'dim',h.active?'Online locally':'Inactive')));
      const bar=(label,value,detail)=>{const line=el('div','resource-line');line.append(row('card-head',el('span','',label),el('span','mono',Math.round(value)+'%')));const meter=el('progress','resource-meter');meter.max=100;meter.value=Math.min(100,value);line.append(meter,el('div','desc',detail));card.append(line);};
      bar('CPU',q.cpu,h.cpu+' cores · effective speed '+h.cpuSpeed.toFixed(2)+'×');
      bar('Memory',q.ram/h.ram*100,q.ram+' / '+h.ram+' GB allocated');
      bar('GPU',q.gpu,'Effective speed '+h.gpuSpeed.toFixed(2)+'×');
      bar('Storage',q.disk/q.storage*100,h.storage+' GB '+h.storageType+' · virtual file data '+(q.disk*1000).toFixed(2)+' MB (informational)');
      bar('Shared internet',q.netCapacity?q.net/q.netCapacity*100:0,q.net+' / '+q.netCapacity+' Mbps allocated');
      card.append(el('div',q.bottlenecks.length?'warn':'ok',q.bottlenecks.length?'High utilization: '+q.bottlenecks.join(', '):'No current resource saturation.'));
      this.list.append(card);
      const work=el('div','card');work.append(el('div','card-title','Current resource users'));
      for(const r of q.rows){
        const details=[r.ram.toFixed(2)+' GB RAM',...(r.cpuPct?['CPU '+r.cpuPct+'%']:[]),...(r.gpuPct?['GPU '+r.gpuPct+'%']:[]),...(r.mbps?[r.mbps+' Mbps']:[])];
        work.append(row('card-head',el('span','desc',r.name),el('span','mono',details.join(' · '))));
      }
      work.append(el('div','desc','Foreground tasks share available processing capacity. Background computing retains its reserved capacity. Minimized windows still reserve memory.'));this.list.append(work);
    }
  };
  const netscope={
    id:'netscope',title:'NetScope',glyph:GLYPHS.netscope,size:[680,570],
    mount(body){
      body.classList.add('app');this.list=el('div','list cards');this.select=el('select','field');
      this.select.setAttribute('aria-label','Traffic device');this.select.onchange=()=>{this.lan=this.select.value;this.lastKey='';this.liveUpdate();};
      body.append(row('toolbar',el('span','dim','Device'),this.select),this.list);
    },
    refresh(){
      const g=os.g;if(!g)return;
      const devices=g.homeNet.machines.filter(m=>!m.isRouter),key=devices.map(m=>m.lan+':'+m.host).join('|');
      if(key!==this.deviceKey){
        this.select.textContent='';const all=el('option','','All owned devices');all.value='';this.select.append(all);
        for(const m of devices){const o=el('option','',m.host+' · '+m.lan);o.value=m.lan;this.select.append(o);}
        this.deviceKey=key;
      }
      if(!devices.some(m=>m.lan===this.lan))this.lan='';
      this.select.value=this.lan;this.lastKey='';this.liveUpdate();
    },
    liveUpdate(){
      const g=os.g;if(!g||!this.list)return;
      const q=g.trafficView(this.lan||null);
      if(!q){this.select.disabled=true;this.list.textContent='';this.list.append(el('div','card','NetScope is not installed.'),btn('Open software shop',()=>os.openApp('shop')));return;}
      this.select.disabled=false;
      const key=JSON.stringify(q);if(key===this.lastKey)return;this.lastKey=key;
      this.list.textContent='';
      const c=el('div','card');c.append(row('card-head',el('span','card-title','Shared internet'),el('span',q.capacity?'ok':'dim',q.capacity?'Online':'Offline')));
      if(q.attachment)c.append(el('div','desc',q.attachment.name+' · LAN '+q.attachment.lan+' · Gateway '+q.attachment.gateway+' · Public '+q.attachment.publicIp));
      const meter=el('progress','resource-meter');meter.max=Math.max(1,q.capacity);meter.value=q.allocated;
      c.append(meter,el('div','mono',q.allocated+' / '+q.capacity+' Mbps allocated'),el('div','desc','Allocation is a reservation, not measured data transferred.'));
      const hist=el('div','card');hist.append(el('div','card-title','Recent shared bandwidth samples'));
      const samples=q.samples.slice(-24);
      if(!samples.length)hist.append(el('div','dim','No samples collected since installation.'));
      for(const s of samples){const line=el('progress','resource-meter');line.max=Math.max(1,s.capacity);line.value=s.allocated;
        hist.append(row('card-head',el('span','mono',fmt(s.minute).time),line,el('span','mono',s.allocated+' Mbps')));}
      const live=el('div','card');live.append(el('div','card-title','Current allocations'));
      if(!q.rows.length)live.append(el('div','dim','No network workloads.'));
      for(const r of q.rows)live.append(row('card-head',el('span','desc',r.host+' · '+r.name),el('span','mono',r.mbps+' Mbps')));
      const ledger=el('div','card');ledger.append(el('div','card-title','Recent recorded events'),el('div','desc','Known payload in: '+q.received.toLocaleString()+' B · out: '+q.sent.toLocaleString()+' B. Events with unknown size are not included in byte totals.'));
      for(const e of q.events){const line=el('div','desc',fmt(e.minute).date+' '+fmt(e.minute).time+' · '+(e.attachment?.lan||e.lan)+' · '+e.app+' · '+e.kind+' · '+e.peer+' · '+e.direction+(e.bytes==null?' · size unknown':' · '+e.bytes+' B'));ledger.append(line);}
      if(!q.events.length)ledger.append(el('div','dim','No recorded events.'));
      this.list.append(c,live,hist,ledger);
    }
  };
  const all = [living, browser, files, notepad, makeNotebook(os,GLYPHS.notepad), mail, jobs, news, shop, hardware, exploits, map, wallet, defense, compute, justice, resources,netscope,makeDeveloperStudio(os,GLYPHS.developer),makeProgramManager(os,GLYPHS.resources),makeSoftwareApp(os,GLYPHS.resources)];
  if(os.devMode)all.push(makeWritingMonitor(os));
  // No game yet (choosing a handle): apps stay blank.
  for (const a of all) if (a.refresh) { const r = a.refresh; a.refresh = function (...x) { if (os.g) r.apply(this, x); }; }
  return all;
}
