// Data-only interface layouts. No markup, code, URLs, or host actions.
export const UI_LIMIT=32;
const kinds=['heading','text','input','button','output','value','table','progress'];
const displayKinds=['value','table','progress'];
const validBinding=name=>typeof name==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(name)&&!['__proto__','constructor','prototype'].includes(name);
export const newInterface=()=>({components:[{kind:'heading',text:'My application'},{kind:'button',text:'Run'},{kind:'output',text:'Results'}]});
export function validateInterface(layout,inputs=[],functions=[]){
 const fail=error=>({ok:false,error});
 if(!layout||typeof layout!=='object'||Object.keys(layout).some(k=>!['components','columns'].includes(k))||(Object.hasOwn(layout,'columns')&&![1,2].includes(layout.columns))||!Array.isArray(layout.components)||layout.components.length>UI_LIMIT)return fail('Invalid component list (maximum 32).');
 const bound=new Set();let buttons=0,outputs=0;
 for(const c of layout.components){
  if(!c||typeof c!=='object'||!kinds.includes(c.kind)||typeof c.text!=='string'||c.text.length>240||!c.text.trim())return fail('Invalid component or label.');
  const keys=(c.kind==='input'||displayKinds.includes(c.kind))?['kind','text','bind']:c.kind==='button'&&Object.hasOwn(c,'handler')?['kind','text','handler']:['kind','text'];
  if(Object.hasOwn(c,'wide')){if(typeof c.wide!=='boolean')return fail('Component width must be true or false.');keys.push('wide');}
  if(Object.keys(c).length!==keys.length||!keys.every(k=>Object.hasOwn(c,k)))return fail('Unexpected component property.');
  if(c.kind==='input'){
   if(!inputs.some(x=>x.name===c.bind)||bound.has(c.bind))return fail('Input binding must reference a unique declared program input.');
   bound.add(c.bind);
  }
  if(displayKinds.includes(c.kind)&&!validBinding(c.bind))return fail('Invalid result variable binding.');
  if(c.kind==='button'){
   buttons++;
   if(Object.hasOwn(c,'handler')&&c.handler!==''){
    if(inputs.some(x=>x.name==='actionResult'))return fail('actionResult is reserved for button results.');
    const fn=functions.find(x=>x.name===c.handler);
    if(!fn||!fn.params.every(name=>inputs.some(x=>x.name===name)))return fail('Button function parameters must match declared input names.');
   }
  }
  if(c.kind==='output')outputs++;
 }
 if(buttons<1||buttons>8||outputs>1)return fail('Use 1–8 action buttons and at most one output panel.');
 return {ok:true};
}
export function renderProgramInterface(root,program,{el,launch=()=>{},preview=false,initial={}}){
 const fields=new Map(),defs=program.inputs||[],actions=[],displays=[];let output=null,lastJob=null,lastKey=null;
 const host=el('div','program-layout-host'),grid=el('div','program-layout'+(program.interface.columns===2?' program-layout-two':''));host.append(grid);root.append(host);
 const values=()=>Object.fromEntries(defs.map(x=>{
  const n=fields.get(x.name);if(!n)return [x.name,x.default];
  return [x.name,x.type==='number'?(n.value.trim()===''?null:Number(n.value)):x.type==='boolean'?n.checked:n.value];
 }));
 for(const c of program.interface.components){
  const wide=c.wide??['heading','text','table','output'].includes(c.kind),slot=el('div','program-control'+(wide?' program-wide':''));grid.append(slot);
  if(c.kind==='heading'||c.kind==='text'){slot.append(el('div',c.kind==='heading'?'card-title':'desc',c.text));continue;}
  if(c.kind==='input'){
   const def=defs.find(x=>x.name===c.bind);if(!def){slot.append(el('div','dim','Missing input: '+c.bind));continue;}
   const label=el('label','desc',c.text),n=el('input','field');n.type=def.type==='boolean'?'checkbox':def.type==='number'?'number':'text';
   n.setAttribute('aria-label',c.text);n.autocomplete='off';n.disabled=preview;
   const value=Object.hasOwn(initial,def.name)?initial[def.name]:def.default;
   if(def.type==='boolean')n.checked=value;else n.value=String(value);
   fields.set(def.name,n);label.append(n);slot.append(label);continue;
  }
  if(c.kind==='button'){const action=el('button','btn',c.text);action.type='button';action.disabled=preview;action.onclick=()=>launch(values(),c.handler||'');actions.push(action);slot.append(action);continue;}
  if(displayKinds.includes(c.kind)){
   const target=el('div','card','No result yet.');
   slot.append(el('div','desc',c.text),target);
   displays.push({kind:c.kind,bind:c.bind,target,last:undefined});
   continue;
  }
  if(c.kind==='output'){output=el('pre','studio-console','No results yet.');slot.append(el('div','desc',c.text),output);}
 }
 const update=job=>{
  const active=!!job&&['running','paused','waiting','input'].includes(job.status);
  for(const action of actions)action.disabled=preview||active;
  if(!job){lastJob=null;lastKey=null;if(output)output.textContent='No results yet.';for(const d of displays){d.last=undefined;d.target.textContent='No result yet.';}return;}
  const key=job.status+'|'+job.steps+'|'+job.path;if(lastJob===job&&lastKey===key)return;lastJob=job;lastKey=key;
  const snap=job.inspect?.();
  const vars=job.result?.variables||snap?.frames?.[0]?.variables||{};
  for(const display of displays){
   const value=Object.hasOwn(vars,display.bind)?vars[display.bind]:undefined;
   const key=JSON.stringify(value)??'undefined';
   if(display.last===key)continue;
   display.last=key;renderResult(display.target,display.kind,value,el);
  }
  if(output)output.textContent=job.status+'\n'+(job.result?.error||'')+'\n'+(job.result?.output||snap?.output||[]).join('\n').slice(-16000);
 };
 const reset=()=>{for(const def of defs){const n=fields.get(def.name);if(!n)continue;if(def.type==='boolean')n.checked=def.default;else n.value=String(def.default);}};
 return {values,output,action:actions[0]||null,actions,update,reset};
}

