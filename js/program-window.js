import {el} from './wm.js';
import {readExecutable,startExecutable} from './program-package.js';
import {renderProgramInterface} from './program-interface.js';
let seq=0;
const active=j=>!!j&&['running','paused','waiting'].includes(j.status);
export function openApplicationWindow(os,path,glyph){
 const g=os.g,r=g&&readExecutable(g,path);
 if(!r?.ok||!r.program.interface)return {ok:false,error:r?.error||'No graphical interface.'};
 const wm=os.wm;if(!wm)return {ok:false,error:'Desktop unavailable.'};
 const windows=Object.values(wm.wins).filter(w=>w.open&&w.app.resourceKind==='playerApp');
 const existing=windows.find(w=>w.app.path===r.path&&w.app.revision===r.revision);
 if(existing){wm.open(existing.app.id);return {ok:true};}
 if(windows.length>=8)return {ok:false,error:'Close an application window first.'};
 const id='player-app-'+ ++seq;
 const app={id,title:r.name,glyph,size:[480,430],transient:true,resourceKind:'playerApp',path:r.path,revision:r.revision,job:null,
  mount(body){
   body.classList.add('app');const panel=el('div','card');this.status=el('div','foot dim','Revision '+r.revision+' · Ready');
   this.ui=renderProgramInterface(panel,r.program,{el,launch:(values,handler)=>{
    if(os.g!==g||active(this.job))return;
    const start=startExecutable(g,r.path,values,r.text,handler);
    this.status.textContent=start.ok?'Running':start.error;
    if(start.ok){this.job=start.job;this.refresh();os.refresh();}
   }});
   const stop=el('button','btn','Stop run');stop.type='button';stop.onclick=()=>{if(active(this.job))g.programs.stop(this.job);this.refresh();os.refresh();};this.stop=stop;
   body.append(panel,stop,this.status);this.refresh();
  },
  refresh(){if(!this.ui)return;this.ui.update(this.job);this.stop.disabled=!active(this.job);if(this.job)this.status.textContent=this.job.status+(this.job.result?.error?' · '+this.job.result.error:'');},
  canClose(){if(active(this.job)){this.status.textContent='Stop the run or minimize this window.';return false;}return true;}
 };
 wm.define(app);wm.open(id);return {ok:true};
}
