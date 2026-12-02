// Visual project editor. Uses existing local virtual filesystem permissions.
import {el} from './wm.js';
import {localFileSession,readSessionNode,createSessionNode,writeSessionFile} from './file-access.js';
import {newProgram,instruction,condition,literal,variable,comparisons,parseProgram,serializeProgram,runProgram,LIMITS} from './visual-program.js';
const row=(cls,...children)=>{const n=el('div',cls);n.append(...children);return n;};
function button(text,fn){const b=el('button','btn',text);b.type='button';b.onclick=fn;return b;}
function select(options,value,change,label){
 const s=el('select','field');s.setAttribute('aria-label',label);
 for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o);}
 s.value=value;s.onchange=()=>change(s.value);return s;
}
function input(value,change,label,type='text'){
 const n=el('input','field');n.type=type;n.value=String(value??'');n.setAttribute('aria-label',label);n.autocomplete='off';n.spellcheck=false;
 n.oninput=()=>change(n.value);return n;
}
const names={set:'Set variable',display:'Display value',if:'If / Then'};
const kindOf=e=>e.kind==='variable'?'variable':e.value===null?'null':typeof e.value;
export function makeDeveloperStudio(os,glyph){
 return {
  id:'developer',title:'Developer Studio',glyph,size:[780,650],resourceKind:'developer',
  mount(body){
   body.classList.add('app','studio');this.program=newProgram();this.project='Untitled';this.loaded=null;this.dirty=false;this.collapsed=new WeakSet();
   this.projectName=input(this.project,v=>{this.project=v;this.changed();},'Project name');
   this.projects=select([],'',()=>{},'Saved visual projects');this.projects.onchange=()=>{};
   this.status=el('div','foot dim','Visual language preview — local logic only.');
   this.editor=el('div','studio-editor');this.console=el('pre','studio-console','Run a logic test to see output and variables.');
   this.head=el('div','studio-head');
   this.head.append(row('studio-row',this.projectName,button('New',()=>this.fresh()),button('Save',()=>this.save()),button('Run test',()=>this.run())),
    row('studio-row',this.projects,button('Open project',()=>this.load())),el('div','dim','Visual logic • no code typing required'));
   body.append(this.head,this.editor,this.console,this.status);this.render();this.refresh();
  },
  changed(){this.dirty=true;this.status.textContent='Unsaved changes';},
  refresh(){
   if(!this.projects||!os.g)return;
   const s=localFileSession(os.g),folder=readSessionNode(os.g,s,s.cwd+'/Projects');
   const paths=folder?.t==='d'?Object.keys(folder.c).filter(k=>k.endsWith('.gvs')&&readSessionNode(os.g,s,s.cwd+'/Projects/'+k)?.t==='f').sort():[];
   const key=JSON.stringify(paths);if(key===this.projectKey)return;this.projectKey=key;
   const old=this.projects.value;this.projects.replaceChildren();
   const first=el('option','','Saved projects');first.value='';this.projects.append(first);
   for(const p of paths){const o=el('option','',p);o.value=p;this.projects.append(o);}
   this.projects.value=paths.includes(old)?old:'';
  },
  canClose(){return !this.dirty||window.confirm('Close Developer Studio? Unsaved draft stays in this window until logout.');},
  fresh(){
   if(this.dirty&&!window.confirm('Discard unsaved changes?'))return;
   this.program=newProgram();this.project='Untitled';this.projectName.value=this.project;this.loaded=null;this.dirty=false;this.collapsed=new WeakSet();this.console.textContent='';this.render();this.status.textContent='New project.';
  },
  save(){
   const g=os.g;if(!g)return;
   const name=this.project.trim();
   if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}$/.test(name)){this.status.textContent='Use 1–48 letters, numbers, spaces, underscores or hyphens.';return;}
   const serialized=serializeProgram(this.program);if(!serialized.ok){this.status.textContent=serialized.error;return;}
   const s=localFileSession(g),folder=s.cwd+'/Projects',path=folder+'/'+name+'.gvs';
   if(!readSessionNode(g,s,folder)){const r=createSessionNode(g,s,folder,'d');if(!r.ok){this.status.textContent=r.err;return;}}
   const existing=readSessionNode(g,s,path);
   if(existing){
    if(!this.loaded||this.loaded.path!==path||this.loaded.node!==existing||this.loaded.text!==existing.c){this.status.textContent='Project already exists or changed externally. Open it again or choose a new name.';return;}
    if(!writeSessionFile(g,s,path,existing,serialized.text)){this.status.textContent='Project could not be written.';return;}
   }else{
    if(this.loaded?.path===path){this.status.textContent='Project was deleted. Choose a new name to save a copy.';return;}
    const r=createSessionNode(g,s,path,'f',serialized.text);if(!r.ok){this.status.textContent=r.err;return;}
   }
   this.loaded={path,node:readSessionNode(g,s,path),text:serialized.text};this.dirty=false;this.project=name;this.projectName.value=name;this.refresh();this.projects.value=name+'.gvs';this.status.textContent='Saved to ~/Projects/'+name+'.gvs';
   g.save();
  },
  load(){
   const g=os.g,name=this.projects.value;if(!g||!name)return;
   if(this.dirty&&!window.confirm('Discard unsaved changes?'))return;
   const s=localFileSession(g),path=s.cwd+'/Projects/'+name,n=readSessionNode(g,s,path);
   if(!n||n.t!=='f'||n.x){this.status.textContent='Project unavailable.';return;}
   const r=parseProgram(n.c);if(!r.ok){this.status.textContent=r.error;return;}
   this.program=r.program;this.project=name.slice(0,-4);this.projectName.value=this.project;this.loaded={path,node:n,text:n.c};this.dirty=false;this.collapsed=new WeakSet();this.console.textContent='';this.render();this.status.textContent='Opened '+name;
  },
  run(){
   if(!os.g||os.g.s.busted)return;
   const r=runProgram(this.program);
   this.console.textContent=(r.ok?'Finished':'Error: '+r.error)+' • '+r.steps+' evaluation steps\n'+r.output.join('\n')+'\n\nVariables\n'+Object.entries(r.variables).map(([k,v])=>k+' = '+JSON.stringify(v)).join('\n');
   this.status.textContent=r.ok?'Logic test completed.':'Correct the highlighted error path and retry.';
  },
  rerender(){this.changed();this.render();},
  render(){
   this.editor.replaceChildren(el('div','studio-start','When program starts'),this.renderBody(this.program.body,0),el('div','studio-start','End program'));
  },
  renderBody(body,depth){
   const out=el('div','studio-body');
   body.forEach((s,i)=>{
    const block=el('section','studio-block studio-'+s.kind);
    const up=button('↑',()=>{if(i){[body[i-1],body[i]]=[body[i],body[i-1]];this.rerender();}});up.disabled=i===0;up.title='Move up';
    const down=button('↓',()=>{if(i<body.length-1){[body[i+1],body[i]]=[body[i],body[i+1]];this.rerender();}});down.disabled=i===body.length-1;down.title='Move down';
    const collapse=button(this.collapsed.has(s)?'Expand':'Collapse',()=>{if(this.collapsed.has(s))this.collapsed.delete(s);else this.collapsed.add(s);this.render();});
    const remove=button('Remove',()=>{body.splice(i,1);this.rerender();});
    block.append(row('studio-row studio-block-head',el('strong','',names[s.kind]),up,down,collapse,remove));
    if(!this.collapsed.has(s)){
     if(s.kind==='set')block.append(row('studio-row',el('span','','Set'),input(s.name,v=>{s.name=v;this.changed();},'Variable name'),el('span','','to')),this.renderValue(s.value,v=>{s.value=v;},'Assigned value'));
     if(s.kind==='display')block.append(this.renderValue(s.value,v=>{s.value=v;},'Display value'));
     if(s.kind==='if'){
      s.branches.forEach((b,j)=>{
       const branch=el('div','studio-branch');
       branch.append(row('studio-row',el('strong','studio-logic',j?'ELSE IF':'IF'),...(j?[button('Remove branch',()=>{s.branches.splice(j,1);this.rerender();})]:[])),this.renderCondition(b.when,v=>{b.when=v;},depth+2),el('strong','studio-logic','THEN'),this.renderBody(b.body,depth+2));block.append(branch);
      });
      if(s.branches.length<32)block.append(button('+ Else if',()=>{s.branches.push({when:condition(),body:[]});this.rerender();}));
      if(s.otherwise!==null)block.append(row('studio-row',el('strong','studio-logic','ELSE'),button('Remove else',()=>{s.otherwise=null;this.rerender();})),this.renderBody(s.otherwise,depth+2));
      else block.append(button('+ Else',()=>{s.otherwise=[];this.rerender();}));
     }
    }
    out.append(block);
   });
   const kinds=depth+4<=LIMITS.depth?Object.entries(names):Object.entries(names).filter(([k])=>k!=='if');
   const add=select([['','+ Add instruction'],...kinds],'',v=>{if(!v)return;body.push(instruction(v));this.rerender();},'Add instruction');
   out.append(add);return out;
  },
  renderValue(e,replace,label){
   const kind=kindOf(e),out=el('div','studio-row studio-value');
   out.append(select([['string','Text'],['number','Number'],['boolean','True / false'],['null','Empty value'],['variable','Variable']],kind,k=>{replace(k==='variable'?variable():literal(k==='number'?0:k==='boolean'?true:k==='null'?null:''));this.rerender();},label+' type'));
   if(kind==='variable')out.append(input(e.name,v=>{e.name=v;this.changed();},label+' variable'));
   else if(kind==='boolean')out.append(select([['true','True'],['false','False']],String(e.value),v=>{e.value=v==='true';this.changed();},label));
   else if(kind!=='null')out.append(input(e.value,v=>{e.value=kind==='number'?(v.trim()===''?null:Number(v)):v;this.changed();},label,kind==='number'?'number':'text'));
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
