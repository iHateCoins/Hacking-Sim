// Data-only interface layouts. No markup, code, URLs, or host actions.
export const UI_LIMIT=32;
const kinds=['heading','text','input','button','output'];
export const newInterface=()=>({components:[{kind:'heading',text:'My application'},{kind:'button',text:'Run'},{kind:'output',text:'Results'}]});
export function validateInterface(layout,inputs=[]){
 const fail=error=>({ok:false,error});
 if(!layout||typeof layout!=='object'||Object.keys(layout).length!==1||!Array.isArray(layout.components)||layout.components.length>UI_LIMIT)return fail('Invalid component list (maximum 32).');
 const bound=new Set();let buttons=0,outputs=0;
 for(const c of layout.components){
  if(!c||typeof c!=='object'||!kinds.includes(c.kind)||typeof c.text!=='string'||c.text.length>240||!c.text.trim())return fail('Invalid component or label.');
  const keys=c.kind==='input'?['kind','text','bind']:['kind','text'];
  if(Object.keys(c).length!==keys.length||!keys.every(k=>Object.hasOwn(c,k)))return fail('Unexpected component property.');
  if(c.kind==='input'){
   if(!inputs.some(x=>x.name===c.bind)||bound.has(c.bind))return fail('Input binding must reference a unique declared program input.');
   bound.add(c.bind);
  }
  if(c.kind==='button')buttons++;
  if(c.kind==='output')outputs++;
 }
 if(buttons!==1||outputs>1)return fail('Use exactly one action button and at most one output panel.');
 return {ok:true};
}
export function renderProgramInterface(root,program,{el,launch=()=>{},preview=false}){
 const fields=new Map(),defs=program.inputs||[];let output=null,action=null;
 const values=()=>Object.fromEntries(defs.map(x=>{
  const n=fields.get(x.name);if(!n)return [x.name,x.default];
  return [x.name,x.type==='number'?(n.value.trim()===''?null:Number(n.value)):x.type==='boolean'?n.checked:n.value];
 }));
 for(const c of program.interface.components){
  if(c.kind==='heading'||c.kind==='text'){root.append(el('div',c.kind==='heading'?'card-title':'desc',c.text));continue;}
  if(c.kind==='input'){
   const def=defs.find(x=>x.name===c.bind);if(!def){root.append(el('div','dim','Missing input: '+c.bind));continue;}
   const label=el('label','desc',c.text),n=el('input','field');n.type=def.type==='boolean'?'checkbox':def.type==='number'?'number':'text';
   n.setAttribute('aria-label',c.text);n.autocomplete='off';n.disabled=preview;
   if(def.type==='boolean')n.checked=def.default;else n.value=String(def.default);
   fields.set(def.name,n);label.append(n);root.append(label);continue;
  }
  if(c.kind==='button'){action=el('button','btn',c.text);action.type='button';action.disabled=preview;action.onclick=()=>launch(values());root.append(action);continue;}
  if(c.kind==='output'){output=el('pre','studio-console','No results yet.');root.append(el('div','desc',c.text),output);}
 }
 return {values,output,action};
}
