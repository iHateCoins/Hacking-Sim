// Prestige OS visual language v1. Pure data and bounded interpretation; no host APIs.
// Simulated operation adapters use explicit structured results, not terminal text.
import {SYSTEM_INSTRUCTIONS} from './program-library.js';
import {validateInterface} from './program-interface.js';
export const FORMAT='greyline.visual', VERSION=1;
export const LIMITS=Object.freeze({bytes:128000,nodes:1200,depth:16,steps:1500,text:4096,output:100,variables:128,collection:128,valueBytes:32768,memory:262144,callDepth:12,functions:32,parameters:16,systemCalls:64,waitMinutes:1440});
export const comparisons={eq:'equals',ne:'does not equal',gt:'is greater than',gte:'is at least',lt:'is less than',lte:'is at most',contains:'contains',starts:'starts with',ends:'ends with',has:'has key or item'};
export const operations={plus:'Add numbers or join text',add:'Add',sub:'Subtract',mul:'Multiply',div:'Divide',mod:'Remainder',concat:'Join text',append:'Append item to list',get:'Get item or field',length:'Count items / characters',with:'Set record field or list item',trim:'Trim whitespace',lower:'Lowercase text',upper:'Uppercase text',split:'Split text into list',join:'Join list of text',slice:'Extract text or list range',replace:'Replace text (literal)',toText:'Convert scalar to text',toNumber:'Convert text to number',keys:'List record keys',remove:'Remove item or field',merge:'Combine lists or records',sort:'Sort list ascending',reverse:'Reverse list',unique:'Remove duplicate items',sum:'Sum numbers',min:'Minimum number',max:'Maximum number',round:'Round number',encodeJson:'Encode value as JSON text',decodeJson:'Decode JSON text',typeOf:'Read value type',getOr:'Get item or fallback',findIndex:'Find first matching list item',sortBy:'Sort records by field',pluck:'Extract record field values',filterBy:'Keep records matching field',countBy:'Count records by field',mean:'Average numbers'};
export const operationOperands=Object.freeze({
 plus:['Number or text','Number or text'],add:['Number','Number'],sub:['Number','Subtract'],mul:['Number','Multiplier'],div:['Number','Divisor'],mod:['Number','Divisor'],
 concat:['Text','Text'],append:['List','Item'],get:['Collection','Position or key'],length:['Value'],with:['Collection','Position or key','New value'],
 trim:['Text'],lower:['Text'],upper:['Text'],split:['Text','Separator'],join:['Text list','Separator'],slice:['Text or list','First position (1-based)','Count'],
 replace:['Text','Find literal text','Replacement'],toText:['Scalar value'],toNumber:['Numeric text'],keys:['Record'],remove:['Collection','Position or key'],
 merge:['First collection','Second collection'],sort:['List'],reverse:['List'],unique:['List'],sum:['Number list'],min:['Number list'],max:['Number list'],round:['Number'],encodeJson:['Value'],decodeJson:['JSON text'],typeOf:['Value'],getOr:['Collection','Position or key','Fallback'],findIndex:['List','Item'],sortBy:['Record list','Field name','Descending (true / false)'],pluck:['Record list','Field name'],filterBy:['Record list','Field name','Matching value'],countBy:['Record list','Field name'],mean:['Number list']
});
export const newProgram=()=>({format:FORMAT,version:VERSION,body:[],functions:[],inputs:[]});
export const literal=(value='')=>({kind:'literal',value});
export const variable=(name='value')=>({kind:'variable',name});
export const condition=()=>({kind:'compare',op:'eq',left:literal(true),right:literal(true)});
export const expression=kind=>kind==='variable'?variable():kind==='list'?{kind,items:[]}:kind==='record'?{kind,fields:[]}:kind==='operation'?{kind,op:'add',args:[literal(0),literal(0)]}:literal('');
export const instruction=kind=>kind==='set'?{kind,name:'value',value:literal(0)}:kind==='display'?{kind,value:literal('Hello, Prestige OS')}:kind==='input'?{kind,name:'answer',prompt:literal('Enter text:')}:kind==='if'?{kind,branches:[{when:condition(),body:[]}],otherwise:null}:kind==='repeat'?{kind,count:literal(3),body:[]}:kind==='while'?{kind,when:condition(),body:[]}:kind==='each'?{kind,name:'item',list:{kind:'list',items:[]},body:[]}:kind==='try'?{kind,body:[],error:'error',recover:[]}:kind==='raise'?{kind,value:literal('Operation failed')}:kind==='wait'?{kind,minutes:literal(5)}:kind==='system'?{kind,op:'cwd',args:[],into:'result'}:kind==='call'?{kind,name:'procedure',args:[],into:'result'}:kind==='return'?{kind,value:literal(null)}:['break','continue'].includes(kind)?{kind}:null;
const nameOK=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(s)&&!['__proto__','prototype','constructor'].includes(s);
const scalar=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=LIMITS.text;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.hasOwn(o,k);
const keyOK=k=>typeof k==='string'&&k.length>0&&k.length<=128&&!['__proto__','constructor','prototype'].includes(k);
const arity=op=>operationOperands[op]?.length;
function exact(o,keys){return obj(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));}
export function validateProgram(p){
 let nodes=0;const signatures=new Map();
 const fail=(path,msg)=>{throw Error(path+': '+msg);};
 function count(depth,path){if(++nodes>LIMITS.nodes||depth>LIMITS.depth)fail(path,'program structure exceeds limit');}
 function expr(e,d,path){
  count(d,path);
  if(exact(e,['kind','value'])&&e.kind==='literal'&&scalar(e.value))return;
  if(exact(e,['kind','name'])&&e.kind==='variable'&&nameOK(e.name))return;
  if(exact(e,['kind','items'])&&e.kind==='list'&&Array.isArray(e.items)&&e.items.length<=LIMITS.collection){e.items.forEach((x,i)=>expr(x,d+1,path+'.item '+(i+1)));return;}
  if(exact(e,['kind','fields'])&&e.kind==='record'&&Array.isArray(e.fields)&&e.fields.length<=LIMITS.collection){
   const keys=new Set();e.fields.forEach((x,i)=>{if(!exact(x,['key','value'])||!keyOK(x.key)||keys.has(x.key))fail(path,'invalid or duplicate record key');keys.add(x.key);expr(x.value,d+1,path+'.field '+(i+1));});return;
  }
  if(exact(e,['kind','op','args'])&&e.kind==='operation'&&own(operations,e.op)&&Array.isArray(e.args)&&e.args.length===arity(e.op)){e.args.forEach((x,i)=>expr(x,d+1,path+'.operand '+(i+1)));return;}
  if(exact(e,['kind','name','args'])&&e.kind==='functionValue'&&nameOK(e.name)&&Array.isArray(e.args)&&signatures.get(e.name)===e.args.length){e.args.forEach((x,i)=>expr(x,d+1,path+'.argument '+(i+1)));return;}
  if(exact(e,['kind','condition'])&&e.kind==='conditionValue'){cond(e.condition,d+1,path+'.condition');return;}
  fail(path,'invalid value or variable name');
 }
 function cond(c,d,path){
  count(d,path);
  if(exact(c,['kind','op','left','right'])&&c.kind==='compare'&&own(comparisons,c.op)){expr(c.left,d+1,path+'.left');expr(c.right,d+1,path+'.right');return;}
  if(exact(c,['kind','items'])&&['all','any'].includes(c.kind)&&Array.isArray(c.items)&&c.items.length>=2&&c.items.length<=32){c.items.forEach((x,i)=>cond(x,d+1,path+'.condition '+(i+1)));return;}
  if(exact(c,['kind','item'])&&c.kind==='not'){cond(c.item,d+1,path+'.not');return;}
  fail(path,'invalid condition');
 }
 function body(b,d,path,loop=0,inFunction=false){
  count(d,path);if(!Array.isArray(b)||b.length>LIMITS.nodes)fail(path,'invalid instruction list');
  b.forEach((s,i)=>{
   const at=path+'.'+(i+1);count(d+1,at);
   if(exact(s,['kind','name','value'])&&s.kind==='set'&&nameOK(s.name)){expr(s.value,d+2,at);return;}
   if(exact(s,['kind','value'])&&s.kind==='display'){expr(s.value,d+2,at);return;}
   if(exact(s,['kind','name','prompt'])&&s.kind==='input'&&nameOK(s.name)){expr(s.prompt,d+2,at);return;}
   if(exact(s,['kind','minutes'])&&s.kind==='wait'){expr(s.minutes,d+2,at);return;}
   if(exact(s,['kind','value'])&&s.kind==='raise'){expr(s.value,d+2,at);return;}
   if(exact(s,['kind','body','error','recover'])&&s.kind==='try'&&nameOK(s.error)){body(s.body,d+2,at+'.try',loop,inFunction);body(s.recover,d+2,at+'.recover',loop,inFunction);return;}
   if(exact(s,['kind','branches','otherwise'])&&s.kind==='if'&&Array.isArray(s.branches)&&s.branches.length&&s.branches.length<=32){
    s.branches.forEach((b,i)=>{if(!exact(b,['when','body']))fail(at,'invalid branch');cond(b.when,d+2,at+'.condition '+(i+1));body(b.body,d+2,at+'.branch '+(i+1),loop,inFunction);});
    if(s.otherwise!==null)body(s.otherwise,d+2,at+'.else',loop,inFunction);return;
   }
   if(exact(s,['kind','count','body'])&&s.kind==='repeat'){expr(s.count,d+2,at);body(s.body,d+2,at+'.repeat',loop+1,inFunction);return;}
   if(exact(s,['kind','when','body'])&&s.kind==='while'){cond(s.when,d+2,at);body(s.body,d+2,at+'.while',loop+1,inFunction);return;}
   if(exact(s,['kind','name','list','body'])&&s.kind==='each'&&nameOK(s.name)){expr(s.list,d+2,at);body(s.body,d+2,at+'.each',loop+1,inFunction);return;}
   if(exact(s,['kind'])&&['break','continue'].includes(s.kind)){if(!loop)fail(at,'loop control must be inside a loop');return;}
   if(exact(s,['kind','value'])&&s.kind==='return'){if(!inFunction)fail(at,'return must be inside a function');expr(s.value,d+2,at);return;}
   if(exact(s,['kind','name','args','into'])&&s.kind==='call'&&nameOK(s.name)&&nameOK(s.into)&&Array.isArray(s.args)){
    if(!signatures.has(s.name)||signatures.get(s.name)!==s.args.length)fail(at,'unknown function or incorrect number of arguments');
    s.args.forEach((x,i)=>expr(x,d+2,at+'.argument '+(i+1)));return;
   }
   if(exact(s,['kind','op','args','into'])&&s.kind==='system'&&own(SYSTEM_INSTRUCTIONS,s.op)&&nameOK(s.into)&&Array.isArray(s.args)&&s.args.length===SYSTEM_INSTRUCTIONS[s.op].args.length){
    s.args.forEach((x,i)=>expr(x,d+2,at+'.argument '+(i+1)));return;
   }
   fail(at,'unknown or malformed instruction');
  });
 }
 try{
  if(!obj(p)||!['format','version','body'].every(k=>own(p,k))||Object.keys(p).some(k=>!['format','version','body','functions','inputs','interface'].includes(k))||p.format!==FORMAT||p.version!==VERSION)fail('Program','unsupported format/version');
  const inputs=own(p,'inputs')?p.inputs:[];
  if(!Array.isArray(inputs)||inputs.length>LIMITS.parameters)fail('Inputs','invalid input list');
  const inputNames=new Set();
  for(const x of inputs){
   if(!exact(x,['name','type','default'])||!nameOK(x.name)||inputNames.has(x.name)||!['string','number','boolean'].includes(x.type)||typeof x.default!==x.type||!scalar(x.default))fail('Inputs','invalid or duplicate input definition');
   inputNames.add(x.name);
  }
  const defs=own(p,'functions')?p.functions:[];
  if(!Array.isArray(defs)||defs.length>LIMITS.functions)fail('Program','invalid function list');
  for(const fn of defs){
   if(!exact(fn,['name','params','body'])||!nameOK(fn.name)||signatures.has(fn.name)||!Array.isArray(fn.params)||fn.params.length>LIMITS.parameters||!fn.params.every(nameOK)||new Set(fn.params).size!==fn.params.length)fail('Functions','invalid or duplicate function or parameter');
   signatures.set(fn.name,fn.params.length);
  }
  if(own(p,'interface')){const ui=validateInterface(p.interface,inputs,defs);if(!ui.ok)fail('Interface',ui.error);}
  body(p.body,0,'Program');
  for(const fn of defs)body(fn.body,0,'Function '+fn.name,0,true);
  if(JSON.stringify(p).length>LIMITS.bytes)fail('Program','file too large');
  return {ok:true,nodes};
 }catch(e){return {ok:false,error:e.message};}
}
export function parseProgram(text){
 if(typeof text!=='string'||text.length>LIMITS.bytes)return {ok:false,error:'Project file too large or invalid.'};
 try{const program=JSON.parse(text),v=validateProgram(program);return v.ok?{ok:true,program}:v;}catch{return {ok:false,error:'Invalid project JSON.'};}
}
// Copy all functions as a validated snapshot, without running the source entry point.
export function importFunctions(target,source){
 const a=validateProgram(target),b=validateProgram(source);if(!a.ok)return a;if(!b.ok)return b;
 if(!source.functions?.length)return {ok:false,error:'Source project contains no functions.'};
 const names=new Set((target.functions||[]).map(x=>x.name));
 const clash=source.functions.find(x=>names.has(x.name));if(clash)return {ok:false,error:'Function already exists: '+clash.name};
 const functions=[...(target.functions||[]),...JSON.parse(JSON.stringify(source.functions))];
 const v=validateProgram({...target,functions});return v.ok?{ok:true,functions,added:source.functions.length}:v;
}
export function serializeProgram(program){
 const v=validateProgram(program);return v.ok?{ok:true,text:JSON.stringify(program)}:v;
}
// Launch values are separate from source defaults; accept only declared scalar inputs.
export function validateLaunchInputs(program,provided={}){
 const v=validateProgram(program);if(!v.ok)return v;
 if(!obj(provided))return {ok:false,error:'Launch inputs must be a record.'};
 const defs=program.inputs||[],names=new Set(defs.map(x=>x.name));
 if(Object.keys(provided).some(k=>!names.has(k)))return {ok:false,error:'Unknown launch input.'};
 const values=Object.create(null);
 for(const x of defs){
  const value=own(provided,x.name)?provided[x.name]:x.default;
  if(typeof value!==x.type||!scalar(value))return {ok:false,error:'Input '+x.name+' requires '+x.type+'.'};
  values[x.name]=value;
 }
 return {ok:true,values};
}
// Static source locations match editor blocks even on repeated loop iterations.
export const sourcePath=path=>path.replace(/\.iteration \d+/g,'.loop');
// Only explicit language faults are recoverable. Host/cancellation/engine limit errors are not.
class ProgramFault extends Error{}
// Stable result envelope for future, explicitly registered simulation adapters.
export const result=(value=null,error=null)=>({ok:error===null,value:error===null?value:null,error});
// Both the synchronous test harness and the scheduled runtime use the same interpreter.
export function runProgram(program,system=null,inputs={}){
 const execution=programExecution(program,system,inputs);
 let next=execution.next();while(!next.done)next=(next.value.waitMinutes!==undefined||next.value.workSeconds!==undefined||next.value.inputPrompt!==undefined)?execution.throw(Error('Wait or timed operation requires the scheduled Prestige OS runtime.')):execution.next();return next.value;
}
export function* programExecution(program,system=null,inputs={},reserveMemory=null){
 const v=validateLaunchInputs(program,inputs),vars=Object.create(null),output=[],trace=[];
 if(!v.ok)return {...result(null,v.error),variables:{},output,trace,steps:0};
 const defs=new Map((program.functions||[]).map(fn=>[fn.name,fn])),frames=[vars],frameNames=['Program'];
 let steps=0,at='Program',outputBytes=0,systemCalls=0;
 const BREAK=Symbol(),CONTINUE=Symbol(),RETURN=Symbol();
 const inspect=()=>JSON.parse(JSON.stringify({frames:frames.map((scope,i)=>({name:frameNames[i],variables:scope})),output}));
 const frameSize=()=>frames.reduce((sum,scope)=>sum+JSON.stringify(scope).length,0);
 const reserve=(units)=>{if(reserveMemory&&!reserveMemory(units))throw Error('Insufficient simulated RAM for program data');};
 const checkpoint=(block=true)=>{reserve(frameSize()+outputBytes);return {path:at,source:block?sourcePath(at):null,steps,inspect};};
 function step(){if(steps>=LIMITS.steps)throw Error('Instruction budget exceeded');steps++;}
 function bounded(x){
  let count=0;
  function visit(n,depth){
   if(++count>LIMITS.nodes||depth>LIMITS.depth)throw Error('Value structure exceeds limit');
   if(scalar(n))return;
   if(Array.isArray(n)){if(n.length>LIMITS.collection)throw Error('List limit exceeded');n.forEach(y=>visit(y,depth+1));return;}
   if(obj(n)){const keys=Object.keys(n);if(keys.length>LIMITS.collection||keys.some(k=>!keyOK(k)))throw Error('Record limit or invalid key');keys.forEach(k=>visit(n[k],depth+1));return;}
   throw Error('Invalid value or value too large');
  }
  visit(x,0);if(JSON.stringify(x).length>LIMITS.valueBytes)throw Error('Value size limit exceeded');return x;
 }
 function assign(frame,name,x){
  bounded(x);
  if(!own(frame,name)&&Object.keys(frame).length>=LIMITS.variables)throw Error('Variable limit reached');
  const old=own(frame,name)?JSON.stringify(frame[name]).length:0;
  const total=frameSize()-old+JSON.stringify(x).length+(own(frame,name)?0:name.length+4);
  if(total>LIMITS.memory)throw Error('Program memory limit reached');reserve(total+outputBytes);frame[name]=x;
 }
 function index(x,k){
  if(Array.isArray(x)){if(!Number.isInteger(k)||k<1||k>x.length)throw new ProgramFault('List index out of range (first item is 1)');return k-1;}
  if(!obj(x)||!keyOK(k))throw new ProgramFault('Expected a list index or record key');return k;
 }
 function operation(op,args){
  const [a,b,c]=args;
  if(op==='length'){if(typeof a==='string'||Array.isArray(a))return a.length;if(obj(a))return Object.keys(a).length;throw new ProgramFault('Count requires text, list or record');}
  if(op==='plus'){if(typeof a==='number'&&typeof b==='number'||typeof a==='string'&&typeof b==='string')return a+b;throw new ProgramFault('Add requires two numbers or two text values');}
  if(op==='concat'){if(typeof a!=='string'||typeof b!=='string')throw new ProgramFault('Join text requires two text values');return a+b;}
  if(op==='append'){if(!Array.isArray(a))throw new ProgramFault('Append requires a list');return [...a,b];}
  if(op==='get'){const k=index(a,b);if(!own(a,k))throw new ProgramFault('Record field does not exist');return a[k];}
  if(op==='with'){const k=index(a,b);if(Array.isArray(a)){const copy=[...a];copy[k]=c;return copy;}return {...a,[k]:c};}
  const textArg=x=>{if(typeof x!=='string')throw new ProgramFault('Text value required');return x;};
  const listArg=x=>{if(!Array.isArray(x))throw new ProgramFault('List required');return x;};
  if(op==='encodeJson'){const encoded=JSON.stringify(a);if(encoded.length>LIMITS.text)throw new ProgramFault('Encoded JSON exceeds text limit');return encoded;}
  if(op==='decodeJson'){
   textArg(a);let decoded;try{decoded=JSON.parse(a);}catch{throw new ProgramFault('Invalid JSON text');}
   return bounded(decoded);
  }
  if(op==='typeOf')return a===null?'null':Array.isArray(a)?'list':obj(a)?'record':typeof a;
  if(op==='getOr'){
   if(Array.isArray(a)){if(!Number.isSafeInteger(b)||b<1)throw new ProgramFault('Expected a positive list position');return b<=a.length?a[b-1]:c;}
   if(!obj(a)||!keyOK(b))throw new ProgramFault('Expected a record and valid key');
   return own(a,b)?a[b]:c;
  }
  if(op==='findIndex'){listArg(a);const i=a.findIndex(x=>equal(x,b));return i<0?0:i+1;}
  if(op==='sortBy'){
   listArg(a);if(!keyOK(b)||typeof c!=='boolean')throw new ProgramFault('Expected field name and true / false direction');
   if(!a.every(x=>obj(x)&&own(x,b)))throw new ProgramFault('Every record must contain the field');
   if(!a.every(x=>typeof x[b]==='number')&&!a.every(x=>typeof x[b]==='string'))throw new ProgramFault('Sort fields must all be numbers or all be text');
   return [...a].sort((x,y)=>{step();return (x[b]<y[b]?-1:x[b]>y[b]?1:0)*(c?-1:1);});
  }
  if(['pluck','filterBy','countBy'].includes(op)){
   listArg(a);if(!keyOK(b))throw new ProgramFault('Expected a valid field name');
   if(!a.every(x=>obj(x)&&own(x,b)))throw new ProgramFault('Every record must contain the field');
   if(op==='pluck')return a.map(x=>{step();return x[b];});
   if(op==='filterBy')return a.filter(x=>equal(x[b],c));
   const groups=[];
   for(const row of a){
    step();const group=groups.find(x=>equal(x.value,row[b]));
    if(group)group.count++;else groups.push({value:row[b],count:1});
   }
   return groups;
  }
  if(op==='mean'){
   listArg(a);if(!a.length||!a.every(x=>typeof x==='number'))throw new ProgramFault('Nonempty number list required');
   return a.reduce((total,x)=>{step();return total+x/a.length;},0);
  }
  if(op==='trim')return textArg(a).trim();
  if(op==='lower')return textArg(a).toLowerCase();
  if(op==='upper')return textArg(a).toUpperCase();
  if(op==='split'){textArg(a);textArg(b);const items=a.split(b,LIMITS.collection+1);if(items.length>LIMITS.collection)throw new ProgramFault('Split produces too many items');return items;}
  if(op==='join'){listArg(a);textArg(b);if(!a.every(x=>typeof x==='string'))throw new ProgramFault('Join requires a list of text');if(a.reduce((n,x)=>n+x.length,0)+Math.max(0,a.length-1)*b.length>LIMITS.text)throw new ProgramFault('Joined text exceeds text limit');return a.join(b);}
  if(op==='slice'){if(typeof a!=='string'&&!Array.isArray(a))throw new ProgramFault('Slice requires text or list');if(!Number.isSafeInteger(b)||b<1||!Number.isSafeInteger(c)||c<0||c>LIMITS.text)throw new ProgramFault('Slice requires a positive position and nonnegative count');return a.slice(b-1,b-1+c);}
  if(op==='replace'){textArg(a);textArg(b);textArg(c);if(!b.length)throw new ProgramFault('Find text cannot be empty');const parts=a.split(b);if(parts.reduce((n,x)=>n+x.length,0)+(parts.length-1)*c.length>LIMITS.text)throw new ProgramFault('Replacement exceeds text limit');return parts.join(c);}
  if(op==='toText'){if(!scalar(a))throw new ProgramFault('Convert text requires a scalar');return String(a);}
  if(op==='toNumber'){textArg(a);if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(a.trim())||!Number.isFinite(Number(a)))throw new ProgramFault('Invalid numeric text');return Number(a);}
  if(op==='keys'){if(!obj(a))throw new ProgramFault('Record required');return Object.keys(a);}
  if(op==='remove'){const k=index(a,b);if(!own(a,k))throw new ProgramFault('Field does not exist');if(Array.isArray(a))return a.filter((_,i)=>i!==k);return Object.fromEntries(Object.entries(a).filter(([key])=>key!==k));}
  if(op==='merge'){if(Array.isArray(a)&&Array.isArray(b))return [...a,...b];if(obj(a)&&obj(b))return {...a,...b};throw new ProgramFault('Merge requires two lists or two records');}
  if(op==='sort'){listArg(a);if(!a.every(x=>typeof x==='number')&&!a.every(x=>typeof x==='string'))throw new ProgramFault('Sort requires all numbers or all text');return [...a].sort((x,y)=>x<y?-1:x>y?1:0);}
  if(op==='reverse')return [...listArg(a)].reverse();
  if(op==='unique'){const out=[];for(const item of listArg(a)){if(!out.some(x=>equal(x,item)))out.push(item);}return out;}
  if(['sum','min','max'].includes(op)){listArg(a);if(!a.every(x=>typeof x==='number')||(op!=='sum'&&!a.length))throw new ProgramFault('Number list required');return op==='sum'?a.reduce((x,y)=>x+y,0):op==='min'?Math.min(...a):Math.max(...a);}
  if(op==='round'){if(typeof a!=='number')throw new ProgramFault('Number required');return Math.round(a);}
  if(typeof a!=='number'||typeof b!=='number')throw new ProgramFault('Arithmetic requires two numbers');
  if((op==='div'||op==='mod')&&b===0)throw new ProgramFault('Division by zero');
  return op==='add'?a+b:op==='sub'?a-b:op==='mul'?a*b:op==='div'?a/b:a%b;
 }
 function* values(items,frame){const out=[];for(const item of items)out.push(yield* value(item,frame));return out;}
 function* value(e,frame){
  step();
  if(e.kind==='literal')return e.value;
  if(e.kind==='variable'){if(!own(frame,e.name))throw new ProgramFault('Variable "'+e.name+'" has not been set');return frame[e.name];}
  if(e.kind==='list')return bounded(yield* values(e.items,frame));
  if(e.kind==='record'){const out=[];for(const x of e.fields)out.push([x.key,yield* value(x.value,frame)]);return bounded(Object.fromEntries(out));}
  if(e.kind==='functionValue')return bounded(yield* invoke(e,frame));
  if(e.kind==='conditionValue')return yield* test(e.condition,frame);
  return bounded(operation(e.op,yield* values(e.args,frame)));
 }
 function equal(a,b){
  step();if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&equal(a[k],b[k]));
 }
 function* test(c,frame){
  step();
  if(c.kind==='all'){for(const item of c.items)if(!(yield* test(item,frame)))return false;return true;}
  if(c.kind==='any'){for(const item of c.items)if(yield* test(item,frame))return true;return false;}
  if(c.kind==='not')return !(yield* test(c.item,frame));
  const l=yield* value(c.left,frame),r=yield* value(c.right,frame);
  if(c.op==='eq')return equal(l,r);
  if(c.op==='ne')return !equal(l,r);
  if(c.op==='has'){if(Array.isArray(l))return l.some(x=>equal(x,r));if(obj(l)&&keyOK(r))return own(l,r);throw new ProgramFault('Has requires a list or a record and key');}
  if(['contains','starts','ends'].includes(c.op)){
   if(typeof l!=='string'||typeof r!=='string')throw new ProgramFault('Text comparison requires two text values');
   return c.op==='contains'?l.includes(r):c.op==='starts'?l.startsWith(r):l.endsWith(r);
  }
  if(typeof l!=='number'||typeof r!=='number')throw new ProgramFault('Numeric comparison requires two numbers');
  return c.op==='gt'?l>r:c.op==='gte'?l>=r:c.op==='lt'?l<r:l<=r;
 }
 function* invoke(s,frame){
  if(frames.length>LIMITS.callDepth)throw Error('Function call depth exceeded');
  const caller=at,fn=defs.get(s.name),args=yield* values(s.args,frame),child=Object.create(null);
  frames.push(child);frameNames.push(fn.name);let returned;
  try{fn.params.forEach((name,i)=>assign(child,name,args[i]));returned=yield* run(fn.body,'Function '+fn.name,child);}
  finally{frames.pop();frameNames.pop();}
  at=caller;return returned?.signal===RETURN?returned.value:null;
 }
 function* run(body,path,frame){
  for(let i=0;i<body.length;i++){
   const s=body[i];at=path+'.'+(i+1);const here=at;yield checkpoint();step();trace.push({path:at,kind:s.kind});
   if(s.kind==='set')assign(frame,s.name,(yield* value(s.value,frame)));
   else if(s.kind==='display'){
    if(output.length>=LIMITS.output)throw Error('Output limit reached');
    const x=(yield* value(s.value,frame)),line=typeof x==='object'?JSON.stringify(x):String(x);
    const size=outputBytes+line.length;if(size>LIMITS.memory)throw Error('Output size limit reached');reserve(frameSize()+size);outputBytes=size;output.push(line);
   }else if(s.kind==='if'){
    let matched=false,signal;
    for(let j=0;j<s.branches.length;j++){
     at=here+'.condition '+(j+1);
     if((yield* test(s.branches[j].when,frame))){signal=yield* run(s.branches[j].body,here+'.branch '+(j+1),frame);matched=true;break;}
    }
    if(!matched&&s.otherwise!==null)signal=yield* run(s.otherwise,here+'.else',frame);
    if(signal)return signal;
   }else if(['repeat','while','each'].includes(s.kind)){
    const n=s.kind==='repeat'?(yield* value(s.count,frame)):null,list=s.kind==='each'?(yield* value(s.list,frame)):null;
    if(s.kind==='repeat'&&(!Number.isSafeInteger(n)||n<0))throw new ProgramFault('Repeat count must be a nonnegative integer');
    if(s.kind==='each'&&!Array.isArray(list))throw new ProgramFault('For each requires a list');
    for(let j=0;;j++){
     at=here+'.iteration '+(j+1);yield checkpoint(false);step();
     if(s.kind==='repeat'?j>=n:s.kind==='each'?j>=list.length:!(yield* test(s.when,frame)))break;
     if(s.kind==='each')assign(frame,s.name,list[j]);
     const signal=yield* run(s.body,at,frame);
     if(signal?.signal===BREAK)break;
     if(signal?.signal===RETURN)return signal;
    }
   }else if(s.kind==='try'){
    let signal;
    try{signal=yield* run(s.body,here+'.try',frame);}
    catch(e){if(!(e instanceof ProgramFault))throw e;assign(frame,s.error,{message:e.message,path:at});signal=yield* run(s.recover,here+'.recover',frame);}
    if(signal)return signal;
   }else if(s.kind==='raise'){
    const message=(yield* value(s.value,frame));if(typeof message!=='string')throw new ProgramFault('Raise error requires text');throw new ProgramFault(message);
   }else if(s.kind==='input'){
    const prompt=(yield* value(s.prompt,frame));
    if(typeof prompt!=='string'||prompt.length>512)throw new ProgramFault('Input prompt requires text of at most 512 characters');
    const answer=yield {...checkpoint(false),inputPrompt:prompt};
    if(typeof answer!=='string'||answer.length>LIMITS.text)throw Error('Invalid interactive response');
    assign(frame,s.name,answer);
   }else if(s.kind==='wait'){
    const minutes=(yield* value(s.minutes,frame));
    if(typeof minutes!=='number'||!Number.isFinite(minutes)||minutes<=0||minutes>LIMITS.waitMinutes)throw new ProgramFault('Wait must be greater than zero and at most 1440 game minutes');
    yield {...checkpoint(false),waitMinutes:minutes};
   }else if(s.kind==='system'){
    if(++systemCalls>LIMITS.systemCalls)throw Error('System instruction budget exceeded');
    const args=yield* values(s.args,frame);
    let response=system?system.execute(s.op,args):result(null,'System instructions require a Prestige OS run context.');
    if(response?.pending===true){
     if(!Number.isFinite(response.workSeconds)||response.workSeconds<=0||response.workSeconds>60||typeof response.complete!=='function')throw Error('Invalid timed operation');
     const workKind=response.workKind??'cpu';if(!['cpu','gpu','net'].includes(workKind))throw Error('Invalid timed workload kind');
     if(response.valid!==undefined&&typeof response.valid!=='function')throw Error('Invalid operation validity check');
     yield {...checkpoint(false),workSeconds:response.workSeconds,workKind,workValid:response.valid??null};response=response.complete();
    }
    if(!exact(response,['ok','value','error'])||typeof response.ok!=='boolean'||(response.ok?response.error!==null:response.value!==null||typeof response.error!=='string'))throw Error('Invalid system result');
    assign(frame,s.into,response);
   }else if(s.kind==='call')assign(frame,s.into,yield* invoke(s,frame));
   else if(s.kind==='return')return {signal:RETURN,value:(yield* value(s.value,frame))};
   else return {signal:s.kind==='break'?BREAK:CONTINUE};
  }
 }
 let error=null;
 try{for(const [name,value] of Object.entries(v.values))assign(vars,name,value);yield* run(program.body,'Program',vars);}catch(e){error=at+': '+e.message;}
 return {...result(error?null:{steps},error),variables:Object.fromEntries(Object.entries(vars)),output,trace,steps};
}
