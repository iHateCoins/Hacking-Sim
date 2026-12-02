import {el} from './wm.js';
import {listExecutables,readExecutable,startExecutable} from './program-package.js';
const btn=(text,fn)=>{const b=el('button','btn',text);b.type='button';b.onclick=fn;return b;};
const row=(...children)=>{const n=el('div','toolbar');n.append(...children);return n;};
const field=(label,type='text')=>{const n=el('input','field');n.type=type;n.setAttribute('aria-label',label);n.autocomplete='off';return n;};
export function makeProgramManager(os,glyph){
 return {
  id:'programs',title:'Program Manager',glyph,size:[660,560],
  mount(body){
   body.classList.add('app');this.files=el('select','field');this.files.setAttribute('aria-label','Packaged applications');
   this.path=field('Virtual executable path');this.path.placeholder='~/Applications/My App.gex';
   this.form=el('div','card');this.list=el('div','list cards');this.foot=el('div','foot dim','Build an application in Developer Studio, then launch it here.');
   this.console=el('pre','studio-console','Select a process to view its output.');
   this.files.onchange=()=>{this.path.value=this.files.value;this.openPackage();};
   body.append(row(this.files,btn('Refresh',()=>{this.fileKey=null;this.refresh();})),row(this.path,btn('Open app',()=>this.openPackage())),this.form,this.list,this.console,this.foot);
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
  openPackage(){
   const r=readExecutable(os.g,this.path.value.trim());this.form.replaceChildren();this.loaded=null;
   if(!r.ok){this.foot.textContent=r.error;return;}
   this.loaded=r;this.form.append(el('div','card-title',r.name));
   const fields=new Map();
   for(const x of r.program.inputs||[]){
    const label=el('label','desc',x.name+' ('+x.type+')');
    const n=x.type==='boolean'?el('select','field'):field('Launch '+x.name,x.type==='number'?'number':'text');
    if(x.type==='boolean'){n.setAttribute('aria-label','Launch '+x.name);for(const v of ['true','false']){const o=el('option','',v);o.value=v;n.append(o);}}
    n.value=String(x.default);fields.set(x.name,n);label.append(n);this.form.append(label);
   }
   this.form.append(btn('Launch',()=>{
    const values=Object.fromEntries((r.program.inputs||[]).map(x=>{const raw=fields.get(x.name).value;return [x.name,x.type==='number'?(raw.trim()===''?null:Number(raw)):x.type==='boolean'?raw==='true':raw];}));
    const start=startExecutable(os.g,r.path,values,r.text);
    this.foot.textContent=start.ok?'Started '+start.job.id:start.error;
    if(start.ok){this.selected=start.job;this.liveUpdate();os.refresh();}
   }));
   this.foot.textContent='Ready to launch '+r.name+'.';
  },
  liveUpdate(){
   if(!this.list||!os.g)return;
   const runtime=os.g.programs,jobs=runtime.list(),key=JSON.stringify(jobs.map(j=>[j.id,j.status,j.steps]));
   if(key!==this.jobKey){
    this.jobKey=key;this.list.replaceChildren(el('div','section','Active programs and recent results'));
    if(!jobs.length)this.list.append(el('div','dim','No program runs yet.'));
    for(const j of jobs){
     const c=el('div','card');c.append(el('div','card-title',j.label),el('div','desc',j.id+' · '+j.status+' · '+j.steps+' steps'));
     const controls=row(btn('View output',()=>{this.selected=j;this.outputKey=null;this.liveUpdate();}));
     if(j.status==='running'||j.status==='paused'){
      controls.append(btn(j.status==='paused'?'Resume':'Pause',()=>{if(j.status==='paused')runtime.resume(j);else runtime.pause(j);this.liveUpdate();os.refresh();}),btn('Stop',()=>{runtime.stop(j);this.liveUpdate();os.refresh();}));
     }
     c.append(controls);this.list.append(c);
    }
   }
   if(this.selected&&!jobs.includes(this.selected)){this.selected=null;this.console.textContent='Result no longer retained.';}
   const j=this.selected;if(!j)return;
   const outKey=j.id+'|'+j.status+'|'+j.steps+'|'+j.path;if(outKey===this.outputKey)return;this.outputKey=outKey;
   const output=j.result?.output||j.inspect?.()?.output||[];
   this.console.textContent=j.label+' · '+j.status+'\n'+(j.result?.error||'')+'\n'+output.join('\n').slice(-16000);
  }
 };
}
