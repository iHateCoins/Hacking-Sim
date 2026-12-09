// Visual project editor. Uses existing local virtual filesystem permissions.
import {el} from './wm.js';
import {newInterface,renderProgramInterface,UI_LIMIT} from './program-interface.js';
import {EXAMPLES,exampleProject} from './program-examples.js';
import {SYSTEM_INSTRUCTIONS,SYSTEM_GROUPS} from './program-library.js';
import {compileGLS} from './gls-compiler.js';
import {METHOD_LESSONS,lessonProject,methodErrorHint} from './method-lessons.js';
import {glsReference,madReference} from './gls-library.js';
import {exportGLS,readGLSProject,writeGLSProject} from './gls-export.js';
import {packageProgram,readExecutable,parseRequirements} from './program-package.js';
import {localFileSession,readSessionNode,createSessionNode,writeSessionFile} from './file-access.js';
import {newProgram,instruction,condition,literal,variable,expression,comparisons,operations,operationOperands,parseProgram,serializeProgram,importFunctions,LIMITS} from './visual-program.js';
const row=(cls,...children)=>{const n=el('div',cls);n.append(...children);return n;};
function button(text,fn){const b=el('button','btn',text);b.type='button';b.onclick=fn;return b;}
function select(options,value,change,label,groups=null){
 const s=el('select','field');s.setAttribute('aria-label',label);
 const parents=new Map();
 for(const [v,t] of options){const o=el('option','',t);o.value=v;const group=groups&&Object.keys(groups).find(k=>groups[k].includes(v));if(group){if(!parents.has(group)){const node=el('optgroup');node.label=group;parents.set(group,node);s.append(node);}parents.get(group).append(o);}else s.append(o);}
 s.value=value;s.onchange=()=>change(s.value);return s;
}
function input(value,change,label,type='text'){
 const n=el('input','field');n.type=type;n.value=String(value??'');n.setAttribute('aria-label',label);n.autocomplete='off';n.spellcheck=false;
 n.oninput=()=>change(n.value);return n;
}
const names={set:'Set variable',display:'Display value',input:'Ask for text input',if:'If / Then',repeat:'Repeat a number of times',while:'While condition is true',each:'For each list item',call:'Call function',return:'Return value',break:'Break loop',continue:'Continue loop',system:'Prestige OS instruction',wait:'Wait (game minutes)',try:'Try / On error',raise:'Raise error'};
const kindOf=e=>e.kind!=='literal'?e.kind:e.value===null?'null':typeof e.value;
const operandCount=op=>operationOperands[op].length;
const expressionGroups={'Arithmetic':['plus','add','sub','mul','div','mod','round','sum','min','max','mean'],'Text':['concat','trim','lower','upper','split','join','slice','replace','toText','toNumber','encodeJson','decodeJson'],'Collections':['append','get','length','with','keys','remove','merge','sort','reverse','unique','typeOf','getOr','findIndex','sortBy','pluck','filterBy','countBy']};
// Highlight with text nodes only, never interpret source as markup.
function paintGLS(target,source){
 target.replaceChildren();if(source.length>24000){target.textContent=source+'\n';return;}
 const re=/(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\\n])*"?|\b(?:if|then|else|elseif|end|while|for|in|repeat|function|return|break|continue|try|catch|raise|wait|print|true|false|null|and|or|not|import|input)\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g;
 const fragment=document.createDocumentFragment();let at=0;
 for(const match of source.matchAll(re)){
  if(match.index>at)fragment.append(document.createTextNode(source.slice(at,match.index)));
  const token=match[0],kind=token.startsWith('//')||token.startsWith('#')?'comment':token.startsWith('"')?'string':/^\d/.test(token)?'number':'keyword';
  fragment.append(el('span','gls-'+kind,token));at=match.index+token.length;
 }
 fragment.append(document.createTextNode(source.slice(at)+'\n'));target.append(fragment);
}
const instructionGroups={'Values and system':['set','display','input','system'],'Control flow':['if','repeat','while','each','break','continue','wait'],'Functions and errors':['call','return','try','raise']};
export function makeDeveloperStudio(os,glyph){
 return {
  id:'developer',title:'MAD Studio',glyph,size:[780,650],resourceKind:'developer',
  mount(body){
   body.classList.add('app','studio');this.program=newProgram();this.project='Untitled';this.resetText();this.loaded=null;this.dirty=false;this.collapsed=new WeakSet();this.job=null;this.breakpoints=new WeakSet();this.launchValues=new WeakMap();
   this.projectName=input(this.project,v=>{this.project=v;this.changed();},'Project name');
   this.projects=select([],'',()=>{},'Saved visual or Method projects');this.projects.onchange=()=>{};
   this.examples=select([['','Example projects'],...Object.entries(EXAMPLES)],'',()=>{},'Example projects');
   this.lessons=select([['','Method lessons'],...METHOD_LESSONS.map(l=>[l.id,l.title])],'',()=>{},'Method lessons');
   this.status=el('div','foot dim','Create a project to build and run Prestige OS software.');
   this.editor=el('div','studio-editor');this.console=el('pre','studio-console','Run a logic test to see output and variables.');
   this.head=el('div','studio-head');
   this.tabStates=new Map([[1,null]]);this.tabId=1;this.tabSeq=1;this.tabBar=el('div','studio-row studio-tabs');
   this.modeButton=button('Text mode',()=>this.switchMode());
   this.runButton=button('Run test',()=>this.run());this.pauseButton=button('Pause',()=>this.togglePause());this.stopButton=button('Stop',()=>this.stop());
   this.debugButton=button('Debug',()=>this.run(true));this.stepButton=button('Step',()=>this.step());
   this.pauseButton.disabled=this.stopButton.disabled=this.stepButton.disabled=true;
   this.head.append(row('studio-row',this.projectName,button('New',()=>this.fresh()),button('Save',()=>this.save()),button('Save library',()=>this.save(true)),button('Build app',()=>this.buildApp()),button('Build with dependencies',()=>this.buildApp(false,true)),button('Rebuild app',()=>this.buildApp(true)),this.runButton,this.debugButton,this.pauseButton,this.stepButton,this.stopButton,this.modeButton),
    row('studio-row',this.projects,button('Open project',()=>this.load()),button('Import functions',()=>this.importProjectFunctions())),row('studio-row',this.examples,button('Load example',()=>this.loadExample()),button('Method reference',()=>this.showReference(glsReference())),button('MAD guide',()=>this.showReference(madReference())),button('POS Wiki',()=>os.browse?.('help.pos.local/madness'))),el('div','dim','Visual and Method logic • system instructions can modify permitted virtual files'));
   this.promptLabel=el('label','desc','');this.promptField=input('',()=>{},'Program response');this.promptField.maxLength=LIMITS.text;
   const submit=()=>{if(this.job?.status==='input'&&os.g?.programs.respond(this.job,this.promptField.value)){this.promptField.value='';this.liveUpdate();os.refresh();}};
   this.promptField.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit();}};
   this.promptRow=row('studio-row studio-prompt',this.promptLabel,this.promptField,button('Submit response',submit));this.promptRow.hidden=true;
   this.reference=el('pre','studio-reference');this.reference.hidden=true;this.reference.setAttribute('aria-label','Method reference');
   this.head.append(row('studio-row',this.lessons,button('Open lesson',()=>this.openLesson(this.lessons.value)),button('Lesson guide',()=>os.browse?.('help.pos.local/lessons')),button('Error help',()=>os.browse?.('help.pos.local/method-errors'))));
   body.append(this.head,this.tabBar,this.reference,this.editor,this.console,this.promptRow,this.status);this.render();this.refresh();
  },
  showReference(text){if(!this.reference.hidden&&this.reference.textContent===text){this.reference.hidden=true;return;}this.reference.textContent=text;this.reference.hidden=false;},
  resetText(){this.mode='visual';this.textSource='';this.textSignature=null;this.sourceLocations=null;this.runLocations=null;this.textBreakpoints=new Set();},
  tabState(){const keys=['program','project','loaded','dirty','collapsed','breakpoints','launchValues','mode','textSource','textSignature','sourceLocations','textBreakpoints','runLocations'];return {...Object.fromEntries(keys.map(k=>[k,this[k]])),consoleText:this.console.textContent};},
  renderTabs(){
   if(!this.tabBar)return;this.tabBar.replaceChildren();
   for(const [id,state] of this.tabStates){const active=id===this.tabId,name=active?this.project:state.project,dirty=active?this.dirty:state.dirty;
    const b=button((name||'Untitled')+(dirty?' *':''),()=>this.selectTab(id));b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label','Project tab '+id);b.disabled=this.running();this.tabBar.append(b);}
   const add=button('+ Tab',()=>this.newTab()),close=button('Close tab',()=>this.closeTab());add.disabled=this.running()||this.tabStates.size>=8;close.disabled=this.running();this.tabBar.append(add,close);
  },
  restoreTab(id){
   const state=this.tabStates.get(id);this.tabId=id;const {consoleText,...fields}=state;Object.assign(this,fields);this.job=null;this.lastRunKey='';this.projectName.value=this.project;this.console.textContent=consoleText;this.promptRow.hidden=true;
   this.runButton.disabled=this.debugButton.disabled=this.modeButton.disabled=false;this.pauseButton.disabled=this.stopButton.disabled=this.stepButton.disabled=true;this.pauseButton.textContent='Pause';this.render();this.status.textContent=this.dirty?'Unsaved changes':'Project tab opened.';
  },
  selectTab(id){if(this.running()||id===this.tabId||!this.tabStates.has(id))return;this.tabStates.set(this.tabId,this.tabState());this.restoreTab(id);},
  newTab(){
   if(this.running()||this.tabStates.size>=8)return;
   this.tabStates.set(this.tabId,this.tabState());this.tabId=++this.tabSeq;this.tabStates.set(this.tabId,null);
   this.program=newProgram();this.project='Untitled';this.loaded=null;this.dirty=false;this.collapsed=new WeakSet();this.breakpoints=new WeakSet();this.launchValues=new WeakMap();this.job=null;this.resetText();this.projectName.value=this.project;this.console.textContent='';this.render();this.status.textContent='New project tab.';
  },
  closeTab(){
   if(this.running())return;
   if(this.tabStates.size===1){this.fresh();return;}
   if(this.dirty&&!window.confirm('Discard unsaved changes in this tab?'))return;
   this.tabStates.delete(this.tabId);this.restoreTab([...this.tabStates.keys()].at(-1));
  },
  changed(){this.dirty=true;this.status.textContent='Unsaved changes';this.renderTabs();},
  refresh(){
   if(!this.projects||!os.g)return;
   this.liveUpdate();
   const s=localFileSession(os.g),folder=readSessionNode(os.g,s,s.cwd+'/Projects');
   const paths=folder?.t==='d'?Object.keys(folder.c).filter(k=>/\.(mad|meth|mlib)$/.test(k)&&readSessionNode(os.g,s,s.cwd+'/Projects/'+k)?.t==='f').sort():[];
   const key=JSON.stringify(paths);if(key===this.projectKey)return;this.projectKey=key;
   const old=this.projects.value;this.projects.replaceChildren();
   const first=el('option','','Saved projects');first.value='';this.projects.append(first);
   for(const p of paths){const o=el('option','',p);o.value=p;this.projects.append(o);}
   this.projects.value=paths.includes(old)?old:'';
  },
  canClose(){if(this.running()){this.status.textContent='Stop the program or minimize this window.';return false;}return !(this.dirty||[...this.tabStates.entries()].some(([id,state])=>id!==this.tabId&&state?.dirty))||window.confirm('Close MAD Studio? Unsaved drafts stay in this window until logout.');},
  fresh(){
   if(this.running()){this.status.textContent='Stop the running program first.';return;}
   if(this.dirty&&!window.confirm('Discard unsaved changes?'))return;
   this.program=newProgram();this.resetText();this.project='Untitled';this.projectName.value=this.project;this.loaded=null;this.dirty=false;this.collapsed=new WeakSet();this.job=null;this.breakpoints=new WeakSet();this.launchValues=new WeakMap();this.console.textContent='';this.render();this.status.textContent='New project.';
  },
  loadExample(){
   if(this.running()){this.status.textContent='Stop the running program first.';return;}
   const example=exampleProject(this.examples.value);if(!example){this.status.textContent='Choose an example project.';return;}
   if(this.dirty&&!window.confirm('Discard unsaved changes?'))return;
   this.program=example.program;this.resetText();this.project=example.name;this.projectName.value=this.project;this.loaded=null;this.dirty=true;this.collapsed=new WeakSet();this.job=null;this.breakpoints=new WeakSet();this.launchValues=new WeakMap();this.console.textContent='';this.render();
   this.status.textContent='Example loaded as an editable unsaved project. Run a test, change blocks or build an app.';
  },
  openLesson(id){
   if(this.running()){this.status.textContent='Stop the running program first.';return false;}
   const draft=lessonProject(id);if(!draft){this.status.textContent='Choose a Method lesson.';return false;}
   if(this.tabStates.size>=8){this.status.textContent='Close a project tab before opening a lesson.';return false;}
   const compiled=compileGLS(draft.source,draft.metadata);
   if(!compiled.ok){this.status.textContent=compiled.error;return false;}
   this.newTab();this.program=compiled.program;this.project=draft.name;this.projectName.value=this.project;
   this.mode='text';this.textSource=draft.source;this.sourceLocations=compiled.locations;this.textSignature=this.signature(exportGLS(this.program));this.dirty=true;
   this.render();this.status.textContent='Lesson opened as an editable unsaved tab. Run a test or save a copy.';return true;
  },
  libraryOptions(rootName=null){const g=os.g,s=localFileSession(g);return {rootName,loadLibrary:name=>{const n=readSessionNode(g,s,s.cwd+'/Projects/'+name);return n?.t==='f'&&!n.x?n.c:null;}};},
  save(asLibrary=false){
   const g=os.g;if(!g||this.running()||!this.applyText())return;
   const name=this.project.trim();
   if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}$/.test(name)){this.status.textContent='Use 1–48 letters, numbers, spaces, underscores or hyphens.';return;}
   const library=asLibrary||this.loaded?.path.endsWith('.mlib'),textMode=library||this.mode==='text'||/\.(meth)$/.test(this.loaded?.path||'');
    const ext=library?'.mlib':textMode?'.meth':'.mad';
   if(library&&(this.program.body.length||this.program.inputs.length||this.program.interface)){this.status.textContent='A library contains only imports and functions (no main instructions, inputs or GUI).';return;}
   let serialized;
   if(textMode){const canonical=exportGLS(this.program);if(!canonical.ok){this.status.textContent=canonical.error;return;}
    const source=this.mode==='text'||this.textSignature===this.signature(canonical)?this.textSource:canonical.source;
    serialized=library?{ok:true,text:source}:writeGLSProject(source,canonical.metadata,this.libraryOptions(name+ext));
    if(library){const valid=compileGLS(source,{},this.libraryOptions(name+ext));if(!valid.ok){this.status.textContent='Line '+valid.line+': '+valid.error;return;}}
   }else serialized=serializeProgram(this.program);
   if(!serialized.ok){this.status.textContent=serialized.error;return;}
   const s=localFileSession(g),folder=s.cwd+'/Projects',path=folder+'/'+name+ext;
   if(!readSessionNode(g,s,folder)){const r=createSessionNode(g,s,folder,'d');if(!r.ok){this.status.textContent=r.err;return;}}
   const existing=readSessionNode(g,s,path);
   if(existing){
    if(!this.loaded||this.loaded.path!==path||this.loaded.node!==existing||this.loaded.text!==existing.c){this.status.textContent='Project already exists or changed externally. Open it again or choose a new name.';return;}
    if(!writeSessionFile(g,s,path,existing,serialized.text)){this.status.textContent='Project could not be written.';return;}
   }else{
    if(this.loaded?.path===path){this.status.textContent='Project was deleted. Choose a new name to save a copy.';return;}
    const r=createSessionNode(g,s,path,'f',serialized.text);if(!r.ok){this.status.textContent=r.err;return;}
   }
   this.loaded={path,node:readSessionNode(g,s,path),text:serialized.text};this.dirty=false;this.project=name;this.projectName.value=name;this.refresh();this.projects.value=name+ext;this.status.textContent='Saved to ~/Projects/'+name+ext;this.renderTabs();
   g.save();
  },
  buildApp(rebuild=false,configure=false){
   if(this.running()||!os.g||!this.applyText())return;
   const name=this.project.trim();let expected=null;
   if(rebuild){
    if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}$/.test(name)){this.status.textContent='Invalid project name.';return;}
    expected=readExecutable(os.g,'~/Applications/'+name+'.pex');
    if(!expected.ok){this.status.textContent=expected.error;return;}
    if(!window.confirm('Replace '+name+'.pex revision '+expected.revision+' with a new build? Future scheduled launches use the new version. Running copies are unchanged.'))return;
   }
   let options={};
   if(configure){const text=window.prompt('Required installed applications: Name@minimum revision, Name@minimum revision (leave empty for none).','');if(text===null)return;const parsed=parseRequirements(text);if(!parsed.ok){this.status.textContent=parsed.error;return;}options={requires:parsed.requires};}
   const r=packageProgram(os.g,this.program,name,expected,options);
   this.status.textContent=r.ok?'Built '+r.path+' (revision '+r.revision+') — open Program Manager or use run in Terminal.':r.error;
   if(r.ok){os.g.save();os.refresh();}
  },
  load(){
   if(this.running()){this.status.textContent='Stop the running program first.';return;}
   const g=os.g,name=this.projects.value;if(!g||!name)return;
   if(this.dirty&&!window.confirm('Discard unsaved changes?'))return;
   const s=localFileSession(g),path=s.cwd+'/Projects/'+name,n=readSessionNode(g,s,path);
   if(!n||n.t!=='f'||n.x){this.status.textContent='Project unavailable.';return;}
   const isText=/\.(meth|mlib)$/.test(name),r=isText?readGLSProject(n.c,this.libraryOptions(name)):parseProgram(n.c);if(!r.ok){this.status.textContent=r.error;return;}
   this.program=r.program;this.program.functions??=[];this.program.inputs??=[];this.resetText();if(isText){this.mode='text';this.textSource=r.source;this.textSignature=this.signature(exportGLS(this.program));this.sourceLocations=r.locations;}this.project=name.replace(/\.(mad|meth|mlib)$/,'');this.projectName.value=this.project;this.loaded={path,node:n,text:n.c};this.dirty=false;this.collapsed=new WeakSet();this.job=null;this.breakpoints=new WeakSet();this.launchValues=new WeakMap();this.console.textContent='';this.render();this.status.textContent='Opened '+name;
  },
  importProjectFunctions(){
   if(this.running()||!os.g)return;
   if(this.mode==='text'){this.status.textContent='Switch to visual mode to import project functions.';return;}
   const name=this.projects.value;if(!name){this.status.textContent='Select a saved project to import functions from.';return;}
   const g=os.g,s=localFileSession(g),n=readSessionNode(g,s,s.cwd+'/Projects/'+name);
   const source=n?.t==='f'&&!n.x?(/\.(meth|mlib)$/.test(name)?readGLSProject(n.c,this.libraryOptions(name)):parseProgram(n.c)):{ok:false,error:'Source project unavailable.'};
   if(!source.ok){this.status.textContent=source.error;return;}
   const r=importFunctions(this.program,source.program);if(!r.ok){this.status.textContent=r.error;return;}
   this.program.functions=r.functions;this.rerender();this.status.textContent='Imported '+r.added+' function(s) from '+name+'. Copies are independent of source.';
  },
  running(){return !!this.job&&['running','paused','waiting','input'].includes(this.job.status);},
  run(debug=false){
   if(!os.g||os.g.s.busted||this.running()||!this.applyText())return;
   const inputs=Object.fromEntries(this.program.inputs.map(x=>[x.name,this.launchValues.has(x)?this.launchValues.get(x):x.default]));
   const r=os.g.programs.start(this.program,this.project,{inputs,breakpoints:this.breakpointPaths(),debug,interactive:true});
   if(!r.ok){this.status.textContent=r.error+' — '+methodErrorHint(r.error);return;}
   this.job=r.job;this.runLocations=this.mode==='text'?this.sourceLocations:null;this.lastRunKey='';this.liveUpdate();os.refresh();
  },
  togglePause(){
   if(!this.running()||!os.g)return;
   if(this.job.status==='paused')os.g.programs.resume(this.job);else os.g.programs.pause(this.job);
   this.liveUpdate();os.refresh();
  },
  step(){if(this.job?.status!=='paused'||!os.g)return;os.g.programs.step(this.job);this.liveUpdate();os.refresh();},
  stop(){
   if(!this.running()||!os.g)return;
   os.g.programs.stop(this.job);this.liveUpdate();os.refresh();
  },
  liveUpdate(){
   if(!this.job||!this.runButton)return;
   const j=this.job,key=j.status+'|'+j.path+'|'+j.steps+'|'+j.workRemaining+'|'+j.ram;
   if(this.lastRunKey===key)return;this.lastRunKey=key;
   const running=this.running();this.runButton.disabled=this.debugButton.disabled=running;this.pauseButton.disabled=!running||j.status==='input';this.stopButton.disabled=!running;this.modeButton.disabled=running;this.promptRow.hidden=j.status!=='input';if(j.status==='input')this.promptLabel.textContent=j.inputPrompt;this.stepButton.disabled=j.status!=='paused'||j.remainingWait!==null;
   this.lockEditor(running);this.renderTabs();
   for(const block of this.editor.querySelectorAll('[data-source]'))block.classList.toggle('studio-current',running&&block.dataset.source===j.source);
   this.pauseButton.textContent=j.status==='paused'?'Resume':'Pause';
   if(running){
    const snap=j.inspect?.(),frames=(snap?.frames||[]).map(frame=>frame.name+'\n'+Object.entries(frame.variables).map(([k,v])=>k+' = '+JSON.stringify(v)).join('\n')).join('\n\n');
    this.console.textContent=(j.status==='paused'?'Paused: '+j.pauseReason:j.status==='input'?'Waiting for input: '+j.inputPrompt:j.status==='waiting'?'Waiting until game minute '+Math.ceil(j.wakeAt):j.workRemaining!==null?'Working: '+j.workRemaining.toFixed(1)+' '+j.workKind.toUpperCase()+' work seconds remaining':'Running')+' • '+j.steps+' evaluation steps • '+j.ram.toFixed(2)+' GB RAM\nNext: '+this.locationText(j.path)+'\n\nOutput\n'+(snap?.output||[]).join('\n').slice(-8000)+'\n\nLive variables\n'+frames.slice(0,12000)+'\n\nRecent execution checkpoints\n'+this.historyText(j);
    this.status.textContent='Program '+j.status+' — minimize to use other apps.';return;
   }
   const r=j.result;
   this.console.textContent=(j.status==='stopped'?'Stopped':r?.ok?'Finished':'Error: '+this.locationText(r?.error?.split(':')[0]||j.path)+' · '+(r?.error||'Unknown error'))+' • '+(r?.steps||0)+' evaluation steps\n'+(r?.output||[]).join('\n')+'\n\nVariables\n'+Object.entries(r?.variables||{}).map(([k,v])=>k+' = '+JSON.stringify(v)).join('\n')+'\n\nRecent execution checkpoints\n'+this.historyText(j);
   this.status.textContent=j.status==='stopped'?'Program stopped. Completed file operations are retained.':r?.ok?'Program completed.':'Correct the error path and retry. '+methodErrorHint(r?.error);
   os.g?.save();
  },
  locationText(path){let key=String(path).replace(/\.iteration \d+/g,'.loop'),loc;while(key&&!loc){loc=this.runLocations?.[key];const dot=key.lastIndexOf('.');if(dot<0)break;key=key.slice(0,dot);}return loc?(loc.file?loc.file+' ':'')+'Line '+loc.line+' · '+path:path;},
  historyText(j){return (j.history||[]).map(x=>x.steps+' · '+this.locationText(x.path)+' · '+x.phase).join('\n');},
  lockEditor(lock){
   for(const e of [this.projectName,...this.editor.querySelectorAll('input,select,button,textarea')]){
    if(lock&&!e.disabled){e.disabled=true;e.dataset.runLocked='1';}
    else if(!lock&&e.dataset.runLocked){e.disabled=false;delete e.dataset.runLocked;}
   }
  },
  breakpointPaths(){
   if(this.mode==='text')return Object.entries(this.sourceLocations||{}).filter(([,loc])=>!loc.file&&this.textBreakpoints.has(loc.line)).map(([path])=>path);
   const paths=[];
   const walk=(body,path)=>body.forEach((s,i)=>{
    const here=path+'.'+(i+1);if(this.breakpoints.has(s))paths.push(here);
    if(s.kind==='if'){s.branches.forEach((b,j)=>walk(b.body,here+'.branch '+(j+1)));if(s.otherwise!==null)walk(s.otherwise,here+'.else');}
    if(['repeat','while','each'].includes(s.kind))walk(s.body,here+'.loop');
    if(s.kind==='try'){walk(s.body,here+'.try');walk(s.recover,here+'.recover');}
   });
   walk(this.program.body,'Program');for(const fn of this.program.functions)walk(fn.body,'Function '+fn.name);return paths;
  },
  renderInputs(){
   const out=el('section','studio-functions studio-inputs');
   out.append(el('div','studio-start','Program inputs'),el('div','dim','Define inputs once. Change launch values without editing or saving the source. Inputs become variables when the program starts.'));
   const types=[['string','Text'],['number','Number'],['boolean','True / false']];
   const scalarField=(type,value,change,label)=>type==='boolean'?select([['true','True'],['false','False']],String(value),v=>change(v==='true'),label):input(value,v=>change(type==='number'?(v.trim()===''?null:Number(v)):v),label,type==='number'?'number':'text');
   this.program.inputs.forEach((x,i)=>{
    const block=el('div','studio-block studio-input');
    block.append(row('studio-row',input(x.name,v=>{x.name=v;this.changed();},'Input name'),select(types,x.type,v=>{x.type=v;x.default=v==='number'?0:v==='boolean'?true:'';this.launchValues.delete(x);this.rerender();},'Input type'),button('Remove input',()=>{this.program.inputs.splice(i,1);this.rerender();})),
     row('studio-row',el('span','','Default'),scalarField(x.type,x.default,v=>{x.default=v;this.changed();},'Input default')),
     row('studio-row',el('span','','Launch value'),scalarField(x.type,this.launchValues.has(x)?this.launchValues.get(x):x.default,v=>this.launchValues.set(x,v),'Launch value'),button('Use default',()=>{this.launchValues.delete(x);this.render();})));
    out.append(block);
   });
   if(this.program.inputs.length<LIMITS.parameters)out.append(button('+ Input',()=>{let n=this.program.inputs.length+1;while(this.program.inputs.some(x=>x.name==='input'+n))n++;this.program.inputs.push({name:'input'+n,type:'string',default:''});this.rerender();}));
   return out;
  },
  signature(converted){return converted.ok?JSON.stringify([converted.source,converted.metadata]):null;},
  applyText(){
   if(this.mode!=='text')return true;
   const metadata={inputs:this.program.inputs||[]};if(Object.hasOwn(this.program,'interface'))metadata.interface=this.program.interface;
   const c=compileGLS(this.textSource,metadata,this.libraryOptions(this.loaded?.path.endsWith('.mlib')?this.project.trim()+'.mlib':null));
   if(!c.ok){this.status.textContent='Line '+c.line+', column '+c.column+': '+c.error+' — '+methodErrorHint(c.error);return false;}
   const next=exportGLS(c.program),old=exportGLS(this.program);
   if(this.signature(next)!==this.signature(old)){
    const launch=new Map(this.program.inputs.map(x=>[x.name,{type:x.type,value:this.launchValues.get(x),has:this.launchValues.has(x)}]));
    this.program=c.program;this.breakpoints=new WeakSet();this.collapsed=new WeakSet();this.launchValues=new WeakMap();
    for(const x of this.program.inputs){const prior=launch.get(x.name);if(prior?.has&&prior.type===x.type)this.launchValues.set(x,prior.value);}
   }
   this.sourceLocations=c.locations;this.textSignature=this.signature(next);return true;
  },
  switchMode(){
   if(this.running())return;
   if(this.mode==='text'){if(!this.applyText())return;this.mode='visual';}
   else{
    const converted=exportGLS(this.program);if(!converted.ok){this.status.textContent=converted.error;return;}
    const signature=this.signature(converted);
    if(signature!==this.textSignature){this.textSource=converted.source;this.textBreakpoints.clear();}
    this.textSignature=signature;this.mode='text';
   }
   this.render();this.status.textContent=this.mode==='text'?'Method text mode. Check syntax, run or build when ready.':'Visual mode. Program behavior preserved.';
  },
  rerender(){this.changed();this.render();},
  render(){
   this.renderTabs();this.modeButton.textContent=this.mode==='text'?'Visual mode':'Text mode';
   if(this.mode==='text'){
    const source=el('textarea','field studio-source');source.value=this.textSource;source.spellcheck=false;source.autocapitalize='off';source.setAttribute('aria-label','Method source');source.maxLength=LIMITS.bytes;source.oninput=()=>{this.textSource=source.value;this.textBreakpoints.clear();this.changed();};
    source.wrap='off';const highlight=el('pre','studio-highlight');highlight.setAttribute('aria-hidden','true');
    const gutter=el('pre','studio-gutter');const sync=()=>{gutter.scrollTop=source.scrollTop;highlight.scrollTop=source.scrollTop;highlight.scrollLeft=source.scrollLeft;};const update=()=>{paintGLS(highlight,source.value);gutter.textContent=Array.from({length:source.value.split('\n').length},(_,i)=>(this.textBreakpoints.has(i+1)?'● ':'  ')+(i+1)).join('\n');gutter.scrollTop=source.scrollTop;};
    source.addEventListener('input',()=>{update();sync();});source.addEventListener('scroll',sync);update();
    const code=row('studio-code',gutter,row('studio-source-stack',highlight,source));
    const lineField=input('',()=>{},'Breakpoint line','number');lineField.min='1';
    const toggle=()=>{const n=Number(lineField.value);if(!Number.isSafeInteger(n)||n<1||n>source.value.split('\n').length){this.status.textContent='Choose a valid source line.';return;}if(!this.applyText())return;if(!Object.values(this.sourceLocations||{}).some(loc=>!loc.file&&loc.line===n)){this.status.textContent='Choose an executable source line.';return;}if(this.textBreakpoints.has(n))this.textBreakpoints.delete(n);else this.textBreakpoints.add(n);update();this.status.textContent='Breakpoints: '+([...this.textBreakpoints].sort((a,b)=>a-b).join(', ')||'none');};
    const find=input('',()=>{},'Find source text'),replacement=input('',()=>{},'Replacement source text');
    const findNext=()=>{if(!find.value)return;let at=source.value.indexOf(find.value,source.selectionEnd);if(at<0)at=source.value.indexOf(find.value);if(at>=0){source.focus();source.setSelectionRange(at,at+find.value.length);}else this.status.textContent='No match.';};
    source.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){const start=source.selectionStart,line=source.value.slice(0,start).split('\n').at(-1);const indent=line.match(/^\s*/)[0];e.preventDefault();source.setRangeText('\n'+indent,start,source.selectionEnd,'end');source.dispatchEvent(new Event('input'));}});
    this.editor.replaceChildren(row('studio-row',button('Check syntax',()=>{if(this.applyText())this.status.textContent='Method syntax valid.';}),lineField,button('Toggle line breakpoint',toggle)),row('studio-row',find,button('Find next',findNext),replacement,button('Replace selection',()=>{if(!find.value||source.value.slice(source.selectionStart,source.selectionEnd)!==find.value){findNext();return;}source.setRangeText(replacement.value,source.selectionStart,source.selectionEnd,'end');source.dispatchEvent(new Event('input'));})),el('div','dim','Method • Save creates .meth; Save library creates .mlib from functions. Use import "name.mlib" to link library functions. Visual edits may flatten imported functions into the source.'),code,this.renderInputs());
    this.lockEditor(this.running());return;
   }
   this.editor.replaceChildren(el('div','studio-start','When program starts'),this.renderBody(this.program.body,0),el('div','studio-start','End program'),this.renderFunctions(),this.renderInputs(),this.renderInterface());
   this.lockEditor(this.running());
  },
  renderInterface(){
   const out=el('section','studio-functions');out.append(el('div','studio-start','Interface Designer'));
   if(!this.program.interface){out.append(button('+ Create interface',()=>{this.program.interface=newInterface();this.rerender();}));return out;}
   const items=this.program.interface.components;
   out.append(row('studio-row',el('span','','Layout'),select([['1','Single column'],['2','Two columns']],String(this.program.interface.columns??1),v=>{this.program.interface.columns=Number(v);this.rerender();},'Interface columns')));
   out.append(el('div','dim','Arrange controls from top to bottom. Inputs bind to declared program inputs. Unbound inputs use defaults. Result controls read root variables; function buttons return actionResult. Progress expects 0–100.'));
   items.forEach((c,i)=>{
    const block=el('div','studio-block');
    const move=dir=>{const j=i+dir;if(j>=0&&j<items.length){[items[i],items[j]]=[items[j],items[i]];this.rerender();}};
    const up=button('↑',()=>move(-1)),down=button('↓',()=>move(1));up.disabled=i===0;down.disabled=i===items.length-1;
    block.append(row('studio-row',el('strong','',c.kind),up,down,button('Remove',()=>{items.splice(i,1);this.rerender();})),input(c.text,x=>{c.text=x;this.changed();},'Component label'));
    if(this.program.interface.columns===2)block.append(select([['auto','Automatic width'],['true','Full row'],['false','One column']],Object.hasOwn(c,'wide')?String(c.wide):'auto',v=>{if(v==='auto')delete c.wide;else c.wide=v==='true';this.rerender();},'Component width'));
    if(c.kind==='input')block.append(select([['','Select input'],...this.program.inputs.map(x=>[x.name,x.name])],c.bind,v=>{c.bind=v;this.rerender();},'Bound input'));
    if(c.kind==='button')block.append(select([['','Main program'],...this.program.functions.map(f=>[f.name,f.name])],c.handler||'',v=>{c.handler=v;this.rerender();},'Button action'));
    if(['value','table','progress'].includes(c.kind))block.append(input(c.bind,v=>{c.bind=v;this.changed();},'Result variable'));
    out.append(block);
   });
   if(items.length<UI_LIMIT)out.append(row('studio-row',...['heading','text','input','button','output','value','table','progress'].map(kind=>button('+ '+kind,()=>{
    if(kind==='output'&&items.some(x=>x.kind===kind)||kind==='button'&&items.filter(x=>x.kind===kind).length>=8)return;
    items.push(kind==='input'?{kind,text:'Input',bind:this.program.inputs.find(x=>!items.some(c=>c.bind===x.name))?.name||''}:['value','table','progress'].includes(kind)?{kind,text:({value:'Value',table:'Records',progress:'Progress'})[kind],bind:'actionResult'}:{kind,text:({heading:'Heading',text:'Description',button:'Run',output:'Results'})[kind]});this.rerender();
   }))));
   out.append(button('Remove interface',()=>{delete this.program.interface;this.rerender();}),button('Refresh preview',()=>this.render()));
   const preview=el('div','card');preview.append(el('div','section','Interface preview (not running)'));renderProgramInterface(preview,this.program,{el,preview:true});out.append(preview);
   return out;
  },
  renderFunctions(){
   const out=el('section','studio-functions');out.append(el('div','studio-start','Reusable functions'));
   for(const [i,fn] of this.program.functions.entries()){
    const block=el('section','studio-block studio-function');
    block.append(row('studio-row',el('strong','','Function'),input(fn.name,v=>{fn.name=v;this.changed();},'Function name'),button(this.collapsed.has(fn)?'Expand':'Collapse',()=>{if(this.collapsed.has(fn))this.collapsed.delete(fn);else this.collapsed.add(fn);this.render();}),button('Remove function',()=>{this.program.functions.splice(i,1);this.rerender();})));
    if(!this.collapsed.has(fn)){
     block.append(el('div','dim','Parameters (local variables)'));
     fn.params.forEach((p,j)=>block.append(row('studio-row',input(p,v=>{fn.params[j]=v;this.changed();},'Parameter name'),button('Remove parameter',()=>{fn.params.splice(j,1);this.rerender();}))));
     if(fn.params.length<LIMITS.parameters)block.append(button('+ Parameter',()=>{let n=fn.params.length+1;while(fn.params.includes('arg'+n))n++;fn.params.push('arg'+n);this.rerender();}));
     block.append(this.renderBody(fn.body,0,0,true,'Function '+fn.name));
    }
    out.append(block);
   }
   if(this.program.functions.length<LIMITS.functions)out.append(button('+ Function',()=>{let n=this.program.functions.length+1;while(this.program.functions.some(fn=>fn.name==='function'+n))n++;this.program.functions.push({name:'function'+n,params:[],body:[]});this.rerender();}));
   return out;
  },
  renderBody(body,depth,loop=0,inFunction=false,path='Program'){
   const out=el('div','studio-body');
   body.forEach((s,i)=>{
    const block=el('section','studio-block studio-'+s.kind),here=path+'.'+(i+1);block.dataset.source=here;
    const bp=button(this.breakpoints.has(s)?'●':'○',()=>{if(this.breakpoints.has(s))this.breakpoints.delete(s);else this.breakpoints.add(s);this.render();});bp.title='Toggle breakpoint';bp.setAttribute('aria-label','Toggle breakpoint');bp.setAttribute('aria-pressed',String(this.breakpoints.has(s)));bp.classList.add('studio-breakpoint');
    const up=button('↑',()=>{if(i){[body[i-1],body[i]]=[body[i],body[i-1]];this.rerender();}});up.disabled=i===0;up.title='Move up';
    const down=button('↓',()=>{if(i<body.length-1){[body[i+1],body[i]]=[body[i],body[i+1]];this.rerender();}});down.disabled=i===body.length-1;down.title='Move down';
    const collapse=button(this.collapsed.has(s)?'Expand':'Collapse',()=>{if(this.collapsed.has(s))this.collapsed.delete(s);else this.collapsed.add(s);this.render();});
    const duplicate=button('Duplicate',()=>{if(this.running())return;const copy=JSON.parse(JSON.stringify(s));body.splice(i+1,0,copy);const v=serializeProgram(this.program);if(!v.ok){body.splice(i+1,1);this.status.textContent='Cannot duplicate: '+v.error;return;}this.rerender();});duplicate.title='Duplicate instruction and nested blocks';
    const remove=button('Remove',()=>{body.splice(i,1);this.rerender();});
    block.append(row('studio-row studio-block-head',el('strong','',names[s.kind]),bp,up,down,collapse,duplicate,remove));
    if(!this.collapsed.has(s)){
     if(s.kind==='set')block.append(row('studio-row',el('span','','Set'),input(s.name,v=>{s.name=v;this.changed();},'Variable name'),el('span','','to')),this.renderValue(s.value,v=>{s.value=v;},'Assigned value'));
     if(s.kind==='display')block.append(this.renderValue(s.value,v=>{s.value=v;},'Display value'));
     if(s.kind==='input')block.append(row('studio-row',input(s.name,v=>{s.name=v;this.changed();},'Response variable')),this.renderValue(s.prompt,v=>{s.prompt=v;},'Input prompt'),el('div','dim','Waits for text in MAD Studio. Unattended launches fail at this instruction.'));
     if(s.kind==='wait')block.append(this.renderValue(s.minutes,v=>{s.minutes=v;},'Game minutes'),el('div','dim','Wait without CPU use; memory remains reserved. Maximum 1440 game minutes per wait.'));
     if(s.kind==='try')block.append(el('strong','studio-logic','TRY'),this.renderBody(s.body,depth+2,loop,inFunction,here+'.try'),row('studio-row',el('strong','studio-logic','ON ERROR'),input(s.error,v=>{s.error=v;this.changed();},'Error variable')),el('div','dim','Error record contains message and path. Stop and engine limits cannot be caught.'),this.renderBody(s.recover,depth+2,loop,inFunction,here+'.recover'));
     if(s.kind==='raise')block.append(this.renderValue(s.value,v=>{s.value=v;},'Error message'));
     if(s.kind==='return')block.append(this.renderValue(s.value,v=>{s.value=v;},'Return value'));
     if(s.kind==='repeat')block.append(this.renderValue(s.count,v=>{s.count=v;},'Repeat count'),this.renderBody(s.body,depth+2,loop+1,inFunction,here+'.loop'));
     if(s.kind==='while')block.append(this.renderCondition(s.when,v=>{s.when=v;},depth+2),this.renderBody(s.body,depth+2,loop+1,inFunction,here+'.loop'));
     if(s.kind==='each')block.append(row('studio-row',el('span','','Store each item as'),input(s.name,v=>{s.name=v;this.changed();},'Item variable')),this.renderValue(s.list,v=>{s.list=v;},'List to process'),this.renderBody(s.body,depth+2,loop+1,inFunction,here+'.loop'));
     if(s.kind==='system'){
      const spec=SYSTEM_INSTRUCTIONS[s.op];
      block.append(select(Object.entries(SYSTEM_INSTRUCTIONS).map(([id,x])=>[id,x.label]),s.op,id=>{s.op=id;s.args=SYSTEM_INSTRUCTIONS[id].args.map(([,v])=>literal(v));this.rerender();},'Prestige OS instruction',SYSTEM_GROUPS));
      block.append(el('div','dim',spec.description));
      s.args.forEach((a,j)=>block.append(this.renderValue(a,v=>{s.args[j]=v;},spec.args[j][0])));
      block.append(row('studio-row',el('span','','Store result as'),input(s.into,v=>{s.into=v;this.changed();},'System result variable')),el('div','studio-result-help','Result fields: ok (true/false), value ('+spec.fields+'), error (text or empty). Use Get item or field to access them.'));
     }
     if(s.kind==='call'){
      const defs=this.program.functions||[],options=[...new Set([s.name,...defs.map(fn=>fn.name)])].map(n=>[n,n]);
      block.append(select(options,s.name,n=>{s.name=n;s.args=(defs.find(fn=>fn.name===n)?.params||[]).map(()=>literal(null));this.rerender();},'Function to call'));
      const fn=defs.find(fn=>fn.name===s.name);
      if(fn&&fn.params.length!==s.args.length)block.append(button('Match function parameters',()=>{s.args=fn.params.map((_,i)=>s.args[i]||literal(null));this.rerender();}));
      s.args.forEach((a,j)=>block.append(this.renderValue(a,v=>{s.args[j]=v;},'Argument '+(fn?.params[j]||j+1))));
      block.append(row('studio-row',el('span','','Store returned value as'),input(s.into,v=>{s.into=v;this.changed();},'Return variable')));
     }
     if(s.kind==='if'){
      s.branches.forEach((b,j)=>{
       const branch=el('div','studio-branch');
       branch.append(row('studio-row',el('strong','studio-logic',j?'ELSE IF':'IF'),...(j?[button('Remove branch',()=>{s.branches.splice(j,1);this.rerender();})]:[])),this.renderCondition(b.when,v=>{b.when=v;},depth+2),el('strong','studio-logic','THEN'),this.renderBody(b.body,depth+2,loop,inFunction,here+'.branch '+(j+1)));block.append(branch);
      });
      if(s.branches.length<32)block.append(button('+ Else if',()=>{s.branches.push({when:condition(),body:[]});this.rerender();}));
      if(s.otherwise!==null)block.append(row('studio-row',el('strong','studio-logic','ELSE'),button('Remove else',()=>{s.otherwise=null;this.rerender();})),this.renderBody(s.otherwise,depth+2,loop,inFunction,here+'.else'));
      else block.append(button('+ Else',()=>{s.otherwise=[];this.rerender();}));
     }
    }
    out.append(block);
   });
   const kinds=Object.entries(names).filter(([k])=>(depth+4<=LIMITS.depth||!['if','repeat','while','each','try'].includes(k))&&(loop||!['break','continue'].includes(k))&&(inFunction||k!=='return')&&(k!=='call'||this.program.functions.length));
   const add=select([['','+ Add instruction'],...kinds],'',v=>{if(!v)return;const s=instruction(v);if(v==='call'){const fn=this.program.functions[0];s.name=fn.name;s.args=fn.params.map(()=>literal(null));}body.push(s);this.rerender();},'Add instruction',instructionGroups);
   out.append(add);return out;
  },
  renderValue(e,replace,label,depth=0){
   const kind=kindOf(e),out=el('div','studio-row studio-value');
   const kinds=[['string','Text'],['number','Number'],['boolean','True / false'],['null','Empty value'],['variable','Variable'],['list','List'],['record','Record'],['operation','Calculation / data operation'],['conditionValue','Boolean condition'],...(this.program.functions.length||kind==='functionValue'?[['functionValue','Function result']]:[])];
   out.append(select(depth>=LIMITS.depth-2?kinds.slice(0,5):kinds,kind,k=>{replace(k==='functionValue'?{kind:k,name:this.program.functions[0]?.name||'function1',args:(this.program.functions[0]?.params||[]).map(()=>literal(null))}:k==='conditionValue'?{kind:k,condition:condition()}:['list','record','operation','variable'].includes(k)?expression(k):literal(k==='number'?0:k==='boolean'?true:k==='null'?null:''));this.rerender();},label+' type'));
   if(kind==='variable')out.append(input(e.name,v=>{e.name=v;this.changed();},label+' variable'));
   else if(kind==='boolean')out.append(select([['true','True'],['false','False']],String(e.value),v=>{e.value=v==='true';this.changed();},label));
   else if(kind==='list'){
    const list=el('div','studio-expression');
    e.items.forEach((item,i)=>list.append(this.renderValue(item,v=>{e.items[i]=v;},'List item '+(i+1),depth+1),button('Remove item',()=>{e.items.splice(i,1);this.rerender();})));
    if(e.items.length<LIMITS.collection)list.append(button('+ Item',()=>{e.items.push(literal(''));this.rerender();}));out.append(list);
   }else if(kind==='record'){
    const fields=el('div','studio-expression');
    e.fields.forEach((item,i)=>fields.append(row('studio-row',input(item.key,v=>{item.key=v;this.changed();},'Field name'),button('Remove field',()=>{e.fields.splice(i,1);this.rerender();})),this.renderValue(item.value,v=>{item.value=v;},'Field value',depth+1)));
    if(e.fields.length<LIMITS.collection)fields.append(button('+ Field',()=>{let n=e.fields.length+1;while(e.fields.some(x=>x.key==='field'+n))n++;e.fields.push({key:'field'+n,value:literal('')});this.rerender();}));out.append(fields);
   }else if(kind==='functionValue'){
    const fn=this.program.functions.find(f=>f.name===e.name),opts=[...new Set([e.name,...this.program.functions.map(f=>f.name)])].map(n=>[n,n]);
    const box=el('div','studio-expression');box.append(select(opts,e.name,n=>{e.name=n;e.args=(this.program.functions.find(f=>f.name===n)?.params||[]).map(()=>literal(null));this.rerender();},'Function result'));
    if(fn&&fn.params.length!==e.args.length)box.append(button('Match function parameters',()=>{e.args=fn.params.map((_,i)=>e.args[i]||literal(null));this.rerender();}));
    e.args.forEach((a,i)=>box.append(this.renderValue(a,v=>{e.args[i]=v;},'Argument '+(i+1),depth+1)));out.append(box);
   }else if(kind==='conditionValue')out.append(this.renderCondition(e.condition,v=>{e.condition=v;},depth+1));
   else if(kind==='operation'){
    const ops=el('div','studio-expression');
    ops.append(select(Object.entries(operations),e.op,v=>{e.op=v;e.args=Array.from({length:operandCount(v)},(_,i)=>e.args[i]||literal(0));this.rerender();},'Operation',expressionGroups));
    if(['get','with'].includes(e.op))ops.append(el('div','dim','List positions start at 1. Record keys are text.'));
    e.args.forEach((arg,i)=>ops.append(this.renderValue(arg,v=>{e.args[i]=v;},operationOperands[e.op][i],depth+1)));out.append(ops);
   }else if(kind!=='null')out.append(input(e.value,v=>{e.value=kind==='number'?(v.trim()===''?null:Number(v)):v;this.changed();},label,kind==='number'?'number':'text'));
   return out;
  },
  renderCondition(c,replace,depth){
   const out=el('div','studio-condition');
   const options=[['compare','Compare values'],['all','All conditions (AND)'],['any','Any condition (OR)'],['not','NOT']];
   out.append(select(depth+2<=LIMITS.depth?options:options.slice(0,1),c.kind,k=>{
    replace(k==='compare'?condition():k==='not'?{kind:k,item:condition()}:{kind:k,items:[condition(),condition()]});this.rerender();
   },'Condition type'));
   if(c.kind==='compare')out.append(this.renderValue(c.left,v=>{c.left=v;},'Left value'),select(Object.entries(comparisons),c.op,v=>{c.op=v;this.changed();},'Comparison'),this.renderValue(c.right,v=>{c.right=v;},'Right value'));
   else if(c.kind==='not')out.append(this.renderCondition(c.item,v=>{c.item=v;},depth+1));
   else{
    c.items.forEach((item,i)=>out.append(this.renderCondition(item,v=>{c.items[i]=v;},depth+1),...(c.items.length>2?[button('Remove condition',()=>{c.items.splice(i,1);this.rerender();})]:[])));
    if(c.items.length<32)out.append(button('+ Condition',()=>{c.items.push(condition());this.rerender();}));
   }
   return out;
  }
 };
}
