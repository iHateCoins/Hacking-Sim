// Portable GreyOS executable container. Data only, never host executable code.
import {serializeProgram,validateLaunchInputs,LIMITS} from './visual-program.js';
import {localFileSession,readSessionNode,createSessionNode,sessionLive,replaceSessionExecutable} from './file-access.js';
import {normalize} from './fs.js';
import {interfaceEntry} from './program-interface.js';
const FORMAT='greyline.executable',VERSION=1;
const validName=name=>typeof name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}$/.test(name);
const error=error=>({ok:false,error});
export function parseExecutable(text){
 if(typeof text!=='string'||text.length>LIMITS.bytes+512)return error('Invalid or oversized executable.');
 try{
  const p=JSON.parse(text);
  if(!p||typeof p!=='object'||!['format','version','name','program'].every(k=>Object.hasOwn(p,k))||Object.keys(p).some(k=>!['format','version','name','program','revision'].includes(k))||p.format!==FORMAT||p.version!==VERSION||!validName(p.name)||(Object.hasOwn(p,'revision')&&(!Number.isSafeInteger(p.revision)||p.revision<1)))return error('Unsupported GreyOS executable.');
  const v=serializeProgram(p.program);return v.ok?{ok:true,name:p.name,program:p.program,revision:p.revision??1}:v;
 }catch{return error('Invalid GreyOS executable.');}
}
export function packageProgram(g,program,name,expected=null){
 if(!validName(name))return error('Use 1–48 letters, numbers, spaces, underscores or hyphens.');
 const v=serializeProgram(program);if(!v.ok)return v;
 const s=localFileSession(g);if(!sessionLive(g,s)||g.saveDisabled||!g.devicePowered(s.net,s.m))return error('Local computer unavailable.');
 const folder=s.cwd+'/Applications',path=folder+'/'+name+'.gex';
 let revision=1;
 if(expected!==null){
  const current=readExecutable(g,path);
  if(!current.ok||expected.path!==path||expected.node!==current.node||expected.text!==current.text)return error('Executable changed or is unavailable. Open it again before rebuilding.');
  revision=current.revision+1;
 }
 const content=JSON.stringify({format:FORMAT,version:VERSION,name,revision,program:JSON.parse(v.text)});
 if(!parseExecutable(content).ok)return error('Executable could not be validated.');
 if(!readSessionNode(g,s,folder)){const r=createSessionNode(g,s,folder,'d');if(!r.ok)return error(r.err);}
 if(expected!==null)return replaceSessionExecutable(g,s,path,expected.node,expected.text,content)?{ok:true,path,revision}:error('Executable cannot be rebuilt.');
 const r=createSessionNode(g,s,path,'executable',content);
 return r.ok?{ok:true,path,revision}:error(r.err);
}
export function readExecutable(g,path,session=null){
 if(typeof path!=='string'||!path||path.length>512||/[\x00-\x1f]/.test(path))return error('Invalid virtual executable path.');
 const s=session||localFileSession(g);if(!sessionLive(g,s)||s.kind!=='shell'||s.m.isRouter||!g.devicePowered(s.net,s.m))return error('Execution session unavailable.');
 const abs=normalize(path,s.cwd,s.user==='root'?'/root':'/home/'+s.user),n=readSessionNode(g,s,abs);
 if(!n||n.t!=='f'||!n.x||!abs.endsWith('.gex'))return error('Executable unavailable or permission denied.');
 const r=parseExecutable(n.c);return r.ok?{...r,path:abs,text:n.c,node:n}:r;
}
export function listExecutables(g){
 const s=localFileSession(g),folder=s.cwd+'/Applications',n=readSessionNode(g,s,folder);
 if(n?.t!=='d')return [];
 return Object.keys(n.c).filter(name=>name.endsWith('.gex')&&readSessionNode(g,s,folder+'/'+name)?.x).sort().map(name=>({name,path:folder+'/'+name}));
}
export function startExecutable(g,path,inputs={},expectedText=null,handler='',options={}){
 const r=readExecutable(g,path,options.session||null);if(!r.ok)return r;
 if(expectedText!==null&&r.text!==expectedText)return error('Executable changed. Open it again before launching.');
 const entry=interfaceEntry(r.program,handler);if(!entry.ok)return entry;
 const started=g.programs.start(entry.program,r.name,{inputs,session:options.session||null,interactive:options.interactive===true});if(started.ok){started.job.packageRevision=r.revision;started.job.packagePath=r.path;}return started;
}
export function parseExecutableArgs(program,args){
 const defs=new Map((program.inputs||[]).map(x=>[x.name,x])),values=Object.create(null);
 for(const arg of args){
  const i=arg.indexOf('='),name=arg.slice(0,i),raw=arg.slice(i+1),def=defs.get(name);
  if(i<=0||!def||Object.hasOwn(values,name))return error('Use each declared input once as name=value.');
  if(def.type==='number'){if(!raw.trim())return error('Input '+name+' requires a number.');values[name]=Number(raw);}
  else if(def.type==='boolean'){if(!['true','false'].includes(raw))return error('Input '+name+' requires true or false.');values[name]=raw==='true';}
  else values[name]=raw;
 }
 return validateLaunchInputs(program,values);
}
