// GLS compiler, initial executable subset. Source is data; never evaluated as host code.
import {newProgram,literal,variable,validateProgram,LIMITS,operationOperands,comparisons} from './visual-program.js';
import {SYSTEM_INSTRUCTIONS,resolveSystemInstruction} from './program-library.js';
import {resolvePureInstruction} from './gls-library.js';
class SyntaxFault extends Error{
 constructor(token,message){super(message);this.line=token.line;this.column=token.column;}
}
const fail=(token,message)=>{throw new SyntaxFault(token,message);};
export function lexGLS(source){
 if(typeof source!=='string'||source.length>LIMITS.bytes)throw new SyntaxFault({line:1,column:1},'Invalid or oversized source.');
 const text=source.replace(/\r\n?/g,'\n'),tokens=[];let i=0,line=1,column=1;
 const push=(kind,value,l=line,c=column)=>{if(tokens.length>=12000)fail({line:l,column:c},'Token limit exceeded.');tokens.push({kind,value,line:l,column:c});};
 while(i<text.length){
  const c=text[i],l=line,col=column;
  if(c==='\n'){push('nl','\n');i++;line++;column=1;continue;}
  if(c===' '||c==='\t'){i++;column++;continue;}
  if(c==='#'||text.slice(i,i+2)==='//'){while(i<text.length&&text[i]!=='\n'){i++;column++;}continue;}
  if(c==='"'){
   let j=i+1;while(j<text.length&&text[j]!=='\n'&&text[j]!=='"'){if(text[j]==='\\')j++;j++;}
   if(text[j]!=='"')fail({line:l,column:col},'Unterminated string.');
   const raw=text.slice(i,j+1);let value;try{value=JSON.parse(raw);}catch{fail({line:l,column:col},'Invalid string escape.');}
   if(value.length>LIMITS.text)fail({line:l,column:col},'Text limit exceeded.');
   push('string',value);i=j+1;column+=raw.length;continue;
  }
  const rest=text.slice(i);
  const num=rest.match(/^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/);
  if(num){const value=Number(num[0]);if(!Number.isFinite(value))fail({line:l,column:col},'Number out of range.');push('number',value);i+=num[0].length;column+=num[0].length;continue;}
  const escaped=rest.match(/^@[A-Za-z_][A-Za-z0-9_]*/);
  if(escaped){push('escaped',escaped[0].slice(1));i+=escaped[0].length;column+=escaped[0].length;continue;}
  const id=rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
  if(id){push('word',id[0]);i+=id[0].length;column+=id[0].length;continue;}
  const pair=text.slice(i,i+2);
  if(['==','!=','<=','>='].includes(pair)){push('symbol',pair);i+=2;column+=2;continue;}
  if('=+-*/%<>()[]{}.,:'.includes(c)){push('symbol',c);i++;column++;continue;}
  fail({line:l,column:col},'Unexpected character '+JSON.stringify(c)+'.');
 }
 push('eof','');return tokens;
}
const reserved=new Set('if then else elseif end while for in repeat function return break continue try catch raise wait print true false null and or not import input'.split(' '));
const precedence={or:1,and:2,'==':3,'!=':3,'<':3,'<=':3,'>':3,'>=':3,'+':4,'-':4,'*':5,'/':5,'%':5};
const compareOps={'==':'eq','!=':'ne','<':'lt','<=':'lte','>':'gt','>=':'gte'};
const mathOps={'+':'plus','-':'sub','*':'mul','/':'div','%':'mod'};
const operation=(op,args)=>({kind:'operation',op,args});
const isCondition=e=>['compare','all','any','not'].includes(e.kind);
class Parser{
 constructor(tokens,metadata){this.tokens=tokens;this.i=0;this.depth=0;this.program=newProgram();this.locations=Object.create(null);this.calls=[];this.imports=[];if(Object.hasOwn(metadata,'inputs'))this.program.inputs=metadata.inputs;if(Object.hasOwn(metadata,'interface'))this.program.interface=metadata.interface;}
 get token(){return this.tokens[this.i];}
 at(value){return (this.token.kind==='word'||this.token.kind==='symbol')&&this.token.value===value;}
 take(){return this.tokens[this.i++];}
 match(value){if(!this.at(value))return false;this.take();return true;}
 expect(value){if(!this.match(value))fail(this.token,'Expected '+value+'.');}
 word(){const t=this.token;if(!['word','escaped'].includes(t.kind)||(t.kind==='word'&&reserved.has(t.value))||t.value.length>32||['__proto__','constructor','prototype'].includes(t.value))fail(t,'Expected a valid identifier.');this.take();return t.value;}
 lineEnd(){if(this.token.kind==='eof')return;if(this.token.kind!=='nl')fail(this.token,'Expected end of line.');this.skipLines();}
 skipLines(){while(this.token.kind==='nl')this.take();}
 nested(fn){if(++this.depth>LIMITS.depth*2)fail(this.token,'Source nesting limit exceeded.');try{return fn();}finally{this.depth--;}}
 value(e,t=this.token){
  if(isCondition(e))return {kind:'conditionValue',condition:e};
  if(e.kind==='invoke'){
   if(e.name.includes('.'))fail(e.token,'System instructions require direct assignment; unknown expression '+e.name+'.');
   this.calls.push({name:e.name,args:e.args,token:e.token});return {kind:'functionValue',name:e.name,args:e.args};
  }return e;
 }
 condition(e,t=this.token){return isCondition(e)?e:{kind:'compare',op:'eq',left:this.value(e,t),right:literal(true)};}
 args(close){const a=[];if(this.match(close))return a;do{if(a.length>=LIMITS.collection)fail(this.token,'Too many items.');a.push(this.value(this.expr()));}while(this.match(','));this.expect(close);return a;}
 primary(){
  const t=this.token;let e;
  if(t.kind==='number'||t.kind==='string'){this.take();e=literal(t.value);}
  else if(this.match('true'))e=literal(true);
  else if(this.match('false'))e=literal(false);
  else if(this.match('null'))e=literal(null);
  else if(this.match('(')){e=this.expr();this.expect(')');}
  else if(this.match('['))e={kind:'list',items:this.args(']')};
  else if(this.match('{')){
   const fields=[];if(!this.match('}')){do{
    const key=this.token.kind==='string'?this.take().value:this.word();this.expect(':');
    if(fields.length>=LIMITS.collection)fail(t,'Too many record fields.');fields.push({key,value:this.value(this.expr())});
   }while(this.match(','));this.expect('}');}e={kind:'record',fields};
  }else{
   const name=this.word();let full=name;const escaped=t.kind==='escaped';
   if(!escaped&&this.at('.')&&this.tokens[this.i+1]?.kind==='word'&&this.tokens[this.i+2]?.value==='('){this.take();full+='.'+this.take().value;}
   if(this.match('(')){
    if(!escaped&&full.startsWith('condition.')){
     const kind=full.slice(10);
     if(Object.hasOwn(comparisons,kind)){
      const args=this.args(')');if(args.length!==2)fail(t,'Expected two comparison operands.');e={kind:'compare',op:kind,left:args[0],right:args[1]};
     }else if(['all','any','not'].includes(kind)){
      const items=[];if(!this.match(')')){do{if(items.length>=32)fail(t,'Too many conditions.');items.push(this.condition(this.expr(),t));}while(this.match(','));this.expect(')');}
      if(kind==='not'){if(items.length!==1)fail(t,'Expected one condition.');e={kind:'not',item:items[0]};}
      else{if(items.length<2)fail(t,'Expected at least two conditions.');e={kind,items};}
     }else fail(t,'Unknown condition '+full+'.');
    }else{
     const args=this.args(')'),op=escaped?null:resolvePureInstruction(full);
     if(op){if(args.length!==operationOperands[op].length)fail(t,'Incorrect argument count for '+full+'.');e=operation(op,args);}
     else if(!escaped&&full.startsWith('valuecall.')){
      const name=full.slice(10);this.calls.push({name,args,token:t});e={kind:'functionValue',name,args};
     }else e={kind:'invoke',name:full,args,token:t};
    }
   }else e=variable(name);
  }
  while(true){
   if(this.match('.'))e=operation('get',[this.value(e,t),literal(this.word())]);
   else if(this.match('[')){const key=this.value(this.expr());this.expect(']');e=operation('get',[this.value(e,t),key]);}
   else break;
  }
  return e;
 }
 expr(min=1){return this.nested(()=>{
  const t=this.token;let left;
  if(this.match('-'))left=this.token.kind==='number'&& !['.','['].includes(this.tokens[this.i+1]?.value)?literal(-this.take().value):operation('sub',[literal(0),this.value(this.expr(6),t)]);
  else if(this.match('not'))left={kind:'not',item:this.condition(this.expr(3),t)};
  else left=this.primary();
  while((this.token.kind==='symbol'||this.token.kind==='word')&&Object.hasOwn(precedence,this.token.value)&&precedence[this.token.value]>=min){
   const op=this.take(),right=this.expr(precedence[op.value]+1);
   if(op.value==='and'||op.value==='or')left={kind:op.value==='and'?'all':'any',items:[this.condition(left,op),this.condition(right,op)]};
   else if(Object.hasOwn(compareOps,op.value))left={kind:'compare',op:compareOps[op.value],left:this.value(left,op),right:this.value(right,op)};
   else left=operation(mathOps[op.value],[this.value(left,op),this.value(right,op)]);
  }return left;
 });}
 body(path,stops=[]){return this.nested(()=>{
  const out=[];this.skipLines();
  while(this.token.kind!=='eof'&&!stops.some(s=>this.at(s))){
   const at=path+'.'+(out.length+1),t=this.token;this.locations[at]={line:t.line,column:t.column};
   out.push(this.statement(at));
   if(out.length>LIMITS.nodes)fail(t,'Instruction limit exceeded.');
  }return out;
 });}
 finish(kind){this.expect('end');this.expect(kind);this.lineEnd();}
 statement(path){
  const t=this.token;
  if(this.match('if')){
   const branches=[];let when=this.condition(this.expr());this.expect('then');this.lineEnd();
   branches.push({when,body:this.body(path+'.branch 1',['elseif','else','end'])});
   while(this.match('elseif')){when=this.condition(this.expr());this.expect('then');this.lineEnd();branches.push({when,body:this.body(path+'.branch '+(branches.length+1),['elseif','else','end'])});}
   let otherwise=null;if(this.match('else')){this.lineEnd();otherwise=this.body(path+'.else',['end']);}
   this.finish('if');return {kind:'if',branches,otherwise};
  }
  if(this.match('while')){const when=this.condition(this.expr());this.lineEnd();const body=this.body(path+'.loop',['end']);this.finish('while');return {kind:'while',when,body};}
  if(this.match('repeat')){const count=this.value(this.expr());this.lineEnd();const body=this.body(path+'.loop',['end']);this.finish('repeat');return {kind:'repeat',count,body};}
  if(this.match('for')){const name=this.word();this.expect('in');const list=this.value(this.expr());this.lineEnd();const body=this.body(path+'.loop',['end']);this.finish('for');return {kind:'each',name,list,body};}
  if(this.match('try')){this.lineEnd();const body=this.body(path+'.try',['catch','end']);this.expect('catch');const error=this.word();this.lineEnd();const recover=this.body(path+'.recover',['end']);this.finish('try');return {kind:'try',body,error,recover};}
  if(this.match('break')||this.match('continue')){this.lineEnd();return {kind:t.value};}
  if(this.match('print')||this.match('wait')||this.match('raise')){
   this.expect('(');const value=this.value(this.expr());this.expect(')');this.lineEnd();
   return t.value==='wait'?{kind:'wait',minutes:value}:{kind:t.value==='print'?'display':'raise',value};
  }
  if(this.match('return')){const value=this.value(this.expr());this.lineEnd();return {kind:'return',value};}
  const name=this.word();this.expect('=');
  if(this.match('input')){this.expect('(');const prompt=this.value(this.expr());this.expect(')');this.lineEnd();return {kind:'input',name,prompt};}
  const e=this.expr();this.lineEnd();
  if(e.kind==='invoke'){
   const op=resolveSystemInstruction(e.name);
   if(op){if(e.args.length!==SYSTEM_INSTRUCTIONS[op].args.length)fail(e.token,'Incorrect argument count for '+e.name+'.');return {kind:'system',op,args:e.args,into:name};}
   if(e.name.includes('.'))fail(e.token,'Unknown instruction '+e.name+'.');
   this.calls.push({name:e.name,args:e.args,token:e.token});return {kind:'call',name:e.name,args:e.args,into:name};
  }
  return {kind:'set',name,value:this.value(e,t)};
 }
 parse(){
  this.skipLines();
  while(this.token.kind!=='eof'){
   if(this.match('import')){
    const token=this.token,name=token.kind==='string'?this.take().value:this.word()+'.mlib';
    if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}\.mlib$/.test(name))fail(token,'Import requires a library filename in Projects.');
    this.imports.push({name,token});this.lineEnd();
   }else if(this.match('function')){
    const name=this.word(),params=[];this.expect('(');if(!this.match(')')){do{params.push(this.word());}while(this.match(','));this.expect(')');}
    this.lineEnd();const body=this.body('Function '+name,['end']);this.finish('function');this.program.functions.push({name,params,body});
   }else{const at='Program.'+(this.program.body.length+1),t=this.token;this.locations[at]={line:t.line,column:t.column};this.program.body.push(this.statement(at));}
  }
  return this;
 }
}
function link(root,loadLibrary,rootName){
 const loaded=new Set(),active=new Set(rootName?[rootName]:[]),functions=[],calls=[],locations=Object.create(null);let total=0;
 const names=new Set();
 function visit(parser,file){
  for(const imp of parser.imports){
   if(active.has(imp.name))fail(imp.token,'Circular import: '+imp.name);
   if(loaded.has(imp.name))continue;
   if(loaded.size+active.size>=16)fail(imp.token,'Library import limit exceeded.');
   if(typeof loadLibrary!=='function')fail(imp.token,'Library unavailable: '+imp.name);
   const source=loadLibrary(imp.name);if(typeof source!=='string')fail(imp.token,'Library unavailable: '+imp.name);
   total+=source.length;if(total>LIMITS.bytes)fail(imp.token,'Combined library source limit exceeded.');
   active.add(imp.name);
   try{const dep=new Parser(lexGLS(source),{}).parse();if(dep.program.body.length)fail(imp.token,'Libraries may contain only imports and functions.');visit(dep,imp.name);}
   catch(e){if(e instanceof SyntaxFault)fail(imp.token,imp.name+' line '+e.line+': '+e.message);throw e;}
   active.delete(imp.name);loaded.add(imp.name);
  }
  for(const fn of parser.program.functions){if(names.has(fn.name))fail({line:1,column:1},'Duplicate function: '+fn.name);names.add(fn.name);functions.push(fn);}
  for(const c of parser.calls)calls.push({...c,file});
  for(const [path,loc] of Object.entries(parser.locations))locations[path]=file?{...loc,file}:loc;
 }
 visit(root,null);
 root.program.functions=functions;
 for(const c of calls){const def=functions.find(f=>f.name===c.name);if(!def||def.params.length!==c.args.length)fail(c.token,(c.file?c.file+': ':'')+'Unknown function or incorrect argument count: '+c.name+'.');}
 const checked=validateProgram(root.program);
 if(!checked.ok){const path=checked.error.split(':')[0],loc=locations[path.replace(/\.(repeat|each|while)\./g,'.loop.')];fail(loc||{line:1,column:1},checked.error);}
 return {ok:true,program:root.program,locations,imports:[...loaded]};
}
export function compileGLS(source,metadata={},options={}){
 try{
  if(!metadata||typeof metadata!=='object'||Array.isArray(metadata)||Object.keys(metadata).some(k=>!['inputs','interface'].includes(k)))return {ok:false,error:'Invalid Method project metadata.',line:1,column:1};
  const serialized=JSON.stringify(metadata);if(serialized.length>LIMITS.bytes)return {ok:false,error:'Oversized Method project metadata.',line:1,column:1};
  return link(new Parser(lexGLS(source),JSON.parse(serialized)).parse(),options.loadLibrary,options.rootName);
 }
 catch(e){return {ok:false,error:e instanceof SyntaxFault?e.message:'Invalid Method source.',line:e.line||1,column:e.column||1};}
}
