// Canonical textual representation of existing visual projects.
// Launch inputs and interface layout are carried explicitly as project metadata.
import {validateProgram,LIMITS} from './visual-program.js';
import {SYSTEM_NAMESPACES} from './program-library.js';
import {compileGLS} from './gls-compiler.js';
const reserved=new Set('if then else elseif end while for in repeat function return break continue try catch raise wait print true false null and or not import input'.split(' '));
const identifier=name=>reserved.has(name)?'@'+name:name;
const names=Object.fromEntries(Object.entries(SYSTEM_NAMESPACES).flatMap(([ns,entries])=>Object.entries(entries).map(([member,id])=>[id,ns+'.'+member])));
const call=(name,args)=>name+'('+args.map(expr).join(', ')+')';
function expr(e){
 switch(e.kind){
  case 'literal':return JSON.stringify(e.value);
  case 'variable':return identifier(e.name);
  case 'list':return '['+e.items.map(expr).join(', ')+']';
  case 'record':return '{'+e.fields.map(f=>JSON.stringify(f.key)+': '+expr(f.value)).join(', ')+'}';
  case 'operation':return call('op.'+e.op,e.args);
  case 'functionValue':return call('valuecall.'+e.name,e.args);
  case 'conditionValue':return cond(e.condition);
  default:throw Error('Unsupported value: '+e.kind);
 }
}
function cond(c){
 switch(c.kind){
  case 'compare':return call('condition.'+c.op,[c.left,c.right]);
  case 'all':case 'any':return 'condition.'+c.kind+'('+c.items.map(cond).join(', ')+')';
  case 'not':return 'condition.not('+cond(c.item)+')';
  default:throw Error('Unsupported condition: '+c.kind);
 }
}
function body(rows,depth,lines){
 const line=s=>lines.push('    '.repeat(depth)+s),nested=b=>body(b,depth+1,lines);
 for(const s of rows)switch(s.kind){
  case 'set':line(identifier(s.name)+' = '+expr(s.value));break;
  case 'display':line('print('+expr(s.value)+')');break;
  case 'input':line(identifier(s.name)+' = input('+expr(s.prompt)+')');break;
  case 'wait':line('wait('+expr(s.minutes)+')');break;
  case 'raise':line('raise('+expr(s.value)+')');break;
  case 'return':line('return '+expr(s.value));break;
  case 'break':case 'continue':line(s.kind);break;
  case 'system':if(!Object.hasOwn(names,s.op))throw Error('Missing instruction alias '+s.op);line(identifier(s.into)+' = '+call(names[s.op],s.args));break;
  case 'call':line(identifier(s.into)+' = '+call('@'+s.name,s.args));break;
  case 'if':
   s.branches.forEach((b,i)=>{line((i?'elseif ':'if ')+cond(b.when)+' then');nested(b.body);});
   if(s.otherwise!==null){line('else');nested(s.otherwise);}
   line('end if');break;
  case 'repeat':line('repeat '+expr(s.count));nested(s.body);line('end repeat');break;
  case 'while':line('while '+cond(s.when));nested(s.body);line('end while');break;
  case 'each':line('for '+identifier(s.name)+' in '+expr(s.list));nested(s.body);line('end for');break;
  case 'try':line('try');nested(s.body);line('catch '+identifier(s.error));nested(s.recover);line('end try');break;
  default:throw Error('Unsupported instruction: '+s.kind);
 }
}
export function exportGLS(program){
 const valid=validateProgram(program);if(!valid.ok)return valid;
 try{
  const lines=[];
  for(const f of program.functions||[]){
   lines.push('function '+identifier(f.name)+'('+f.params.map(identifier).join(', ')+')');
   body(f.body,1,lines);lines.push('end function','');
  }
  body(program.body,0,lines);
  const source=lines.join('\n'),metadata={inputs:program.inputs||[]};
  if(Object.hasOwn(program,'interface'))metadata.interface=program.interface;
  if(source.length>LIMITS.bytes)return {ok:false,error:'Text representation exceeds source limit.'};
  return {ok:true,source,metadata:JSON.parse(JSON.stringify(metadata))};
 }catch(e){return {ok:false,error:String(e.message||e)};}
}

// Editable .meth source; an optional reserved first-line comment stores launch
// defaults and GUI layout. Source lines in Studio exclude this metadata header.
const PROJECT_HEADER='// greyline-project: ';
export function readGLSProject(text,options={}){
 if(typeof text!=='string'||text.length>LIMITS.bytes*2+PROJECT_HEADER.length+1)return {ok:false,error:'Invalid or oversized Method project.'};
 let source=text,metadata={};
 if(text.startsWith(PROJECT_HEADER)){
  const end=text.indexOf('\n');if(end<0)return {ok:false,error:'Invalid Method project header.'};
  try{metadata=JSON.parse(text.slice(PROJECT_HEADER.length,end));}catch{return {ok:false,error:'Invalid Method project metadata.'};}
  source=text.slice(end+1);
 }
 const compiled=compileGLS(source,metadata,options);
 return compiled.ok?{...compiled,source}:compiled;
}
export function writeGLSProject(source,metadata={},options={}){
 const compiled=compileGLS(source,metadata,options);if(!compiled.ok)return compiled;
 if(source.startsWith(PROJECT_HEADER))return {ok:false,error:'The first-line project header is reserved.'};
 const header=JSON.stringify(metadata);
 return {...compiled,text:PROJECT_HEADER+header+'\n'+source};
}
