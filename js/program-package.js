// Portable Prestige OS executable container. Data only, never host executable code.
import {serializeProgram,validateLaunchInputs,LIMITS} from './visual-program.js';
import {localFileSession,readSessionNode,createSessionNode,sessionLive,replaceSessionExecutable,deleteSessionNode} from './file-access.js';
import {normalize} from './fs.js';
import {interfaceEntry} from './program-interface.js';
const FORMAT='greyline.executable',VERSION=1;
const validName=name=>typeof name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 _-]{0,47}$/.test(name);
const error=error=>({ok:false,error});
const validRequirements=rows=>Array.isArray(rows)&&rows.length<=8&&rows.every(x=>x&&typeof x==='object'&&Object.keys(x).length===2&&validName(x.name)&&Number.isSafeInteger(x.minRevision)&&x.minRevision>=1)&&new Set(rows.map(x=>x.name)).size===rows.length;
export function parseRequirements(text){
 if(typeof text!=='string'||text.length>512)return error('Dependency list too long.');
 if(!text.trim())return {ok:true,requires:[]};
 const requires=text.split(',').map(part=>{const [name,version,...extra]=part.trim().split('@');return {name:name.trim(),minRevision:extra.length||!version||!/^\d+$/.test(version.trim())?NaN:Number(version)};});
 return validRequirements(requires)?{ok:true,requires}:error('Use Name@revision, Name@revision (maximum eight).');
}
export function parseExecutable(text){
 if(typeof text!=='string'||text.length>LIMITS.bytes+4096)return error('Invalid or oversized executable.');
 try{
  const p=JSON.parse(text);
  if(!p||typeof p!=='object'||!['format','version','name','program'].every(k=>Object.hasOwn(p,k))||Object.keys(p).some(k=>!['format','version','name','program','revision','requires'].includes(k))||p.format!==FORMAT||p.version!==VERSION||!validName(p.name)||(Object.hasOwn(p,'revision')&&(!Number.isSafeInteger(p.revision)||p.revision<1)))return error('Unsupported Prestige OS executable.');
  const requires=Object.hasOwn(p,'requires')?p.requires:[];
  if(!validRequirements(requires)||requires.some(x=>x.name===p.name))return error('Invalid executable dependencies.');
  const v=serializeProgram(p.program);return v.ok?{ok:true,name:p.name,program:p.program,revision:p.revision??1,requires}:v;
 }catch{return error('Invalid Prestige OS executable.');}
}
export function packageProgram(g,program,name,expected=null,options={}){
 if(!validName(name))return error('Use 1–48 letters, numbers, spaces, underscores or hyphens.');
 const v=serializeProgram(program);if(!v.ok)return v;
 const s=localFileSession(g);if(!sessionLive(g,s)||g.saveDisabled||!g.devicePowered(s.net,s.m))return error('Local computer unavailable.');
 const folder=s.cwd+'/Applications',path=folder+'/'+name+'.pex';
 let revision=1;
 if(expected!==null){
  const current=readExecutable(g,path);
  if(!current.ok||expected.path!==path||expected.node!==current.node||expected.text!==current.text)return error('Executable changed or is unavailable. Open it again before rebuilding.');
  revision=current.revision+1;
 }
 const requires=options.requires??expected?.requires??[];
 if(!validRequirements(requires)||requires.some(x=>x.name===name))return error('Invalid executable dependencies.');
 const content=JSON.stringify({format:FORMAT,version:VERSION,name,revision,program:JSON.parse(v.text),...(requires.length?{requires}: {})});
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
 if(!n||n.t!=='f'||!n.x||!abs.endsWith('.pex'))return error('Executable unavailable or permission denied.');
 const r=parseExecutable(n.c);return r.ok?{...r,path:abs,text:n.c,node:n}:r;
}
export function listExecutables(g){
 const s=localFileSession(g),folder=s.cwd+'/Applications',n=readSessionNode(g,s,folder);
 if(n?.t!=='d')return [];
 return Object.keys(n.c).filter(name=>name.endsWith('.pex')&&readSessionNode(g,s,folder+'/'+name)?.x).sort().map(name=>({name,path:folder+'/'+name}));
}
// Resolve dependencies on this computer only. Recheck during execution, caching
// parsed immutable text per launch to avoid reparsing unchanged packages.
export function executableDependencies(g,s,pkg,cache=new Map()){
 const home=s.user==='root'?'/root':'/home/'+s.user,active=new Set([pkg.name]),done=new Map();
 let checked=0;
 function visit(r){
  for(const dep of r.requires||[]){
   if(active.has(dep.name))return 'Circular dependency: '+dep.name;
   if(done.has(dep.name)){if(done.get(dep.name)<dep.minRevision)return 'Incompatible dependency: '+dep.name;continue;}
   if(++checked>32)return 'Dependency graph limit exceeded.';
   const path=home+'/Applications/'+dep.name+'.pex',n=readSessionNode(g,s,path);
   if(n?.t!=='f'||!n.x)return 'Missing dependency: '+dep.name;
   let parsed=cache.get(path);if(!parsed||parsed.text!==n.c){parsed={text:n.c,result:parseExecutable(n.c)};if(cache.size>=32)cache.clear();cache.set(path,parsed);}
   const value=parsed.result;if(!value.ok||value.name!==dep.name||value.revision<dep.minRevision)return 'Incompatible dependency: '+dep.name+' (requires revision '+dep.minRevision+'+)';
   active.add(dep.name);const problem=visit(value);active.delete(dep.name);if(problem)return problem;done.set(dep.name,value.revision);
  }return null;
 }
 const problem=visit(pkg);return problem?error(problem):{ok:true};
}
export function startExecutable(g,path,inputs={},expectedText=null,handler='',options={}){
 const r=readExecutable(g,path,options.session||null);if(!r.ok)return r;
 if(expectedText!==null&&r.text!==expectedText)return error('Executable changed. Open it again before launching.');
 const session=options.session||localFileSession(g),cache=new Map(),checkDependencies=()=>executableDependencies(g,session,r,cache);
 const deps=checkDependencies();if(!deps.ok)return deps;
 const entry=interfaceEntry(r.program,handler);if(!entry.ok)return entry;
 const started=g.programs.start(entry.program,r.name,{inputs,session:options.session||null,interactive:options.interactive===true,dependencyCheck:r.requires.length?checkDependencies:null});if(started.ok){started.job.packageRevision=r.revision;started.job.packagePath=r.path;}return started;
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

// A command installation is a private per-user executable snapshot on the
// current virtual machine, not a reference to host files or another machine.
const commandName=name=>typeof name==='string'&&/^[a-z][a-z0-9_-]{0,31}$/.test(name)&&!['constructor','prototype','__proto__'].includes(name);
const commandFolder=s=>(s.user==='root'?'/root':'/home/'+s.user)+'/Commands';
const commandSession=(g,s)=>s&&s.kind==='shell'&&!s.m.isRouter&&sessionLive(g,s)&&g.devicePowered(s.net,s.m)&&!g.saveDisabled;
export function installedCommand(g,s,name){
 if(!commandName(name)||!commandSession(g,s))return null;
 const path=commandFolder(s)+'/'+name+'.pex',r=readExecutable(g,path,s);
 return r.ok?{name,path,revision:r.revision}:null;
}
export function installedCommands(g,s){
 if(!commandSession(g,s))return [];
 const folder=readSessionNode(g,s,commandFolder(s));if(folder?.t!=='d')return [];
 return Object.keys(folder.c).filter(k=>k.endsWith('.pex')).sort().map(k=>installedCommand(g,s,k.slice(0,-4))).filter(Boolean);
}
export function installCommand(g,s,name,path){
 if(!commandName(name)||!commandSession(g,s))return error('Use a live shell and a lowercase command name (1–32 characters).');
 const source=readExecutable(g,path,s);if(!source.ok)return source;
 const folder=commandFolder(s),target=folder+'/'+name+'.pex';
 if(!readSessionNode(g,s,folder)){const r=createSessionNode(g,s,folder,'d');if(!r.ok)return error(r.err);}
 const result=createSessionNode(g,s,target,'executable',source.text);
 return result.ok?{ok:true,path:target}:error(result.err);
}
export function updateInstalledCommand(g,s,name,path){
 const installed=installedCommand(g,s,name);if(!installed)return error('Installed command unavailable.');
 const current=readExecutable(g,installed.path,s),source=readExecutable(g,path,s);
 if(!current.ok||!source.ok)return error('Current or replacement executable unavailable.');
 if(source.name!==current.name||source.revision<=current.revision)return error('Choose a newer revision of the same executable.');
 return replaceSessionExecutable(g,s,installed.path,current.node,current.text,source.text,true)?{ok:true,path:installed.path,revision:source.revision}:error('Command update denied or changed.');
}
export function removeCommand(g,s,name){
 const installed=installedCommand(g,s,name);if(!installed)return error('Installed command unavailable.');
 const result=deleteSessionNode(g,s,installed.path);
 return result.ok?{ok:true}:error(result.err);
}
