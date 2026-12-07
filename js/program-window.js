import {el} from './wm.js';
import {readExecutable,startExecutable} from './program-package.js';
import {renderProgramInterface} from './program-interface.js';
import {appPreferences,saveAppPreferences,resetAppPreferences,appShortcuts} from './program-app-settings.js';
let seq=0;
const active=j=>!!j&&['running','paused','waiting','input'].includes(j.status);
export function openApplicationWindow(os,path,glyph){
 const g=os.g,r=g&&readExecutable(g,path);
 if(!r?.ok||!r.program.interface)return {ok:false,error:r?.error||'No graphical interface.'};
 const wm=os.wm;if(!wm?.wins||typeof wm.define!=='function'||typeof wm.open!=='function')return {ok:false,error:'Desktop unavailable.'};
 const windows=Object.values(wm.wins).filter(w=>w.open&&w.app.resourceKind==='playerApp');
 const existing=windows.find(w=>w.app.path===r.path&&w.app.packageText===r.text);
 if(existing){wm.open(existing.app.id);return {ok:true};}
 if(windows.length>=8)return {ok:false,error:'Close an application window first.'};
 if(!g.resourceCanOpenPlayerApp())return {ok:false,error:'Insufficient available memory to open application window.'};
 const id='player-app-'+ ++seq;
 const app={id,title:r.name,glyph,size:[480,430],transient:true,resourceKind:'playerApp',path:r.path,revision:r.revision,packageText:r.text,job:null,
  mount(body){
   body.classList.add('app');const panel=el('div','card');this.status=el('div','foot dim','Revision '+r.revision+' · Ready');
   this.ui=renderProgramInterface(panel,r.program,{el,initial:appPreferences(g,r),launch:(values,handler)=>{
    if(os.g!==g||active(this.job))return;
    const start=startExecutable(g,r.path,values,r.text,handler,{interactive:true});
    this.status.textContent=start.ok?'Running':start.error;
    if(start.ok){this.launchError=null;this.job=start.job;this.refresh();os.refresh();}else this.launchError=start.error;
   }});
   const stop=el('button','btn','Stop run');stop.type='button';stop.onclick=()=>{if(active(this.job))g.programs.stop(this.job);this.refresh();os.refresh();};this.stop=stop;
   const preferences=el('div','toolbar'),message=el('div','dim','Inputs are saved only when requested. Do not store credentials.');
   const persist=async(reset)=>{
    if(os.g!==g)return;
    const result=reset?resetAppPreferences(g,r.path,r.text):saveAppPreferences(g,r.path,r.text,this.ui.values());
    if(!result.ok){message.textContent=result.error;return;}
    if(reset)this.ui.reset();
    message.textContent=await g.save()?(reset?'Saved inputs cleared.':'Inputs saved for this revision.'):'Save failed; changes remain in this session.';
   };
   for(const [label,reset] of [['Remember inputs',false],['Reset saved inputs',true]]){const b=el('button','btn',label);b.type='button';b.onclick=()=>persist(reset);preferences.append(b);}
   this.promptLabel=el('div','desc');this.response=el('input','field');this.response.maxLength=4096;this.response.setAttribute('aria-label','Program response');const submit=el('button','btn','Submit response');submit.type='button';submit.onclick=()=>{if(g.programs.respond(this.job,this.response.value)){this.response.value='';this.refresh();os.refresh();}};
   this.prompt=el('div','toolbar');this.prompt.append(this.promptLabel,this.response,submit);this.prompt.hidden=true;
   body.append(panel,this.prompt,stop,preferences,message,this.status);this.refresh();
  },
  refresh(){if(!this.ui)return;if(this.job&&!active(this.job)&&!g.programs.list().includes(this.job)){this.job=null;this.launchError='Previous result no longer retained.';this.ui.update(null);}else if(this.job)this.ui.update(this.job);this.stop.disabled=!active(this.job);this.prompt.hidden=this.job?.status!=='input';if(!this.prompt.hidden)this.promptLabel.textContent=this.job.inputPrompt;if(this.launchError)this.status.textContent=this.launchError;else if(this.job)this.status.textContent=this.job.status+(this.job.result?.error?' · '+this.job.result.error:'');},
  canClose(){if(active(this.job)){this.status.textContent='Stop the run or minimize this window.';return false;}return true;}
 };
 wm.define(app);wm.open(id);return {ok:true};
}

 // Shortcuts store virtual paths, never executable contents or host commands.
export function syncApplicationShortcuts(os,glyph){
 const g=os.g,wm=os.wm;if(!g||!wm?.register||!wm?.removeLauncher)return;
 const desired=new Map(appShortcuts(g).map(x=>[x.path,x]));
 for(const app of Object.values(wm.apps))if(app.shortcutPath&&!desired.has(app.shortcutPath))wm.removeLauncher(app.id);
 for(const path of desired.keys()){
  if(Object.values(wm.apps).some(a=>a.shortcutPath===path))continue;
  const r=readExecutable(g,path),title=r.ok?r.name:path.split('/').at(-1).replace(/\.pex$/,'');
  wm.register({id:'player-shortcut-'+ ++seq,title,glyph,shortcutPath:path,onLaunch:()=>{
   const result=openApplicationWindow(os,path,glyph);
   if(!result.ok){const win=wm.open('programs');win.app.openPath(path);win.app.foot.textContent=result.error;}
  }});
 }
}