export function interfaceEntry(program,handler){
 if(handler==='')return {ok:true,program};
 if(typeof handler!=='string'||!program.interface?.components.some(c=>c.kind==='button'&&c.handler===handler))return {ok:false,error:'Unknown application action.'};
 const fn=(program.functions||[]).find(f=>f.name===handler);
 if(!fn||!fn.params.every(name=>(program.inputs||[]).some(x=>x.name===name)))return {ok:false,error:'Invalid application action.'};
 if((program.inputs||[]).some(x=>x.name==='actionResult'))return {ok:false,error:'actionResult is reserved for button results.'};
 return {ok:true,program:{...program,body:[{kind:'call',name:handler,args:fn.params.map(name=>({kind:'variable',name})),into:'actionResult'},{kind:'display',value:{kind:'variable',name:'actionResult'}}]}};
}

function renderResult(target,kind,value,el){
 target.replaceChildren();
 if(value===undefined){target.textContent='No result yet.';return;}
 const text=v=>typeof v==='string'?v:JSON.stringify(v);
 if(kind==='progress'){
  if(typeof value!=='number'||!Number.isFinite(value)){target.textContent='Expected a numeric percentage.';return;}
  const bar=el('progress');bar.max=100;bar.value=Math.max(0,Math.min(100,value));bar.setAttribute('aria-label','Result percentage');
  target.append(bar,el('span','desc',Math.round(bar.value)+'%'));return;
 }
 if(kind==='table'){
  if(!Array.isArray(value)||!value.every(x=>x&&typeof x==='object'&&!Array.isArray(x))){target.textContent='Expected a list of records.';return;}
  if(!value.length){target.textContent='No records.';return;}
  const columns=[...new Set(value.flatMap(Object.keys))].slice(0,8),wrapper=el('div','program-table'),table=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');
  for(const col of columns){const th=el('th','',col);th.scope='col';header.append(th);}head.append(header);table.append(head,body);
  for(const item of value.slice(0,24)){const row=el('tr');for(const col of columns)row.append(el('td','',Object.hasOwn(item,col)?text(item[col]).slice(0,240):''));body.append(row);}
  wrapper.append(table);target.append(wrapper,el('div','dim',value.length+' records · showing up to 24 rows and 8 columns'));return;
 }
 target.textContent=text(value).slice(0,4096);
}
