// GreyOS visual language v1. Pure data and bounded interpretation; no host APIs.
// Later simulated operation adapters will use explicit structured results, not terminal text.
export const FORMAT='greyline.visual', VERSION=1;
export const LIMITS=Object.freeze({bytes:128000,nodes:1200,depth:16,steps:1500,text:4096,output:100,variables:128});
export const comparisons={eq:'equals',ne:'does not equal',gt:'is greater than',gte:'is at least',lt:'is less than',lte:'is at most',contains:'contains',starts:'starts with',ends:'ends with'};
export const newProgram=()=>({format:FORMAT,version:VERSION,body:[]});
export const literal=(value='')=>({kind:'literal',value});
export const variable=(name='value')=>({kind:'variable',name});
export const condition=()=>({kind:'compare',op:'eq',left:literal(true),right:literal(true)});
export const instruction=kind=>kind==='set'?{kind,name:'value',value:literal(0)}:kind==='display'?{kind,value:literal('Hello, GreyOS')}:kind==='if'?{kind,branches:[{when:condition(),body:[]}],otherwise:null}:null;
const nameOK=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(s)&&!['__proto__','prototype','constructor'].includes(s);
const scalar=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=LIMITS.text;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.hasOwn(o,k);
function exact(o,keys){return obj(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));}
export function validateProgram(p){
 let nodes=0;
 const fail=(path,msg)=>{throw Error(path+': '+msg);};
 function count(depth,path){if(++nodes>LIMITS.nodes||depth>LIMITS.depth)fail(path,'program structure exceeds limit');}
 function expr(e,d,path){
  count(d,path);
  if(exact(e,['kind','value'])&&e.kind==='literal'&&scalar(e.value))return;
  if(exact(e,['kind','name'])&&e.kind==='variable'&&nameOK(e.name))return;
  fail(path,'invalid value or variable name');
 }
 function cond(c,d,path){
  count(d,path);
  if(exact(c,['kind','op','left','right'])&&c.kind==='compare'&&own(comparisons,c.op)){expr(c.left,d+1,path+'.left');expr(c.right,d+1,path+'.right');return;}
  if(exact(c,['kind','items'])&&['all','any'].includes(c.kind)&&Array.isArray(c.items)&&c.items.length>=2&&c.items.length<=32){c.items.forEach((x,i)=>cond(x,d+1,path+'.condition '+(i+1)));return;}
  if(exact(c,['kind','item'])&&c.kind==='not'){cond(c.item,d+1,path+'.not');return;}
  fail(path,'invalid condition');
 }
 function body(b,d,path){
  count(d,path);if(!Array.isArray(b)||b.length>LIMITS.nodes)fail(path,'invalid instruction list');
  b.forEach((s,i)=>{
   const at=path+'.'+(i+1);count(d+1,at);
   if(exact(s,['kind','name','value'])&&s.kind==='set'&&nameOK(s.name)){expr(s.value,d+2,at);return;}
   if(exact(s,['kind','value'])&&s.kind==='display'){expr(s.value,d+2,at);return;}
   if(exact(s,['kind','branches','otherwise'])&&s.kind==='if'&&Array.isArray(s.branches)&&s.branches.length&&s.branches.length<=32){
    s.branches.forEach((b,i)=>{if(!exact(b,['when','body']))fail(at,'invalid branch');cond(b.when,d+2,at+'.condition '+(i+1));body(b.body,d+2,at+'.branch '+(i+1));});
    if(s.otherwise!==null)body(s.otherwise,d+2,at+'.else');return;
   }
   fail(at,'unknown or malformed instruction');
  });
 }
 try{
  if(!exact(p,['format','version','body'])||p.format!==FORMAT||p.version!==VERSION)fail('Program','unsupported format/version');
  body(p.body,0,'Program');
  if(JSON.stringify(p).length>LIMITS.bytes)fail('Program','file too large');
  return {ok:true,nodes};
 }catch(e){return {ok:false,error:e.message};}
}
export function parseProgram(text){
 if(typeof text!=='string'||text.length>LIMITS.bytes)return {ok:false,error:'Project file too large or invalid.'};
 try{const program=JSON.parse(text),v=validateProgram(program);return v.ok?{ok:true,program}:v;}catch{return {ok:false,error:'Invalid project JSON.'};}
}
export function serializeProgram(program){
 const v=validateProgram(program);return v.ok?{ok:true,text:JSON.stringify(program)}:v;
}
// Stable result envelope for future, explicitly registered simulation adapters.
export const result=(value=null,error=null)=>({ok:error===null,value:error===null?value:null,error});
export function runProgram(program){
 const v=validateProgram(program),vars=Object.create(null),output=[],trace=[];
 if(!v.ok)return {...result(null,v.error),variables:{},output,trace,steps:0};
 let steps=0,at='Program';
 function step(){if(++steps>LIMITS.steps)throw Error('Instruction budget exceeded');}
 function value(e){step();if(e.kind==='literal')return e.value;if(!own(vars,e.name))throw Error('Variable "'+e.name+'" has not been set');return vars[e.name];}
 function test(c){
  step();
  if(c.kind==='all')return c.items.every(test);
  if(c.kind==='any')return c.items.some(test);
  if(c.kind==='not')return !test(c.item);
  const l=value(c.left),r=value(c.right);
  if(c.op==='eq')return l===r;
  if(c.op==='ne')return l!==r;
  if(['contains','starts','ends'].includes(c.op)){
   if(typeof l!=='string'||typeof r!=='string')throw Error('Text comparison requires two text values');
   return c.op==='contains'?l.includes(r):c.op==='starts'?l.startsWith(r):l.endsWith(r);
  }
  if(typeof l!=='number'||typeof r!=='number')throw Error('Numeric comparison requires two numbers');
  return c.op==='gt'?l>r:c.op==='gte'?l>=r:c.op==='lt'?l<r:l<=r;
 }
 function run(body,path){
  for(let i=0;i<body.length;i++){
   const s=body[i];at=path+'.'+(i+1);step();trace.push({path:at,kind:s.kind});
   if(s.kind==='set'){
    if(!own(vars,s.name)&&Object.keys(vars).length>=LIMITS.variables)throw Error('Variable limit reached');
    vars[s.name]=value(s.value);
   }else if(s.kind==='display'){
    if(output.length>=LIMITS.output)throw Error('Output limit reached');
    const x=value(s.value);output.push(x===null?'null':String(x));
   }else{
    const here=at;let matched=false;
    for(let j=0;j<s.branches.length;j++){
     at=here+'.condition '+(j+1);
     if(test(s.branches[j].when)){run(s.branches[j].body,here+'.branch '+(j+1));matched=true;break;}
    }
    if(!matched&&s.otherwise!==null)run(s.otherwise,here+'.else');
   }
  }
 }
 let error=null;
 try{run(program.body,'Program');}catch(e){error=at+': '+e.message;}
 return {...result(error?null:{steps},error),variables:Object.fromEntries(Object.entries(vars)),output,trace,steps};
}
