import {el} from './wm.js';
import {renderProgramInterface} from './program-interface.js';
import {openApplicationWindow,syncApplicationShortcuts} from './program-window.js';
import {appPreferences,appShortcuts,setAppShortcut,savedAppPreferences,removeSavedAppPreferences} from './program-app-settings.js';
import {fmt} from './clock.js';
import {SCHEDULE_MODES} from './program-schedule.js';
import {listExecutables,readExecutable,startExecutable} from './program-package.js';
const btn=(text,fn)=>{const b=el('button','btn',text);b.type='button';b.onclick=fn;return b;};
const row=(...children)=>{const n=el('div','toolbar');n.append(...children);return n;};
const active=j=>!!j&&['running','paused','waiting','input'].includes(j.status);
const field=(label,type='text')=>{const n=el('input','field');n.type=type;n.setAttribute('aria-label',label);n.autocomplete='off';return n;};
export function makeProgramManager(os,glyph){
 return {
  id:'programs',title:'Program Manager',glyph,size:[660,560],
  mount(body){
   body.classList.add('app','program-manager');this.files=el('select','field');this.files.setAttribute('aria-label','Packaged applications');
   this.path=field('Virtual executable path');this.path.placeholder='~/Applications/My App.pex';
   this.form=el('div','card');this.list=el('div','list cards');this.foot=el('div','foot dim','Build an application in MAD Studio, then launch it here.');
   this.console=el('pre','studio-console','Select a process to view its output.');
   this.responseField=field('Program response');this.responseField.maxLength=4096;this.responseLabel=el('div','desc');
   this.responseRow=row(this.responseLabel,this.responseField,btn('Submit response',()=>{const j=this.selected;if(j?.managerLaunch&&os.g.programs.respond(j,this.responseField.value)){this.responseField.value='';this.liveUpdate();os.refresh();}}));this.responseRow.hidden=true;
   this.files.onchange=()=>{this.path.value=this.files.value;this.openPackage();};
   body.append(row(this.files,btn('Refresh',()=>{this.fileKey=null;this.refresh();}),btn('POS Wiki',()=>os.browse?.('help.pos.local/lesson/automation'))),row(this.path,btn('Open app',()=>this.openPackage())),this.form,this.list,this.console,this.responseRow,this.foot);
   this.selected=null;this.loaded=null;
  },
  refresh(){
   if(!os.g)return;
   const files=listExecutables(os.g),key=JSON.stringify(files);
   if(key!==this.fileKey){
    this.fileKey=key;const old=this.files.value;this.files.replaceChildren();
    const empty=el('option','','Select an application');empty.value='';this.files.append(empty);
    for(const f of files){const o=el('option','',f.name);o.value=f.path;this.files.append(o);}
    this.files.value=files.some(f=>f.path===old)?old:'';
   }
   this.liveUpdate();
  },
  openPath(path){this.path.value=path;this.openPackage();},
  openPackage(){
   const r=readExecutable(os.g,this.path.value.trim());
   if(r.ok&&this.loaded?.path===r.path&&this.loaded.text===r.text){this.liveUpdate();return;}
   this.form.replaceChildren();this.loaded=null;this.customUI=null;this.customJob=null;this.pin=null;
   if(!r.ok){this.foot.textContent=r.error;return;}
   this.loaded=r;this.form.append(el('div','card-title',r.name+' · revision '+r.revision));
   if(r.requires?.length)this.form.append(el('div','desc','Requires: '+r.requires.map(d=>d.name+' revision '+d.minRevision+'+').join(', ')));
   const running=()=>os.g.programs.list().find(j=>j.managerAction&&j.packagePath===r.path&&active(j));
   const launch=(values,handler='')=>{if(this.customUI&&running()){this.foot.textContent='This application already has an active manager run.';return;}const start=startExecutable(os.g,r.path,values,r.text,handler,{interactive:true});this.foot.textContent=start.ok?'Started '+start.job.id:start.error;if(start.ok){start.job.managerLaunch=true;this.selected=start.job;if(this.customUI){start.job.managerAction=true;this.customJob=start.job;this.customUI.update(start.job);}this.liveUpdate();os.refresh();}};
   let values;
   if(r.program.interface){this.customUI=renderProgramInterface(this.form,r.program,{el,launch,initial:appPreferences(os.g,r)});values=this.customUI.values;this.customJob=running()||null;if(this.customJob)this.customUI.update(this.customJob);this.form.append(btn('Open application window',()=>{const result=openApplicationWindow(os,r.path,glyph);this.foot.textContent=result.ok?'Application window opened.':result.error;}));}
   else{
   const fields=new Map();
   for(const x of r.program.inputs||[]){
    const label=el('label','desc',x.name+' ('+x.type+')');
    const n=x.type==='boolean'?el('select','field'):field('Launch '+x.name,x.type==='number'?'number':'text');
    if(x.type==='boolean'){n.setAttribute('aria-label','Launch '+x.name);for(const v of ['true','false']){const o=el('option','',v);o.value=v;n.append(o);}}
    n.value=String(x.default);fields.set(x.name,n);label.append(n);this.form.append(label);
   }
   values=()=>Object.fromEntries((r.program.inputs||[]).map(x=>{const raw=fields.get(x.name).value;return [x.name,x.type==='number'?(raw.trim()===''?null:Number(raw)):x.type==='boolean'?raw==='true':raw];}));
   this.form.append(btn('Launch',()=>launch(values())));
   }
   if(r.program.interface){
    const pinned=()=>appShortcuts(os.g).some(x=>x.path===r.path);
    const pin=btn(pinned()?'Remove desktop shortcut':'Pin to desktop',async()=>{
     const game=os.g,result=setAppShortcut(game,r.path,!pinned(),r.text);
     if(!result.ok){this.foot.textContent=result.error;return;}
     syncApplicationShortcuts(os,glyph);pin.textContent=pinned()?'Remove desktop shortcut':'Pin to desktop';this.jobKey=null;this.liveUpdate();
     const saved=await game.save();if(os.g===game)this.foot.textContent=saved?'Desktop shortcuts saved.':'Save failed; shortcut changed for this session.';
    });this.pin=pin;this.form.append(pin);
   }
   const schedule=el('details','card');schedule.append(el('summary','','Schedule application'));
   const mode=el('select','field');mode.setAttribute('aria-label','Schedule mode');
   for(const [v,t] of Object.entries(SCHEDULE_MODES)){const o=el('option','',t);o.value=v;mode.append(o);}
   const delay=field('Schedule delay','number'),interval=field('Schedule interval','number');delay.value='5';interval.value='60';
   const delayRow=row(el('span','','Delay (game minutes)'),delay),intervalRow=row(el('span','','Interval (game minutes)'),interval);
   const visibility=()=>{delayRow.hidden=!['once','repeat'].includes(mode.value);intervalRow.hidden=mode.value!=='repeat';};mode.onchange=visibility;visibility();
   schedule.append(mode,delayRow,intervalRow,el('div','dim','Tasks use this executable path and saved launch inputs. Runs while signed in. Missed intervals are skipped; no overlapping copies of a task.'),
    btn('Add schedule',()=>{const result=os.g.programSchedules.add(r.path,values(),mode.value,Number(delay.value),Number(interval.value),r.text);
     this.foot.textContent=result.ok?'Schedule '+result.schedule.id+' added.':result.error;if(result.ok){os.g.save();this.liveUpdate();}}));
   this.form.append(schedule);
   this.foot.textContent=this.customJob?'Application already running in Program Manager.':'Ready to launch '+r.name+'.';
  },
  liveUpdate(){
   if(!this.list||!os.g)return;
   const runtime=os.g.programs,jobs=runtime.list();
   if(this.pin&&this.loaded)this.pin.textContent=appShortcuts(os.g).some(x=>x.path===this.loaded.path)?'Remove desktop shortcut':'Pin to desktop';
   if(this.customUI&&this.customJob){if(!jobs.includes(this.customJob)){this.customJob=null;this.customUI.update(null);}else this.customUI.update(this.customJob);}
   const schedules=os.g.programSchedules,rows=schedules.rows,key=JSON.stringify([jobs.map(j=>[j.id,j.status,j.steps,j.ram,j.workKind]),rows,appShortcuts(os.g),savedAppPreferences(os.g)]);
   if(key!==this.jobKey){
    this.jobKey=key;this.list.replaceChildren(el('div','section','Active programs and recent results'));
    if(!jobs.length)this.list.append(el('div','dim','No program runs yet.'));
    for(const j of jobs){
     const c=el('div','card');c.append(el('div','card-title',j.label),el('div','desc',j.id+' · '+j.status+' · '+j.steps+' steps · '+(j.ram?j.ram.toFixed(2)+' GB RAM':j.peakRam.toFixed(2)+' GB peak RAM')+(j.packageRevision?' · revision '+j.packageRevision:'')));
     const controls=row(btn('View output',()=>{this.selected=j;this.outputKey=null;this.liveUpdate();}));
     if(j.status==='input')controls.append(el('span','dim',j.managerLaunch?'Select View output to respond.':'Respond in the launching app or terminal'),btn('Stop',()=>{runtime.stop(j);this.liveUpdate();os.refresh();}));
     else if(['running','paused','waiting'].includes(j.status)){
      controls.append(btn(j.status==='paused'?'Resume':'Pause',()=>{if(j.status==='paused')runtime.resume(j);else runtime.pause(j);this.liveUpdate();os.refresh();}),btn('Stop',()=>{runtime.stop(j);this.liveUpdate();os.refresh();}));
     }
     c.append(controls);this.list.append(c);
    }
    this.list.append(el('div','section','Desktop shortcuts'));
    for(const shortcut of appShortcuts(os.g)){
     const card=el('div','card');card.append(el('div','desc',shortcut.path),btn('Remove shortcut',async()=>{const game=os.g,result=setAppShortcut(game,shortcut.path,false);if(!result.ok){this.foot.textContent=result.error;return;}syncApplicationShortcuts(os,glyph);this.jobKey=null;this.liveUpdate();const saved=await game.save();if(os.g===game)this.foot.textContent=saved?'Shortcut removed.':'Save failed; shortcut removed for this session.';}));this.list.append(card);
    }
    this.list.append(el('div','section','Saved application inputs'));
    for(const preference of savedAppPreferences(os.g)){
     const card=el('div','card');card.append(el('div','desc',preference.path+' · revision '+preference.revision),btn('Clear saved inputs',async()=>{
      const game=os.g,result=removeSavedAppPreferences(game,preference.path);if(!result.ok){this.foot.textContent=result.error;return;}
      this.jobKey=null;this.liveUpdate();const saved=await game.save();if(os.g===game)this.foot.textContent=saved?'Saved inputs cleared.':'Save failed; inputs cleared for this session.';
     }));this.list.append(card);
    }
    this.list.append(el('div','section','Scheduled tasks'));
    if(!rows.length)this.list.append(el('div','dim','No scheduled tasks.'));
    for(const r of rows){
     const c=el('div','card');const when=r.next===null?SCHEDULE_MODES[r.mode]:fmt(r.next).long+' '+fmt(r.next).time;
     c.append(el('div','card-title',r.path.split('/').at(-1)),el('div','desc',(r.enabled?'Enabled':'Disabled')+' · '+r.mode+' · '+when+(r.mode==='repeat'?' · every '+r.interval+' min':'')),el('div','desc',r.last+' · '+r.runs+' launches'));
     const toggle=btn(r.enabled?'Disable':'Enable',()=>{if(schedules.setEnabled(r.id,!r.enabled)){os.g.save();this.liveUpdate();}});toggle.disabled=!r.enabled&&r.mode==='once'&&r.last!=='Not run yet';
     c.append(row(toggle,btn('Remove schedule',()=>{schedules.remove(r.id);os.g.save();this.liveUpdate();})));this.list.append(c);
    }
   }
   if(this.selected&&!jobs.includes(this.selected)){this.selected=null;this.console.textContent='Result no longer retained.';}
   const j=this.selected;this.responseRow.hidden=!(j?.managerLaunch&&j.status==='input');if(!this.responseRow.hidden)this.responseLabel.textContent=j.inputPrompt;if(!j)return;
   const outKey=j.id+'|'+j.status+'|'+j.steps+'|'+j.path;if(outKey===this.outputKey)return;this.outputKey=outKey;
   const output=j.result?.output||j.inspect?.()?.output||[];
   const history=(j.history||[]).map(x=>x.steps+' · '+x.path+' · '+x.phase).join('\n');
   this.console.textContent=j.label+' · '+j.status+'\n'+(j.result?.error||'')+'\n'+output.join('\n').slice(-16000)+'\n\nRecent execution checkpoints\n'+history;
  }
 };
}
