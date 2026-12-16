import {communityReleases,depotOnline,downloadUtility} from './software-public.js';
import {parseExecutable,executableDependencies} from './program-package.js';
import {localFileSession} from './file-access.js';
import {hostingStatus} from './hosting-status.js';
import {contactStatus,contactAction,coverageMarket,coverageCapacity,coverageOffers,changeCoverage,usableSummary,cityBulletin,checkoutCases,openCheckout,reconcileCheckout,clientOrders,auditStatus} from './business-public.js';
import {parse} from './terminal.js';
import {linkDifficulty} from './living.js';
import {BIN,nativeInstalled,restoreNative} from './netgen.js';
import {introGuidance,guidanceMode,setGuidanceMode} from './onboarding.js';
// Every terminal command lives here. A command is:
//   name: { usage, help, group, file?:true (allowed in file-only sessions), run: async (ctx, args) => {} }
// ctx gives: g (Game), out(text, cls), wait(ms) -> false if cancelled, progress(label, secs) -> bool,
//            res(path) -> absolute path, clear(), history

import { normalize, getNode, put, parentOf, canRead, canWrite, clone, mkdirp, dir, walk, file as mkfile } from './fs.js';
import * as W from './world.js';
import {deviceKey,rememberLogin,recordKnownServices} from './network-discovery.js';
import { sessionLive, sessionMetadata, downloadSessionFile, uploadSessionFile, explorerError, readSessionNode, canModifyNode, writeSessionFile, createSessionNode, deleteSessionNode, copySessionNode } from './file-access.js';
import { serviceOperational } from './software-state.js';
import { sessionServiceRows,maintainVirtualService } from './software-maintenance.js';
import * as D from './data.js';
import { DAY,fmt } from './clock.js';
import { commandArgument } from './touch-terminal.js';
import {LIMITS} from './visual-program.js';
import {readGLSProject,exportGLS,writeGLSProject} from './gls-export.js';
import {packageProgram,readExecutable,startExecutable,parseExecutableArgs,installedCommand,installedCommands,installCommand,updateInstalledCommand,removeCommand} from './program-package.js';
import {describeExecutionSession} from './program-context.js';
import {recordObservation} from './program-observations.js';
import {practiceBooks,jobOpenings,searchOpenings,leadCases,wantsLead,matchingOpenings,forwardOpening,dispatchArchive,dispatchHost,observePublicReport,policeDocket,fileChronology,discoveredReports,inquiryList,payAction,payStatus,payDocuments,isWorldReview} from './investigations.js';
import {sendPlayerMail} from './structured-mail.js';
import {validGamePassword,authenticateVirtualAccount,changeVirtualPassword,cypherVirtualPassword} from './credentials.js';

const pad = (s, n) => String(s).padEnd(n);
// Explicit display metadata only. Never derive actions from arbitrary file text.
const touch=(label,command,copy,insert)=>({label,command,copy,insert});
function fileTouch(ctx,path,node,label){
  const q=commandArgument(path);
  if(!q||!readSessionNode(ctx.g,ctx.sh.sess,path))return [];
  return [touch(label,(node.t==='d'?'cd ':'cat ')+q,path,q)];
}

function svcFor(m, port) { return m.services.find(s => s.port === port); }

// Work out which machine and library sit behind "<ip> [port]" from where we stand.
function target(ctx, addr, portArg) {
  const { g } = ctx;
  if (!addr) return { err: 'missing address' };
  const loc = ctx.sh.locate(addr);
  if (!loc) return { err: `${addr}: host unreachable` };
  const { net } = loc;
  let m = loc.m;
  const routerTarget = portArg === undefined || portArg === 'router' || portArg === '0';
  if (m && m.isRouter && routerTarget) return { net, m, lib: D.ROUTER_LIB, ver: m.routerVer, port: 0 };
  if (!m && routerTarget) {
    const r = net.machines[0];
    return { net, m: r, lib: D.ROUTER_LIB, ver: r.routerVer, port: 0 };
  }
  if (routerTarget) return { err: 'specify a port: scan <ip> <port>' };
  const port = parseInt(portArg, 10);
  if (isNaN(port)) return { err: `bad port "${portArg}"` };
  m = g.machineForPort(net, port, m);
  if (!m) return { err: `${addr}:${port} closed` };
  const s = svcFor(m, port);
  return { net, m, lib: s.lib, ver: s.ver, port };
}

function libsOf(m) {
  const libDir = getNode(m.fs, '/lib');
  if (!libDir) return [];
  return Object.entries(libDir.c).filter(([, n]) => n.t === 'f').map(([name, n]) => {
    const v = /version\s+(\S+)/.exec(n.c);
    return { lib: name, ver: v ? v[1] : '?' };
  });
}

function needShell(ctx) {
  if (ctx.sh.sess.kind !== 'shell') { ctx.out('Not available: this is a file-access session.', 'err'); return false; }
  return true;
}

function readable(ctx, path) {
  const abs=ctx.res(path),n=readSessionNode(ctx.g,ctx.sh.sess,abs);
  if(!n){ctx.out(path+': unavailable or permission denied','err');return null;}
  return {abs,n};
}

function showLines(ctx,args,tail){
 let count=10,path=args[0];
 if(args[0]==='-n'){count=Number(args[1]);path=args[2];}
 if(ctx.stdin!==undefined){
   if(args.length!==(args[0]==='-n'?2:0)||!Number.isInteger(count)||count<1||count>200)return ctx.out('Expected [-n 1–200].','err');
   const lines=linesOf(ctx.stdin);return ctx.out((tail?lines.slice(-count):lines.slice(0,count)).join('\n'));
 }
 if(!path||!Number.isInteger(count)||count<1||count>200)return ctx.out('usage: '+(tail?'tail':'head')+' [-n 1–200] <file>','err');
 const r=readable(ctx,path);if(!r)return;
 if(r.n.t!=='f'||r.n.x)return ctx.out('Readable text files only.','err');
 const lines=r.n.c.split('\n');ctx.out((tail?lines.slice(-count):lines.slice(0,count)).join('\n'));
}

// Text filters share their implementation for files and pipe input.
// Keep blank lines, excluding a final newline terminator.
function linesOf(text){
  return text===''?[]:text.replace(/\r?\n$/,'').split(/\r?\n/);
}
function textFilter(name,flag,help){
  const usage=name+' ['+flag+'] <file>';
  return {group:'files',file:true,usage,help,run(ctx,args){
    const option=args[0]===flag;
    if(option)args=args.slice(1);
    let input=ctx.stdin;
    if(input===undefined){
      if(args.length!==1)return ctx.out('usage: '+usage,'err');
      const r=readable(ctx,args[0]);if(!r)return;
      if(r.n.t!=='f'||r.n.x)return ctx.out('Readable text files only.','err');
      input=r.n.c;
    }else if(args.length)return ctx.out('usage: '+name+' ['+flag+']','err');
    if(input.length>131072)return ctx.out('Text exceeds the 128K character limit.','err');
    const lines=linesOf(input);
    if(name==='wc')return ctx.out(option?String(lines.length):[lines.length,input.match(/\S+/g)?.length||0,new TextEncoder().encode(input).length].join('  '));
    if(name==='sort'){
      lines.sort();if(option)lines.reverse();
      return ctx.out(lines.join('\n'));
    }
    const output=[];
    for(let i=0;i<lines.length;){
      let end=i+1;while(end<lines.length&&lines[end]===lines[i])end++;
      output.push((option?(end-i)+'  ':'')+lines[i]);i=end;
    }
    ctx.out(output.join('\n'));
  }};
}

// All reads go through the current disk session, including each child of a
// directory. Report only visible file sizes and never traverse indefinitely.
function diskSummary(ctx,args,tree){
  if(args.length>1)return ctx.out('Expected one path.','err');
  const r=readable(ctx,args[0]||'.');if(!r)return;
  const s=ctx.sh.sess,stack=[[r.abs,r.abs,0]],rows=[];
  let bytes=0,visited=0;
  while(stack.length){
    const [path,label,depth]=stack.pop();
    if(++visited>2000||depth>32)return ctx.out('Choose a smaller folder.','err');
    const node=readSessionNode(ctx.g,s,path);if(!node)continue;
    if(tree)rows.push('  '.repeat(depth)+label+(node.t==='d'&&label!=='/'?'/':''));
    if(node.t==='f')bytes+=sessionMetadata(ctx.g,s,path).size;
    else{
      const names=Object.keys(node.c);
      if(stack.length+names.length+visited>2000)return ctx.out('Choose a smaller folder.','err');
      for(const name of names.sort().reverse())stack.push([(path==='/'?'':path)+'/'+name,name,depth+1]);
    }
  }
  ctx.out(tree?rows.join('\n'):bytes+' bytes  '+r.abs);
}
function commandInfo(ctx,args,detail){
  if(args.length!==1)return ctx.out('Expected one command name.','err');
  const name=args[0],s=ctx.sh.sess,alias=aliases(ctx.g,s)[name];
  if(alias)return ctx.out(name+' = '+alias);
  const cmd=resolveCommand(ctx.g,s,name);
  if(!cmd||s.kind==='file'&&!cmd.file)return ctx.out(name+': unavailable','err');
  const where=BIN.includes(name)?'/bin/'+name:Object.hasOwn(COMMANDS,name)?'shell built-in':installedCommand(ctx.g,s,name)?.path;
  ctx.out(detail?name+' · '+where+'\n'+cmd.usage+'\n'+cmd.help:where);
}
function aliases(g,s){
  if(!localCommandContext(g,s)||s.user!==g.p.user)return Object.create(null);
  const map=Object.create(null);
  for(const [name,text] of Object.entries(g.p.textAliases||{}).slice(0,32)){
    if(validAlias(name,text,g,s)&&!installedCommand(g,s,name))map[name]=text;
  }
  return map;
}
const coverageWrites=['save','retry','send'];
const inquiryWrites=['checkin','brief','accept','file','read','cite','refer'];
const inquiryVerbs=['contacts','checkin','brief','leads','refer','accept','file','docket','archive','read','police','cite'];
const stamp=minute=>fmt(minute).long+' '+fmt(minute).time;
function evidenceDesk(ctx,args){
 const {g}=ctx,[verb,key,ref,delay,finding,route]=args;
 const err=t=>ctx.out(t,'err');
 if(verb==='police'){
  if(args.length!==1)return err('Usage: inquiries police');
  const seen=new Set((g.s.investigations?.incidents||[]).map(x=>x.id));
  const rows=discoveredReports(g).filter(x=>seen.has(x.id));
  if(!rows.length&&!ctx.piping)ctx.out('No incident reports read yet. Use inquiries archive.','dim');
  for(const x of rows)ctx.out(x.id+'  '+stamp(x.minute)+'  '+x.text);
  return;
 }
 if(verb==='archive'||verb==='read'){
  if(!g.livingFullInternet()||!hostingStatus(g,dispatchHost(g)).ok)return err('Dispatch unavailable.');
  const archive=dispatchArchive(g);
  if(verb==='archive'){
   if(args.length!==1)return err('Usage: inquiries archive | grep WORD');
   for(const r of archive)ctx.out(r.id+'  '+stamp(r.minute)+'  '+r.report);
   if(!ctx.piping)ctx.out(archive.length?'Open a report with inquiries read REF.':'No recent incident reports.','dim');
   return;
  }
  if(args.length!==2)return err('Usage: inquiries read REF');
  const r=archive.find(x=>x.id===key.toUpperCase());
  if(!r||!observePublicReport(g,r.id,r.report))return err('Report unavailable. Check inquiries archive.');
  ctx.out(r.id+'  '+stamp(r.minute)+'  '+r.report);
  return ctx.out('Saved to reading history. Use inquiries police to review.','dim');
 }
 if(!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return err('City Directory unavailable.');
 const rows=policeDocket(g);
 if(verb==='docket'){
  if(args.length!==1)return err('Usage: inquiries docket');
  for(const c of rows){
   const status=c.citation?'Filed '+c.citation.report+'  $'+c.citation.fee+'  '+(c.citation.route==='dispatch'?(c.citation.edition!=null?'Published':'Awaiting Dispatch'):'Desk only'):'Open $55  due '+stamp(c.minute+10*DAY);
   ctx.out(c.source.id+'  '+status+'  reported '+stamp(c.minute)+'  response '+(c.response?stamp(c.response.minute):'none')+'  '+c.report);
  }
  if(!ctx.piping)ctx.out(rows.length?'Compare with inquiries archive. Type help inquiries for filing.':'No recent closed incidents. Check inquiries archive for developing stories.','dim');
  return;
 }
 if(args.length!==5&&args.length!==6)return err('Usage: inquiries cite DOCKET REF MINUTES|none unattributed|identified [desk|dispatch]');
 const docket=rows.find(c=>c.source.id.toLowerCase()===key.toLowerCase())?.source.id;
 return ctx.out(fileChronology(g,{docket,ref,delay,finding,route}));
}
function validAlias(name,text,g,s){
  if(!/^[a-z][a-z0-9_-]{0,23}$/.test(name)||['constructor','prototype'].includes(name)||Object.hasOwn(COMMANDS,name)||typeof text!=='string'||text.length>256||/[>\r\n]/.test(text))return false;
  const [source,verb]=parse(text);
  if(!SOURCES.includes(source)||source==='inquiries'&&inquiryWrites.includes(verb)||source==='coverage'&&coverageWrites.includes(verb))return false;
  try{
    for(const [cmd] of textPlan(text)?.parts.slice(1)||[]){
      if(FILTERS.includes(cmd))continue;
      if(Object.hasOwn(COMMANDS,cmd))return false;
      const installed=installedCommand(g,s,cmd);
      if(!installed)return false;
      const pkg=readExecutable(g,installed.path,s);
      if(!pkg.ok||filterProblem(pkg.program))return false;
    }
    return true;
  }catch{return false;}
}
export function expandAlias(g,s,line){
  const first=line.match(/^\s*([a-z][a-z0-9_-]*)(?=\s|$)/);
  if(!first||Object.hasOwn(COMMANDS,first[1])||!Object.hasOwn(g.p.textAliases||{},first[1]))return line;
  const text=aliases(g,s)[first[1]];
  return text?text+line.slice(first[0].length):line;
}
function editAlias(ctx,remove){
  const {g,sh}=ctx;
  if(sh.sess.user!==g.p.user)return ctx.out('Use your regular desktop account.','err');
  const map=aliases(g,sh.sess),spec=(ctx.line||'').trim().replace(/^\S+\s*/,'');
  if(!spec&&!remove){
    const names=Object.keys(map).sort();
    if(!names.length)ctx.out('No aliases. Try alias rent="receipts | grep -i rent"','dim');
    for(const k of names)ctx.out(k+' = '+map[k]);
    return;
  }
  if(remove){
    if(!Object.hasOwn(g.p.textAliases||{},spec))return ctx.out('No such alias.','err');
    delete g.p.textAliases[spec];ctx.out('Removed '+spec);return;
  }
  const match=spec.match(/^([a-z][a-z0-9_-]*)=(["'])(.+)\2$/);
  if(!match||!validAlias(match[1],match[3],g,sh.sess)||installedCommand(g,sh.sess,match[1]))
    return ctx.out('Use a free name and a read-only text command. Example: alias rent="receipts | grep -i rent"','err');
  const saved=g.p.textAliases??={};
  if(!Object.hasOwn(saved,match[1])&&Object.keys(saved).length>=32)return ctx.out('Remove an alias first (32 saved).','err');
  saved[match[1]]=match[3];ctx.out(match[1]+' = '+match[3]);
}

// Session values are private to a terminal and user. Values are substituted
// into arguments after parsing, so their contents never become operators.
const environments=new WeakMap();
function variables(s){
  let users=environments.get(s);
  if(!users){users=new Map();environments.set(s,users);}
  if(!users.has(s.user))users.set(s.user,Object.create(null));
  return users.get(s.user);
}
function defaults(s){
  return {USER:s.user,HOSTNAME:s.m.host,HOME:s.user==='root'?'/root':'/home/'+s.user,PWD:s.cwd};
}
function expandWord(s,token){
  const value=parse(token)[0];
  if(!s?.local||token.startsWith("'")||!value.includes('$'))return value;
  const values={...defaults(s),...variables(s)};
  return value.replace(/\$(?:\{([A-Za-z_][\w]*)\}|([A-Za-z_][\w]*))/g,(_,a,b)=>{
    const key=a||b;
    if(!Object.hasOwn(values,key))throw Error('Unknown variable $'+key);
    return values[key];
  });
}
export function shellArgs(line,s){
  const [name,...args]=parse(line);
  if(!s.local||!line.includes('$')||!(SOURCES.includes(name)||['edit','cd','stat'].includes(name)))return args;
  return line.match(/"[^"]*"|'[^']*'|\S+/g).slice(1).map(t=>expandWord(s,t));
}
function setVariable(ctx,remove){
  const s=ctx.sh.sess,vars=variables(s),raw=ctx.line.trim().replace(/^\S+\s*/,'');
  const match=remove?raw.match(/^([a-zA-Z_][\w]{0,31})$/):raw.match(/^([a-zA-Z_][\w]{0,31})=("[^"]*"|'[^']*'|[^\s"']*)$/);
  if(!match)return ctx.out(remove?'usage: unset NAME':'usage: export NAME="value"','err');
  const key=match[1];
  if(Object.hasOwn(defaults(s),key)||key==='__proto__')return ctx.out(key+' is reserved.','err');
  if(remove){delete vars[key];return;}
  if(!Object.hasOwn(vars,key)&&Object.keys(vars).length>=32)return ctx.out('Unset a variable first (32 maximum).','err');
  const value=match[2]?expandWord(s,match[2]):'';
  if(key==='PROMPT'&&!['classic','compact','clock'].includes(value))return ctx.out('Use export PROMPT=classic, compact or clock.','err');
  if(value.length>512)return ctx.out('Values are limited to 512 characters.','err');
  vars[key]=value;
}

// Preserve the full identity for elevated and off-desktop sessions.
export function terminalPrompt(g,sh){
  const p=sh.prompt(),s=sh.sess;
  if(!localCommandContext(g,s)||s.user!==g.p.user||p.kind==='file'||p.user==='root')return p;
  const style=variables(s).PROMPT;
  if(style==='compact')return {...p,compact:true};
  if(style==='clock')return {...p,time:fmt(g.clock.min).time};
  return p;
}

function selectFields(ctx,args){
  let delimiter='\t',fields=null;
  while(args[0]==='-d'||args[0]==='-f'){
    const [flag,value]=args;args=args.slice(2);
    if(flag==='-d')delimiter=value;else fields=value;
    if(!value)break;
  }
  if(!delimiter||[...delimiter].length!==1||!fields||!/^\d+(,\d+)*$/.test(fields)||fields.length>128)
    return ctx.out('usage: cut [-d separator] -f 1,2 [file]','err');
  const indices=[...new Set(fields.split(',').map(Number))];
  if(indices.some(n=>n<1||n>2048))return ctx.out('Field numbers must be 1–2048.','err');
  let input=ctx.stdin;
  if(input===undefined&&args.length===1){
    const r=readable(ctx,args[0]);if(!r)return;
    if(r.n.t!=='f'||r.n.x)return ctx.out('Readable text files only.','err');
    input=r.n.c;
  }else if(input===undefined||args.length)return ctx.out('Provide one file or pipe input.','err');
  if(input.length>131072)return ctx.out('Text exceeds 128K characters.','err');
  ctx.out(linesOf(input).map(line=>{
    if(!line.includes(delimiter))return line;
    const row=line.split(delimiter);
    return indices.filter(i=>i<=row.length).map(i=>row[i-1]).join(delimiter);
  }).join('\n'));
}

function localResources(ctx,mode){
  const {g,sh}=ctx,s=sh.sess;
  if(!localCommandContext(g,s)||!sessionLive(g,s))return ctx.out('Use your own desktop terminal.','err');
  const q=g.resourceSnapshot(s.m.lan,false);
  if(!q)return ctx.out('Resource Monitor unavailable.','err');
  if(mode==='free'){
    ctx.out('RAM (GB)   Total   Used   Available');
    ctx.out('           '+[q.hardware.ram,q.ram,Math.max(0,q.hardware.ram-q.ram)].map(n=>pad(n.toFixed(2),7)).join(' '));return;
  }
  ctx.out('CPU '+q.cpu+'%   GPU '+q.gpu+'%   RAM '+q.ram.toFixed(2)+' / '+q.hardware.ram+' GB   Network '+q.net+' Mbps','hi');
  ctx.out(pad('ID',20)+pad('CPU',8)+pad('GB',8)+'Activity','dim');
  const rows=mode==='top'?[...q.rows].sort((a,b)=>b.cpuPct-a.cpuPct||b.ram-a.ram):q.rows;
  for(const r of rows){
    const job=String(r.id).startsWith('task:visual-program:')?g.programs.find(r.id.slice(5)):null;
    const own=job&&!job.session;
    ctx.out(pad(own?job.id:r.id,20)+pad(r.cpuPct+'%',8)+pad(r.ram.toFixed(2),8)+r.name+(own?' · '+job.status:''));
  }
}

// An editor holds an exact disk, session, parent and file revision. Saving a
// copy can recover a draft after another window changed the original.
export function openDraft(ctx,name){
  const {g,sh}=ctx,s=sh.sess,user=s.user,m=s.m,home=user==='root'?'/root':'/home/'+user;
  const absolute=value=>normalize(value,s.cwd,home);
  const check=path=>{
    if(sh.sess!==s||s.user!==user||s.m!==m||!localCommandContext(g,s)||!sessionLive(g,s))
      throw Error('The original desktop session is no longer available.');
    if(!path.startsWith(home+'/'))throw Error('Choose a text file in your home folder.');
    const [dir,leaf]=parentOf(path),folder=readSessionNode(g,s,dir);
    if(folder?.t!=='d'||!leaf||!canModifyNode(g,s,dir))throw Error('Choose a writable folder.');
    const node=readSessionNode(g,s,path);
    if(Object.hasOwn(folder.c,leaf)&&(!node||node.t!=='f'||node.x||!canModifyNode(g,s,path)))
      throw Error('Choose a writable text file.');
    return {folder,node};
  };
  let path=absolute(name),{folder,node}=check(path),text=node?.c??'',modified=node?.modified;
  if(text.length>131072)throw Error('Text exceeds 128K characters.');
  return {
    get path(){return path;},get text(){return text;},get fresh(){return !node;},
    save(value,copyName=null){
      if(value.length>131072)throw Error('Text exceeds 128K characters.');
      const copy=copyName!==null,target=copy?absolute(copyName):path,now=check(target);
      if(copy&&now.node)throw Error('That file exists. Choose a new name.');
      if(!copy&&(now.folder!==folder||now.node!==node||(node&&(node.c!==text||node.modified!==modified))))
        throw Error('File changed elsewhere. Save a copy under a new name.');
      const ok=now.node?writeSessionFile(g,s,target,now.node,value):createSessionNode(g,s,target,'f',value).ok;
      if(!ok)throw Error('Unable to save. Check the name and permissions.');
      path=target;folder=now.folder;node=readSessionNode(g,s,path);modified=node.modified;text=value;
      return path;
    }
  };
}

export const COMMANDS = {
  export:{group:'system',usage:'export NAME="value"',help:'Set a text variable in this terminal. Try export DIR="$HOME/Documents" or export PROMPT=compact, clock or classic.',run(ctx){setVariable(ctx,false);}},
  unset:{group:'system',usage:'unset NAME',help:'Forget a terminal variable.',run(ctx){setVariable(ctx,true);}},
  cut:{group:'files',file:true,usage:'cut [-d separator] -f 1,2 [file]',help:'Select numbered fields. The default separator is a tab.',run:selectFields},
  nl:{group:'files',file:true,usage:'nl [file]',help:'Number lines of text.',run(ctx,args){
    let text=ctx.stdin;
    if(text===undefined&&args.length===1){
      const r=readable(ctx,args[0]);if(!r)return;
      if(r.n.t!=='f'||r.n.x)return ctx.out('Readable text files only.','err');
      text=r.n.c;
    }else if(text===undefined||args.length)return ctx.out('Provide one file or pipe input.','err');
    if(text.length>131072)return ctx.out('Text exceeds 128K characters.','err');
    ctx.out(linesOf(text).map((x,i)=>String(i+1).padStart(5)+'  '+x).join('\n'));
  }},
  free:{group:'system',usage:'free',help:'Show total, used and available memory.',run(ctx){localResources(ctx,'free');}},
  top:{group:'system',usage:'top [-w]',help:'Show local processes by CPU and RAM. Use -w for live monitoring and program controls.',run(ctx,args=[]){
    if(!args.length)return localResources(ctx,'top');
    if(args.length!==1||args[0]!=='-w'||ctx.piping||!ctx.monitor)return ctx.out('Run top -w on its own in Terminal.','err');
    const {g,sh}=ctx,s=sh.sess,user=s.user;
    const valid=()=>sh.sess===s&&s.user===user&&localCommandContext(g,s)&&sessionLive(g,s);
    const read=()=>{
      if(!valid())return null;
      const q=g.resourceSnapshot(s.m.lan,false);if(!q)return null;
      for(const row of q.rows){
        if(!String(row.id).startsWith('task:visual-program:'))continue;
        const job=g.programs.find(row.id.slice(5));
        if(job&&!job.session)row.program=job;
      }
      return q;
    };
    const control=(id,op)=>{
      if(!valid()||!['pause','resume'].includes(op))return false;
      const job=g.programs.find(id);
      return !!job&&!job.session&&g.programs[op](job);
    };
    return ctx.monitor(read,control);
  }},
  output:{group:'system',usage:'output <program id>',help:'Print completed local Method output as text. Use programs for run IDs.',run(ctx,args){
    const job=args.length===1&&ctx.g.programs.find(args[0]);
    if(!job||job.session)return ctx.out('Use programs to find a local run.','err');
    if(job.status!=='finished'||!job.result?.ok)return ctx.out('This run has no completed output.','err');
    for(const line of job.result.output||[])ctx.out(String(line));
  }},
  edit:{group:'files',usage:'edit <path>',help:'Edit a text file in your home folder. Ctrl+S saves. Escape closes.',run(ctx,args){
    if(args.length!==1||!args[0])return ctx.out('usage: edit <path>','err');
    return ctx.openEditor(openDraft(ctx,args[0]));
  }},
  alias:{group:'system',usage:'alias [name="text command"]',help:'Save a personal shortcut. Try alias rent="receipts | grep -i rent".',run(ctx){editAlias(ctx,false);}},
  unalias:{group:'system',usage:'unalias <name>',help:'Remove a saved shortcut.',run(ctx){editAlias(ctx,true);}},
  which:{group:'system',usage:'which <name>',file:true,help:'Locate an available command.',run(ctx,args){commandInfo(ctx,args,false);}},
  type:{group:'system',usage:'type <name>',file:true,help:'Show a command source, syntax and description.',run(ctx,args){commandInfo(ctx,args,true);}},
  env:{group:'system',usage:'env',file:true,help:'Print the current session environment.',run(ctx){
    const s=ctx.sh.sess;
    ctx.out(Object.entries({...defaults(s),...(s.local?variables(s):{})}).map(([k,v])=>k+'='+v).join('\n'));
  }},
  tree:{group:'files',usage:'tree [path]',file:true,help:'Display a readable folder tree.',run(ctx,args){diskSummary(ctx,args,true);}},
  du:{group:'files',usage:'du [path]',file:true,help:'Total bytes in readable files.',run(ctx,args){diskSummary(ctx,args,false);}},
  file:{group:'files',usage:'file <path>',file:true,help:'Identify a folder, text file or binary.',run(ctx,[path]){
    if(!path)return ctx.out('usage: file <path>','err');
    const r=readable(ctx,path);if(r)ctx.out(path+': '+(r.n.t==='d'?'Folder':r.n.x?'Binary file':'Text file'));
  }},
  diff:{group:'files',usage:'diff <before> <after>',file:true,help:'Compare text by line number. Minus marks old lines and plus marks new ones.',run(ctx,args){
    if(args.length!==2)return ctx.out('usage: diff <before> <after>','err');
    const files=args.map(path=>readable(ctx,path));if(files.some(x=>!x))return;
    if(files.some(x=>x.n.t!=='f'||x.n.x||x.n.c.length>131072))return ctx.out('Choose two text files up to 128K characters each.','err');
    const [a,b]=files.map(x=>x.n.c.split('\n'));
    let count=0;
    for(let i=0;i<Math.max(a.length,b.length);i++){
      if(a[i]===b[i])continue;
      if(++count>200)return ctx.out('More than 200 differences. Choose shorter files.','err');
      if(i<a.length)ctx.out('- '+(i+1)+'  '+a[i]);
      if(i<b.length)ctx.out('+ '+(i+1)+'  '+b[i]);
    }
    if(!count&&!ctx.piping)ctx.out('Files are identical.','dim');
  }},
  sort:textFilter('sort','-r','Sort lines alphabetically. Use -r to reverse.'),
  uniq:textFilter('uniq','-c','Collapse adjacent duplicate lines. Use -c for counts.'),
  wc:textFilter('wc','-l','Count lines, words and bytes. Use -l for lines only.'),
  sales:{group:'system',usage:'sales',help:'List the latest 30 Planner Shop payments. Publish at citydirectory.net/studio/manage.',run(ctx){
    const rows=ctx.g.s.planShop?.sales||[];
    if(!rows.length&&!ctx.piping)ctx.out('No sales yet. Open citydirectory.net/studio/manage to publish a checklist.','dim');
    for(const r of rows){
      const d=fmt(r.minute);
      ctx.out(d.date+' '+d.time+'  '+r.id+'  $'+r.price+'  '+r.via+'  '+r.title);
    }
  }},
  coverage:{group:'system',usage:'coverage [offers | rivals | save DOMAIN | retry DOMAIN | send DOMAIN]',help:'Save a review summary for 24 hours. After a site outage, retry live before midnight for full pay or send the dated summary for half. Only one delivery pays. Manage at citydirectory.net/coverage.',run(ctx,args=[]){
    const g=ctx.g,slots=coverageCapacity(g),active=g.s.coverage?.active||[];
    if(coverageWrites.includes(args[0])){
      if(ctx.piping||ctx.viaAlias)return ctx.out('Run this action outside a pipeline or alias.','err');
      const c=active.find(x=>x.domain===args[1]?.toLowerCase());
      if(args.length!==2||!c)return ctx.out('Choose a domain from coverage.','err');
      return ctx.out(changeCoverage(g,'coverage-'+args[0],{org:c.org,version:g.s.coverage.version,day:Math.floor(g.clock.min/DAY)}));
    }
    if(args.length>1||args.length&&!['offers','rivals'].includes(args[0]))return ctx.out('Usage: coverage [offers | rivals]','err');
    if(args.length){
      if(!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return ctx.out('City Directory unavailable.','err');
      const offers=coverageOffers(g);
      if(args[0]==='rivals'){
        const rows=coverageMarket(g),bids=offers.filter(c=>c.bidder);
        if(!rows.length&&!bids.length&&!ctx.piping)ctx.out('No competing providers today.','dim');
        for(const c of bids)ctx.out('bid  '+c.name+'  '+g.world.sim.people[c.bidder]?.full+'  sign before '+fmt(c.decision*1440).date);
        for(const c of rows)ctx.out('awarded  '+c.name+'  '+c.by+'  '+c.reports+'/7 reports  through '+fmt(c.end*1440).date);
        return;
      }
      if(!offers.length&&!ctx.piping)ctx.out('No open agreements today.','dim');
      for(const c of offers)ctx.out((c.introduced?'Direct invitation  ':'')+c.name+'  $'+c.fee+'/day  '+c.count+' reviews  '+c.domain+'/reviews'+(c.bidder?'  sign before '+fmt(c.decision*1440).date:''));
      return;
    }
    if(!ctx.piping)ctx.out(slots+' wired slots · '+active.length+' agreements · $'+g.livingDailyCost()+'/day living costs · citydirectory.net/coverage');
    for(const [i,c] of active.entries())ctx.out((i+1)+'  '+c.name+'  '+(i<slots?'ready':'paused')+'  $'+c.paid+' received  through '+fmt(c.end*1440).date+'  '+c.status+'  '+c.domain+(usableSummary(g,c)?'  saved until '+stamp(c.snapshot.minute+DAY):'')+(c.outageDay===Math.floor(g.clock.min/DAY)?'  retry $'+c.fee+(usableSummary(g,c)?' or send $'+Math.floor(c.fee/2):''):''));
  }},
  books:{group:'system',usage:'books [week]',help:'List the last 40 practice entries or run books week for daily net income.',run(ctx,args=[]){
    const b=practiceBooks(ctx.g);
    if(args.length>1||args.length&&args[0]!=='week')return ctx.out('Usage: books [week]','err');
    if(args.length){
      for(const d of b.days)ctx.out(fmt(d.day*1440).date+'  fees $'+d.income+'  wages $'+d.wages+'  net $'+(d.income-d.wages));
      return;
    }
    if(!ctx.piping)ctx.out('Recorded fees $'+b.income+'  wages $'+b.wages+'  net $'+(b.income-b.wages)+'  held $'+b.held);
    for(const r of b.rows)ctx.out(fmt(r.minute).date+'  '+r.id+'  '+r.kind+'  $'+r.amount+'  '+r.label);
  }},
  payroll:{group:'system',usage:'payroll',help:'Show the latest 30 staff payments. Manage staffing at citydirectory.net/staff.',run(ctx){
    const rows=ctx.g.s.investigations?.office?.log||[];
    if(!rows.length&&!ctx.piping)ctx.out('No payments yet. Open citydirectory.net/staff to hire an assistant.','dim');
    for(const r of rows)ctx.out(fmt(r.minute).date+'  '+r.id+'  $'+r.amount+'  '+r.name+'  '+(r.caseId||'shift')+'  '+r.employer);
  }},
  openings:{group:'system',usage:'openings [role or employer]',help:'Search the City Employment Desk. Example: openings | grep nurse',run(ctx,args=[]){
    const g=ctx.g;
    if(!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return ctx.out('City Directory unavailable.','err');
    const q=args.join(' ').trim().toLowerCase();
    const rows=searchOpenings(jobOpenings(g),q);
    for(const o of rows)ctx.out(o.name+'  '+o.domain+'  '+o.roles.join(', '));
    if(!rows.length&&!ctx.piping)ctx.out('No matching employers today.','dim');
  }},
  inquiries:{group:'system',usage:'inquiries [ID | accept ID | file ID ref days | file ID ref new|assistance net [change]]',help:[
    'Private work: list cases or read accepted records. File rent with days prepaid. For a deposit give sender and net amount, plus the signed difference for repeat clients.',
    'inquiries contacts   Follow-up invitations and company requests',
    'inquiries checkin ID   Allow a former client to pass on your business address',
    'inquiries brief ID   Read the fixed sample. File with inquiries brief ID REF COUNT',
    'For staff lists give the first new reference and count of additions. For ratings give the first lowest-rated reference and count at two stars or less.',
    'inquiries leads   Find requests for employment leads. Compare employers with openings ROLE.',
    'inquiries refer ID DOMAIN   Email a vacancy to a resident who requested one',
    'inquiries docket   Police requests with incident and response times',
    'inquiries archive  Dispatch index. Filter with | grep WORD',
    'inquiries read REF   Open a Dispatch article',
    'inquiries police   Review articles already read, including offline',
    'inquiries cite DOCKET REF MINUTES|none unattributed|identified [desk|dispatch]',
    'Desk only by default. Add dispatch to publish the verified timeline anonymously in the next edition. Both pay $55.',
    'Use elapsed minutes across dates. Use none only when no response was logged.'
  ].join('\n'),run(ctx,args=[]){
    const g=ctx.g;
    if(inquiryWrites.includes(args[0])&&!(args[0]==='brief'&&args.length===2)&&(ctx.piping||ctx.viaAlias))return ctx.out('Run this action outside a pipeline or alias.','err');
    if(['archive','read','police','docket','cite'].includes(args[0]))return evidenceDesk(ctx,args);
    if(!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return ctx.out('City Directory unavailable.','err');
    if(args[0]==='contacts'){
      const rows=inquiryList(g).filter(c=>c.contact);
      for(const c of rows){
        const r=c.contact,status=contactStatus(g,c);
        ctx.out(c.id+'  '+status+'  '+(r.name||g.world.sim.people[c.person]?.full||'Former client')+
          (status==='Brief requested'?'  $'+r.fee:'')+(['Brief requested','Check in'].includes(status)?'  until '+stamp(r.until):''));
      }
      if(!ctx.piping)ctx.out(rows.length?'Use inquiries checkin ID to share your email or inquiries brief ID to read a request.':'No client invitations yet.','dim');
      return;
    }
    if(args[0]==='checkin'||args[0]==='brief'){
      const [action,key,ref,low]=args,id=key?.toUpperCase();
      if(action==='brief'&&args.length===2){
        const c=inquiryList(g).find(x=>x.id===id);
        if(!c||contactStatus(g,c)!=='Brief requested')return ctx.out('No open brief. Check inquiries contacts.','err');
        if(c.contact.kind==='team'){
          for(const [label,rows] of [['Before',c.openingTeam],['After',c.contact.rows]]){
            for(const x of rows)ctx.out(label+'  '+x.ref+'  '+x.name);
          }
          if(!ctx.piping)ctx.out('Use the first After reference missing from Before and count all additions. File with inquiries brief ID REF COUNT.','dim');
          return;
        }
        for(const x of c.contact.rows)ctx.out(x.ref+'  '+x.rating+'/5  '+stamp(x.minute)+'  '+x.product);
        if(!ctx.piping)ctx.out('File the first lowest-rated reference and count of reviews at two stars or less with inquiries brief ID REF COUNT.','dim');
        return;
      }
      if(args.length!==(action==='brief'?4:2))return ctx.out('Type help inquiries for filing instructions.','err');
      return ctx.out(contactAction(g,{action,id,ref,low}));
    }
    if(args[0]==='leads'){
      if(args.length!==1)return ctx.out('Usage: inquiries leads','err');
      const rows=leadCases(g).filter(c=>wantsLead(g,c)||c.application);
      for(const c of rows){
        const active=wantsLead(g,c);
        ctx.out(c.id+'  '+c.formerRole+'  '+(active?'Requested by '+stamp(c.leadUntil)+'  ':'')+(c.application?.status||''));
        if(active)for(const o of matchingOpenings(g,c))ctx.out('  '+o.domain+'  '+o.name);
      }
      if(!ctx.piping)ctx.out(rows.length?'Use inquiries refer ID DOMAIN to forward one public listing.':'No requests for job leads.','dim');
      return;
    }
    if(args[0]==='refer'){
      if(args.length!==3)return ctx.out('Usage: inquiries refer ID DOMAIN','err');
      const c=leadCases(g).find(x=>x.id===args[1].toUpperCase());
      const o=c&&matchingOpenings(g,c).find(x=>x.domain===args[2].toLowerCase());
      if(!o)return ctx.out('No matching request and opening. Check inquiries leads.','err');
      return ctx.out(forwardOpening(g,{id:c.id,org:o.id}));
    }
    const list=inquiryList(g);
    if(['accept','file'].includes(args[0])){
      const [verb,key,ref,finding,net,change]=args,c=list.find(x=>x.id===key?.toUpperCase());
      if(!c)return ctx.out('Choose a listed case ID.','err');
      const accept=verb==='accept';
      if(args.length!==(accept?2:c.rental?4:c.repeat?6:5))
        return ctx.out('Usage: inquiries '+verb+' '+c.id+(accept?'':c.rental?' ref days':' ref new|assistance net'+(c.repeat?' change':'')),'err');
      const message=payAction(g,accept?'pi-accept':'pi-file',{id:c.id,ref,days:finding,finding,net,change});
      return ctx.out(message);
    }
    if(!args.length){
      if(!ctx.piping)ctx.out('Private inquiries · inquiries contacts · inquiries leads · inquiries docket · help inquiries','dim');
      if(!list.length&&!ctx.piping)ctx.out('No private inquiries filed.','dim');
      for(const c of list)ctx.out(c.id+'  '+payStatus(g,c)+(c.rental?'  Garage advance':c.repeat?'  Returning client':c.referred?'  Referral':'')+'  $'+c.fee+'  citydirectory.net/inquiries?id='+c.id);
      return;
    }
    const c=list.find(x=>x.id===args[0].toUpperCase());
    if(args.length!==1||!c||payStatus(g,c)!=='Active')return ctx.out('Choose an active inquiry. Use inquiries accept ID to request records.','err');
    for(const d of payDocuments(c))for(const line of d.content.split('\n'))ctx.out(line);
  }},
  tickets:{group:'system',usage:'tickets [order ID]',help:'List City Directory work orders or read anonymous register slips. Try tickets Q1 | sort | uniq -c.',run(ctx,args=[]){
    const g=ctx.g;
    if(!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return ctx.out('City Directory unavailable.','err');
    const list=checkoutCases(g),active=openCheckout(g),privateJobs=clientOrders(g);
    if(args.length){
      const c=[...list,...privateJobs].find(x=>x.id===args[0].toUpperCase());
      if(args.length!==1||!c)return ctx.out('Choose an order ID from tickets.','err');
      for(const row of c.slips)ctx.out(row.ref+' '+row.amount);
      return;
    }
    for(const a of privateJobs)ctx.out(a.id+'  '+a.name+'  Private · '+auditStatus(g,a)+' $'+a.fee+' · largest sale and total · citydirectory.net/work?id='+a.id);
    if(!list.length&&!ctx.piping)ctx.out('No work orders yet. Retailers post checkout issues here.','dim');
    for(const c of list)ctx.out(c.id+'  '+c.name+'  '+(active===c?'Open $'+c.fee+' until '+fmt(c.deadline).long:'Closed')+'  citydirectory.net/work?id='+c.id);
  }},
  reconcile:{group:'system',usage:'reconcile <order ID> <repeated reference or largest sale> <total>',help:'Submit the unique order total to reopen a checkout. For a private batch use the largest sale and total of all four.',run(ctx,args){
    if(args.length!==3)return ctx.out(COMMANDS.reconcile.usage,'err');
    if(!hostingStatus(ctx.g,'citydirectory.net').ok)return ctx.out('City Directory unavailable.','err');
    ctx.out(reconcileCheckout(ctx.g,args[0].toUpperCase(),args[1],args[2]));
  }},
  bulletin:{group:'system',usage:'bulletin [following]',help:'Read public City Directory updates from the last seven days.',run(ctx,args=[]){
    if(!ctx.g.livingFullInternet())return ctx.out('City Directory needs full internet access.','err');
    if(args.length&&(args[0]!=='following'||args.length!==1))return ctx.out('usage: bulletin [following]','err');
    if(!hostingStatus(ctx.g,'citydirectory.net').ok)return ctx.out('City Directory is unavailable.','err');
    const rows=cityBulletin(ctx.g,args[0]==='following');
    if(!rows.length&&!ctx.piping)return ctx.out('No updates. Follow businesses in City Directory.','dim');
    for(const row of rows){
      const d=fmt(row.minute);
      ctx.out(d.date+' '+d.time+'  '+row.source+'  '+row.name+'  '+row.text.replace(/\s+/g,' ')+'  '+row.url);
    }
  }},
  receipts:{group:'system',usage:'receipts [search]',help:'Show the latest 40 recorded rent, electricity and shop payments.',run(ctx,args){
    const query=args.join(' ').toLowerCase();
    const rows=(ctx.g.p.receipts||[]).map(x=>{
      const d=fmt(x.minute);return d.date+' '+d.time+'  $'+x.amount+'  '+x.merchant+'  '+x.item;
    }).filter(line=>line.toLowerCase().includes(query));
    if(!rows.length&&!ctx.piping)return ctx.out('No matching receipts.','dim');
    for(const line of rows)ctx.out(line);
  }},
  agenda:{group:'system',usage:'agenda',help:'Show upcoming bills and lease dates from the calendar.',run(ctx){
    const rows=ctx.g.billingAgenda();
    if(!rows.length&&!ctx.piping)return ctx.out('No upcoming bills.','dim');
    for(const item of rows){const d=fmt(item.at);ctx.out(d.date+' '+d.time+'  '+item.label,item.urgent?'warn':'');}
  }},
  pipes:{group:'system',usage:'pipes',help:'Combine text utilities on this computer. Type pipes for examples.',run(ctx){
    ctx.out(['Separate each operator with spaces. Quote literal symbols.',
      'Start with tickets, cat, ls, find, tree, du, file, diff, env, echo, pwd, date, bulletin, receipts, agenda or a text filter.',
      'Filters: cut [-d separator] -f fields, nl, grep [-i] "text", sort [-r], uniq [-c], head or tail [-n count], wc [-l].',
      'Use > to replace a text file in your home folder or >> to append.',
      'receipts | grep -i rent > ~/rent.txt',
      'cat ~/rent.txt | wc -l',
      'agenda >> ~/notes.txt',
      'Use commands filters for installed Method stages. Ctrl+C cancels a running filter.',
      'echo coffee | taglines | sort',
      'ps | sort', 'output 3 > ~/results.txt',
      'bulletin following | grep Catalogue > ~/prices.txt'].join('\n'));
  }},
  help: {
    group: 'system', usage: 'help [command]', file: true,
    help: 'Lists commands, or explains one.',
    run(ctx, [c]) {
      if (c) {
        const cmd = resolveCommand(ctx.g,ctx.sh?.sess,c);
        if (!cmd) return ctx.out(`no help for "${c}"`, 'err');
        ctx.out(cmd.usage, 'hi');
        ctx.out(cmd.help);
        return;
      }
      const groups = { files: 'Files', system: 'System', net: 'Network & hacking', game: 'Work' };
      for (const [k, title] of Object.entries(groups)) {
        const rows = Object.entries(COMMANDS).filter(([name, cmd]) =>
          cmd.group === k &&
          commandAvailable(ctx.g, ctx.sh?.sess, name) &&
          !(cmd.item && !ctx.g.hasItem(cmd.item)) &&
          !(ctx.sh?.sess.kind === 'file' && !cmd.file) &&
          !(name === 'explorer' && ctx.sh && explorerError(ctx.g, ctx.sh.sess))
        );
        if (!rows.length) continue;
        ctx.out(`\n${title}`, 'accent');
        for (const [name, cmd] of rows) ctx.out('  '+name+' — '+cmd.help);
      }
      const custom=installedCommands(ctx.g,ctx.sh?.sess).filter(x=>!Object.hasOwn(COMMANDS,x.name));
      if(custom.length){ctx.out('\nInstalled commands','accent');for(const x of custom)ctx.out('  '+x.name+' · revision '+x.revision);}
      ctx.out('\n"help <command>" for details. Tab completes.', 'dim');
      if(ctx.sh?.sess?.local)ctx.out('Full offline reference: browse help.pos.local/terminal','dim');
    },
  },

  recovery:{
    group:'system',usage:'recovery [tools]',help:'Restore standard Prestige OS executables on your own computer (root required). Optional utilities are not restored.',
    run(ctx,[action]){const {g,sh}=ctx,s=sh.sess;if(action==='tools'){if(!s.local)return ctx.out('Local session required.','err');const r=g.livingResendTools();return ctx.out(r.err||r.message,r.err?'err':'ok');}if(!s.local||s.user!=='root'||!sessionLive(g,s))return ctx.out('Local administrator shell required.','err');
      const count=restoreNative(s.m.fs,g.clock.min);if(count===null)return ctx.out('/bin is not a folder. Rename the obstruction first.','err');ctx.out('Restored '+count+' standard utilities. Optional tools require their original installer.','ok');}
  },
  linklab: {
    group:'system',usage:'linklab [list | survey <number> | status | resolve <configuration|extend|compute|deep> | connect <number> | cancel]',file:true,
    help:'Offline Prestige OS utility for signal surveys and saved network passes.',
    run(ctx,[action,arg]){
      const g=ctx.g,aps=g.livingAccessPoints(),lab=g.linkStatus(),ap=aps[Number(arg)-1];
      if(!action||action==='list'){
        ctx.out('LINKLAB / NEARBY NETWORKS','accent');
        ctx.out(aps.length+' access points within range. Change street location in Network settings to discover more.','dim');
        aps.forEach((a,i)=>ctx.out((i+1)+'. '+a.name+' · '+linkDifficulty(a.security)+' · signal '+a.signal+'/4'+(a.security>2?'':g.linkKnown(a.id)?' · saved pass':' · survey available')));
        ctx.out('linklab survey <number> · linklab status · linklab resolve · linklab connect <number> · linklab cancel','dim');return;
      }
      if(action==='status'){
        if(!lab)return ctx.out('No active survey. Saved passes appear in linklab list.','dim');
        ctx.out((g.world.nets[lab.id]?.name||'Network')+' · '+lab.stage+' · '+lab.percent+'%','hi');
        if(lab.stage==='ready'&&lab.report){const q=lab.report;ctx.out('Link revision: '+q.revision);ctx.out('Signal quality: '+q.signal+'/4');ctx.out('Sample quality: '+q.quality+'% · Configuration exposure: '+q.exposure+'% · Resistance: '+q.resistance+'%');if(q.diagnostic)ctx.out(q.diagnostic,'dim');for(const method of q.methods)ctx.out(method.id+' · '+method.estimate+' game min · '+method.detail);}
        return;
      }
      const r=action==='survey'&&ap?g.linkStart(ap.id):action==='resolve'&&lab?g.linkSelect(lab.id,String(arg||'').toLowerCase()):action==='connect'&&ap?g.livingConnect(ap.id):action==='cancel'?g.linkCancel():{err:'Invalid selection. Type linklab list.'};
      ctx.out(r.err||r.message,r.err?'err':'ok');
    },
  },
  tutorial: {
    group:'system',usage:'tutorial [contract number | status | skip | resume | reset]',file:true,
    help:'Optional introductory guidance and contextual help for the current assignment.',
    run(ctx,[id]){
      const {g,sh}=ctx;
      if(['skip','resume','reset'].includes(id)){
        setGuidanceMode(g,id);
        ctx.out(id==='skip'?'Automatic introductory guidance disabled. Explicit tutorial help remains available.':'Introductory guidance enabled. Guidance reflects your current circumstances.','ok');
        if(id!=='skip')ctx.out(introGuidance(g).text,'dim');
        return;
      }
      const intro=introGuidance(g);
      if(id==='status'){ctx.out('Introductory guidance: '+(guidanceMode(g)==='off'?'disabled':intro.complete?'complete':'enabled'),'hi');ctx.out(intro.text,'dim');return;}
      if(!g.livingWorkReady()||g.s.busted){ctx.out(intro.text,'accent');return;}
      g.prepareStarterBoard();
      const j=id?g.jobById(Number(id)):g.s.jobs.active[0]||g.s.jobs.open[0];
      ctx.out('CONTRACT HELP','accent');
      if(id&&!j)return ctx.out('That contract is no longer available. Open Contracts to choose another.','warn');
      if(!j)return ctx.out('No suitable assignments right now. Check Contracts again later.','dim');
      ctx.out('#'+j.id+' · '+j.title+' · '+g.rewardText(j),'hi');
      const active=g.s.jobs.active.includes(j);
      ctx.out(j.desc);
      if(!active){ctx.out('Accept this assignment from Contracts or the jobs menu first.','dim');return;}
      if(!g.jobDoable(j)){ctx.out('This target changed and the original objective is no longer feasible. The contract can be cancelled without a penalty.','warn');return;}
      const easy=g.beginnerContract(j);
      ctx.out(easy?'Beginner route: the objective is reachable directly using your starter tools. No extra terminal or paid tool is needed.':'This assignment may require more advanced exploration. You can drop ordinary contracts without a reputation penalty.','dim');
      if(sh?.remote){
        const s=sh.sess;
        if(s.net.ip!==j.ip||s.m.lan!==j.lan)ctx.out('You are on a different machine from your objective ('+j.host+'). This session is not the destination. Use exit to return to your previous session; one terminal is enough.','warn');
        else if(s.kind==='file')ctx.out(j.type==='creds'&&s.user!=='root'?'File-only access as this user is insufficient for the credential objective. Return to the previous session and reconsider the available game options.':'File access allows reading permitted files and downloading the requested record, but cannot run remote programs.','warn');
        else ctx.out('You are on the requested machine. Review the contract objective and your current permissions.','ok');
      }else ctx.out('Start from the local terminal. The network owner shown by the registry may be a different member of the target household; match the machine name and LAN address in the assignment.','dim');
      ctx.out('If a vulnerability fails its requirements, it is not necessarily a usable route. File access and shell access are different. Use the contract details and POS Wiki to choose another approach.','dim');
      ctx.out('Ordinary contracts can be abandoned for free. Maximum heat disconnects sessions; documented incidents can lead to a recoverable Case Desk review.','dim');
    },
  },

  explorer: {group:'files',usage:'explorer',file:true,help:'Open a File Explorer pinned to this session.',run(ctx){const err=explorerError(ctx.g,ctx.sh.sess);if(err)return ctx.out(err,'err');if(!ctx.openExplorer)return ctx.out('File Explorer requires the desktop interface.','err');ctx.openExplorer(ctx.sh.sess);}},

  clear: { group: 'system', usage: 'clear', file: true, help: 'Clears the screen.', run(ctx) { ctx.clear(); } },

  map: {
    group: 'system', usage: 'map', file: true, help: 'Opens the map of computers and links you have discovered.',
    run(ctx) {
      if (ctx.openApp) { ctx.openApp('map'); ctx.out('Opening the network map...', 'dim'); }
      else ctx.out('The map needs the desktop interface.', 'err');
    },
  },

  time: {
    group: 'system', usage: 'time', file: true, help: 'The current system date and time.',
    run(ctx) { const f = ctx.g.timeText(); ctx.out(`${f.long}  ${f.time}`, 'accent'); },
  },

  browse: {
    group: 'net', usage: 'browse [address]', file: true, help: 'Opens the web browser, optionally at an address (e.g. browse webseek.net).',
    run(ctx, [url]) {
      if (!ctx.browse) return ctx.out('The browser needs the desktop interface.', 'err');
      ctx.browse(url);
      ctx.out(url ? `Opening ${url} ...` : 'Opening the browser...', 'dim');
    },
  },

  news: {
    group: 'game', usage: 'news [n]', file: true, help: 'The town newspaper. A new edition comes out every morning at 5am.',
    run(ctx, [n]) {
      const { g } = ctx;
      if (!g.s.news.length) return ctx.out('No editions yet. The first paper lands at 5am.', 'dim');
      if (n) {
        const ed = g.s.news[parseInt(n, 10) - 1];
        if (!ed) return ctx.out('no such edition', 'err');
        ed.read = true;
        ctx.out(`THE ${ed.town.toUpperCase()} DISPATCH`, 'hi');
        ctx.out(ed.date, 'dim');
        for (const it of ed.items) { ctx.out(`\n${it.h}`, 'accent'); ctx.out(it.b); }
        return;
      }
      ctx.out(`THE ${g.s.news[0].town.toUpperCase()} DISPATCH`, 'hi');
      g.s.news.forEach((ed, i) => ctx.out(`${ed.read ? ' ' : '*'} ${pad(i + 1, 3)}${ed.date}${i === 0 ? '  (latest)' : ''}`, ed.read ? 'dim' : ''));
      ctx.out('"news 1" reads the latest.', 'dim');
    },
  },

  history: {
    group: 'system', usage: 'history [search]', file: true, help: 'Search recent commands.',
    run(ctx,args=[]) {
      const q=args.join(' ').toLowerCase();
      ctx.history.map((h,i)=>({h,i})).filter(x=>x.h.toLowerCase().includes(q)).slice(-30)
        .forEach(({h,i})=>ctx.out(pad(i+1,4)+h,'dim'));
    },
  },

  hostname: {group:'system',usage:'hostname',file:true,help:'Prints the current computer name.',run(ctx){ctx.out(describeExecutionSession(ctx.sh.sess).host);}},
  id: {group:'system',usage:'id',file:true,help:'Shows the current user and access mode.',run(ctx){const s=describeExecutionSession(ctx.sh.sess);ctx.out(s.user+' · '+(s.user==='root'?'administrator':'standard user')+' · '+s.kind+' access');}},
  uname: {group:'system',usage:'uname',file:true,help:'Identifies the current operating system.',run(ctx){const m=ctx.sh.sess.m;ctx.out((m.isRouter?'Prestige Router':m.role==='server'?'Prestige OS Server':'Prestige OS Desktop')+' '+(m.kernelVer||m.routerVer||''));}},
  date: {group:'system',usage:'date',file:true,help:'Shows the current game date and time.',run(ctx){COMMANDS.time.run(ctx,[]);}},
  man: {group:'system',usage:'man <command>',file:true,help:'Displays command help.',run(ctx,args){COMMANDS.help.run(ctx,args);}},
  echo: {group:'system',usage:'echo [text...]',file:true,help:'Prints literal text.',run(ctx,args){ctx.out(args.join(' '));}},
  ps: {group:'system',usage:'ps',help:'Lists current process activity.',run(ctx){COMMANDS.processes.run(ctx,[]);}},
  su: {
    group:'system',usage:'su <user> <password>',help:'Changes account on the current computer using its account password.',
    async run(ctx,[user,password]){
      if(!needShell(ctx))return;
      const s=ctx.sh.sess;
      if(!user||!password)return ctx.out('usage: su <user> <password>','err');
      if(!await ctx.wait(350))return;
      const result=ctx.sh.switchUser(user,password);
      ctx.out(result.err||'Now operating as '+user+' on '+s.m.host+'.',result.err?'err':'ok');
    }
  },

  passwd: {
    group:'system',usage:'passwd <current-password> <new-password>',help:'Changes your current account password on the connected computer.',
    run(ctx,[old,next]){
      const s=ctx.sh.sess,g=ctx.g;if(!sessionLive(g,s)||s.kind!=='shell'||!g.devicePowered(s.net,s.m))return ctx.out('Live shell required.','err');
      if(!validGamePassword(next))return ctx.out('Choose a password of 4–48 non-space characters.','err');
      if(!authenticateVirtualAccount(s.m,s.user,old)){g.auditEvent?.(s,'failed');return ctx.out('Current password incorrect.','err');}
      if(!changeVirtualPassword(g,s.m,s.user,old,next))return ctx.out('Authentication record unavailable or invalid.','err');
      if(old!==next){g.auditEvent?.(s,'password');if(s.net.player)g.defenseRecheck?.();}ctx.out('Password changed.','ok');
    }
  },

  cypher: {
    group:'system',usage:'cypher <password>',help:'Creates a Prestige OS password hash.',
    run(ctx,[password]){if(!needShell(ctx))return;const hash=cypherVirtualPassword(ctx.g,password);ctx.out(hash||'Choose a password of 4–48 non-space characters.',hash?'ok':'err');}
  },

  whoami: { group: 'system', usage: 'whoami', file: true, help: 'Prints the user you are on this machine.', run(ctx) { ctx.out(ctx.sh.sess.user); } },

  package: {
    group:'system',usage:'package <file.pex>',help:'Inspect a package revision, dependencies and filter compatibility.',
    run(ctx,[path]){
      if(!needShell(ctx)||!path)return ctx.out('usage: package <file.pex>','err');
      const r=readExecutable(ctx.g,ctx.res(path),ctx.sh.sess);if(!r.ok)return ctx.out(r.error,'err');
      ctx.out(r.name+' · revision '+r.revision,'hi');
      const problem=filterProblem(r.program);
      ctx.out(problem?'Standalone · '+problem:'Terminal filter · stdin up to '+LIMITS.text+' characters','dim');
      ctx.out(r.requires.length?'Requires: '+r.requires.map(d=>d.name+'@'+d.minRevision+'+').join(', '):'No external application dependencies.');
    }
  },
  commands: {
    group:'system',usage:'commands [list | filters | depot | get <name> <id> | upgrade <name> <id> | build <package> <source.meth> | source <name> [new.meth] | install <name> <file.pex> | update <name> <file.pex> | remove <name>]',help:'Manage private executable commands on this computer.',
    run(ctx,[action='list',name,path]){
      const s=ctx.sh.sess,g=ctx.g;if(!needShell(ctx)||!sessionLive(g,s)||s.m.isRouter)return ctx.out('Live computer shell required.','err');
      if(['depot','get','upgrade','filters','source','build'].includes(action))return filterTools(ctx,action,name,path);
      if(action==='list'){const list=installedCommands(g,s).filter(x=>!Object.hasOwn(COMMANDS,x.name));if(!list.length)return ctx.out('No installed commands.','dim');for(const x of list)ctx.out(x.name+' · revision '+x.revision);return;}
      if(action==='install'||action==='update'){
        if(!name||!path||Object.hasOwn(COMMANDS,name))return ctx.out('Choose a non-built-in command name and executable path.','err');
        const r=(action==='update'?updateInstalledCommand:installCommand)(g,s,name,ctx.res(path));return ctx.out(r.ok?(action==='update'?'Updated ':'Installed ')+name:r.error,r.ok?'ok':'err');
      }
      if(action==='remove'){const r=removeCommand(g,s,name);return ctx.out(r.ok?'Removed '+name:r.error,r.ok?'ok':'err');}
      ctx.out('usage: '+COMMANDS.commands.usage,'err');
    }
  },
  run: {
    group:'system',usage:'run <file.pex> [name=value ...]',help:'Launch a packaged Prestige OS program on the current authorized computer. Use programs for output and input.',
    run(ctx,[path,...args]){
      if(!needShell(ctx)||!sessionLive(ctx.g,ctx.sh.sess)||ctx.sh.sess.m.isRouter)return ctx.out('Live computer shell required.','err');
      if(!path)return ctx.out('usage: run <file.pex> [name=value ...]','err');
      const abs=ctx.res(path),r=readExecutable(ctx.g,abs,ctx.sh.sess);if(!r.ok)return ctx.out(r.error,'err');
      const parsed=parseExecutableArgs(r.program,args);if(!parsed.ok)return ctx.out(parsed.error,'err');
      const started=startExecutable(ctx.g,abs,parsed.values,r.text,'',{session:ctx.sh.sess,interactive:true});
      ctx.out(started.ok?'Started '+started.job.id+' — use programs to view output.':started.error,started.ok?'ok':'err');
    }
  },
  programs: {
    group:'system',usage:'programs [open|output|history|pause|resume|stop|respond] [id] [text]',help:'List programs launched in this execution context, view output, submit input or control execution.',
    run(ctx,[action,id,...answer]){
      if(!needShell(ctx)||!sessionLive(ctx.g,ctx.sh.sess)||ctx.sh.sess.m.isRouter)return ctx.out('Live computer shell required.','err');
      const runtime=ctx.g.programs,s=ctx.sh.sess,visible=j=>s.local?!j.session:j.session===s;
      if(action==='open'){if(!s.local)return ctx.out('Program Manager is local.','err');ctx.openApp?.('programs');return;}
      if(!action){const jobs=runtime.list().filter(visible);if(!jobs.length)return ctx.out('No program runs.','dim');for(const j of jobs)ctx.out(j.id+' · '+j.label+' · '+j.status+' · '+j.steps+' steps');return;}
      const j=runtime.find(id);if(!j||!visible(j))return ctx.out('Program not found.','err');
      if(action==='respond'){const ok=runtime.respond(j,answer.join(' '));return ctx.out(ok?'Response accepted.':'Program is not awaiting input.',ok?'ok':'err');}
      if(action==='output'){ctx.out(j.label+' · '+j.status,'hi');if(j.result?.error)ctx.out(j.result.error,'err');if(j.status==='input')ctx.out('Input: '+j.inputPrompt,'hi');for(const line of j.result?.output||j.inspect?.()?.output||[])ctx.out(line);return;}
      if(action==='history'){ctx.out(j.label+' · recent checkpoints','hi');for(const h of j.history||[])ctx.out(h.steps+' · '+h.path+' · '+h.phase);return;}
      if(!['pause','resume','stop'].includes(action))return ctx.out('usage: programs [open|output|history|pause|resume|stop|respond] [id] [text]','err');
      const ok=runtime[action](j);ctx.out(ok?j.status:'Program cannot '+action+' in its current state.',ok?'ok':'err');
    }
  },
  software: {
    group:'system',usage:'software [open]',help:'Lists installed packages on the current machine. Open Software Center locally.',
    run(ctx,[arg]){
      const {g,sh}=ctx,s=sh.sess;
      if(!needShell(ctx)||!sessionLive(g,s))return;
      if(arg==='open'){
        if(!s.local)return ctx.out('Software Center is available on your own desktop.','err');
        if(ctx.openApp)ctx.openApp('software');
        return;
      }
      if(arg)return ctx.out('usage: software [open]','err');
      ctx.out('Installed software: '+s.m.host,'hi');
      for(const p of g.softwareInventory(s.net,s.m))ctx.out(pad(p.name,24)+pad(p.kind,16)+(p.state|| (p.active?'Running':'Installed'))+' | '+p.purpose);
    }
  },

  service: {
    group:'system',usage:'service [status|start|stop|maintenance|ready|repair] [name] [archive]',help:'Inspect or maintain Prestige OS service packages in the current authorized session.',
    run(ctx,[action='status',name,path]){
      const {g,sh}=ctx,s=sh.sess;
      if(!needShell(ctx)||!sessionLive(g,s))return;
      if(action==='status'){
        for(const row of sessionServiceRows(g,s))ctx.out(row.name+' '+row.version+' | '+row.state+' | '+row.reason);
        return;
      }
      const result=maintainVirtualService(g,s,action,name,path?ctx.res(path):null);
      ctx.out(result.err||result.message||'Service updated.',result.err?'err':'accent');
    }
  },
  netscope: {
    group:'system',usage:'netscope',item:'netscope',help:'Opens your read-only NetScope network monitor.',
    run(ctx){if(!ctx.g.hasItem('netscope'))return ctx.out('NetScope is not installed.','err');ctx.openApp('netscope');}
  },

  processes: {
    group:'system',usage:'processes',help:'Read-only process overview for the current computer.',
    run(ctx){
      const {g,sh}=ctx,s=sh.sess;
      if(!needShell(ctx))return;
      if(s.local)return localResources(ctx,'ps');
      if(s.net.player)return ctx.out('Use the local Resource Monitor for your own computer.','dim');
      if(s.m.isRouter)return ctx.out('Router process overview is unavailable.','err');
      const npc=g.npcSnapshot(s.net,s.m),q=g.remoteResourceSnapshot?.(s)||npc;
      ctx.out(s.m.host+' · '+(npc.active?'User active':'No active desktop user'),'hi');
      ctx.out('CPU '+q.cpu+'% · RAM '+q.ram.toFixed(2)+'/'+q.hardware.ram+' GB · GPU '+q.gpu+'%');
      for(const r of q.rows)ctx.out(pad(r.name,24)+pad(r.kind,14)+r.ram.toFixed(2)+' GB');
    }
  },

  status: {
    group: 'system', usage: 'status', file: true, help: 'Money, heat, gear and progress.',
    run(ctx) {
      const { g } = ctx;
      ctx.out(`Handle     ${g.p.user}`);
      ctx.out(g.livingRestricted()?'Network    Restricted access':g.livingAttachment()?.publicIp?`Public IP  ${g.livingAttachment().publicIp}`:'Network    Offline');
      ctx.out(`Balance    $${g.p.money}`, 'ok');
      if(g.showExactHeat)ctx.out(`Heat       ${'#'.repeat(g.p.heat)}${'.'.repeat(10 - g.p.heat)} ${g.p.heat}/10`, g.p.heat >= 6 ? 'err' : '');
      const legal=g.justiceStatus();ctx.out('Case       '+legal.label+' · '+legal.points+' evidence points'+(legal.hours==null?'':' · '+legal.hours+' hours remaining'),legal.restricted?'warn':'dim');
      ctx.out(`Contracts  ${g.s.jobs.done} done, ${g.s.jobs.active.length} active`);
      const items = g.p.items.map(id => (D.SHOP_ITEMS.find(i => i.id === id) || {}).name).filter(Boolean);
      ctx.out(`Gear       ${items.length ? items.join(', ') : 'stock tools'}`);
      ctx.out(`Rig        CPU ${g.spec('cpu').mult}x · GPU ${g.spec('gpu').mult}x · NET ${g.spec('net').mult}x · ${g.maxTerminals()} term`);
      if (ctx.sh.remote) ctx.out(`Chain      ${ctx.sh.sessions.map(s => s.m.host).join(' > ')}`, 'dim');
    },
  },

  save: { group: 'system', usage: 'save', file: true, help: 'Saves the current session. Changes are also saved after every command.', async run(ctx) { const ok = await ctx.g.save(); ctx.out(ok ? 'Saved.' : 'Could not save to local storage.', ok ? 'ok' : 'err'); } },

  newgame: {
    group: 'system', usage: 'newgame confirm', file: true, help: 'Deletes only the current profile and returns to the login screen.',
    async run(ctx, [c]) {
      if (c !== 'confirm') return ctx.out('This deletes the current profile. Type: newgame confirm', 'warn');
      if (!await ctx.g.wipeSave()) return ctx.out('Could not delete the current profile.', 'err');
      ctx.restart();
    },
  },

  // ---------------- files ----------------
  pwd: { group: 'files', usage: 'pwd', file: true, help: 'Prints the current folder.', run(ctx) { ctx.out(describeExecutionSession(ctx.sh.sess).folder); } },

  stat: {
    group:'files',usage:'stat <path>',file:true,help:'Shows permitted file properties and game-time timestamps.',
    run(ctx,[p]){
      const path=ctx.res(p||'.'),m=sessionMetadata(ctx.g,ctx.sh.sess,path);
      if(!m)return ctx.out('File unavailable or permission denied.','err');
      const date=v=>v==null?'Unknown (legacy)':fmt(v).long+' '+fmt(v).time;
      ctx.out(path,'hi');ctx.out(m.type+' · owner '+m.owner+' · '+(m.public?'Public read':'Private')+(m.size==null?'':' · '+m.size+' bytes'));
      ctx.out('Created: '+date(m.created));ctx.out('Modified: '+date(m.modified));
    }
  },

  ls: {
    group: 'files', usage: 'ls [-l] [path]', file: true, help: 'Lists a folder. -l shows owner and access.',
    run(ctx, args) {
      const long = args.includes('-l') || args.includes('-la');
      const p = args.find(a => !a.startsWith('-')) || '.';
      const r = readable(ctx, p);
      if (!r) return;
      if (r.n.t === 'f') return ctx.out(p);
      const names = Object.keys(r.n.c).sort();
      if(ctx.piping&&!long)return ctx.out(names.map(k=>k+(r.n.c[k].t==='d'?'/':'')).join('\n'));
      if (!names.length) return ctx.piping?undefined:ctx.out('(empty)', 'dim');
      if (long) {
        for (const k of names) {
          const n = r.n.c[k];
          const perm = (n.t === 'd' ? 'd' : '-') + (n.p ? 'r--' : '---') + (n.x ? 'x' : '-');
          const path=(r.abs==='/'?'':r.abs)+'/'+k,meta=sessionMetadata(ctx.g,ctx.sh.sess,path);
          const stamp=meta?.modified==null?'—':fmt(meta.modified).date+' '+fmt(meta.modified).time;
          ctx.out(`${perm}  ${pad(n.o,9)}${pad(meta?.size??'—',7)}${pad(stamp,19)}${k}${n.t==='d'?'/':''}`,n.t==='d'?'accent':'',fileTouch(ctx,path,n,'Use'));
        }
      } else {
        ctx.out(names.map(k => r.n.c[k].t === 'd' ? k + '/' : k).join('  '),'',names.flatMap(k=>fileTouch(ctx,(r.abs==='/'?'':r.abs)+'/'+k,r.n.c[k],k)));
      }
    },
  },

  cd: {
    group: 'files', usage: 'cd [path]', file: true, help: 'Changes folder. "cd" alone goes home, "cd .." goes up.',
    run(ctx, [p]) {
      const r = readable(ctx, p || '~');
      if (!r) return;
      if (r.n.t !== 'd') return ctx.out(`${p}: not a folder`, 'err');
      ctx.sh.sess.cwd = r.abs;
    },
  },

  cat: {
    group: 'files', usage: 'cat <file>', file: true, help: 'Prints a file.',
    run(ctx, [p]) {
      if (!p) return ctx.out('usage: cat <file>', 'err');
      const r = readable(ctx, p);
      if (!r) return;
      if (r.n.t === 'd') return ctx.out(`${p}: is a folder`, 'err');
      if(ctx.piping)return r.n.x?ctx.out('Readable text files only.','err'):ctx.out(r.n.c);
      if (r.n.x) return ctx.out('(binary file)', 'dim');
      ctx.out(r.n.c || '(empty)', r.n.c ? '' : 'dim');
    },
  },

  head: {group:'files',usage:'head [-n count] <file>',file:true,help:'Displays the first lines of a readable text file.',run(ctx,args){showLines(ctx,args,false);}},
  tail: {group:'files',usage:'tail [-n count] <file>',file:true,help:'Displays the last lines of a readable text file.',run(ctx,args){showLines(ctx,args,true);}},
  grep: {
    group:'files',usage:'grep [-i] <literal> <file>',file:true,help:'Finds literal matching lines in a readable text file.',
    run(ctx,args){
      const insensitive=args[0]==='-i';if(insensitive)args=args.slice(1);
      if(ctx.piping){
        if(!args[0]||args.length!==(ctx.stdin===undefined?2:1))return ctx.out('Expected a search term and one input.','err');
        let input=ctx.stdin;
        if(input===undefined){
          const r=readable(ctx,args[1]);if(!r)return;
          if(r.n.t!=='f'||r.n.x)return ctx.out('Readable text files only.','err');
          input=r.n.c;
        }
        const fold=x=>insensitive?x.toLowerCase():x,q=fold(args[0]);
        return ctx.out(linesOf(input).filter(line=>fold(line).includes(q)).join('\n'));
      }
      const [needle,path]=args;if(!needle||!path)return ctx.out('usage: grep [-i] <literal> <file>','err');
      const r=readable(ctx,path);if(!r)return;
      if(r.n.t!=='f'||r.n.x)return ctx.out('Readable text files only.','err');
      const q=insensitive?needle.toLowerCase():needle;
      const matches=r.n.c.split('\n').flatMap((line,i)=>(insensitive?line.toLowerCase():line).includes(q)?[String(i+1)+': '+line]:[]);
      for(const line of matches.slice(0,200))ctx.out(line);
      if(matches.length>200)ctx.out('Showing first 200 matching lines.','dim');
      if(!matches.length)ctx.out('(no matches)','dim');
    }
  },
  find: {
    group:'files',usage:'find [path] [-name literal]',file:true,help:'Lists readable files and folders, optionally filtered by name.',
    run(ctx,args){
      const i=args.indexOf('-name'),needle=i<0?'':args[i+1];
      if(i>=0&&!needle)return ctx.out('usage: find [path] [-name literal]','err');
      const path=args[0]&&args[0]!=='-name'?args[0]:'.',r=readable(ctx,path);if(!r)return;
      const s=ctx.sh.sess,stack=[r.abs];let visited=0,shown=0;
      while(stack.length&&visited<2000&&shown<200){
        const abs=stack.pop(),n=readSessionNode(ctx.g,s,abs);visited++;if(!n)continue;
        if(!needle||parentOf(abs)[1].includes(needle)){ctx.out(abs,'',fileTouch(ctx,abs,n,'Use'));shown++;}
        if(n.t==='d')for(const name of Object.keys(n.c).sort().reverse())stack.push((abs==='/'?'':abs)+'/'+name);
      }
      if(stack.length)ctx.out('Result limit reached; narrow the folder or name.','dim');
    }
  },

  rm: {
    group:'files',usage:'rm [-r] <path>',help:'Deletes a permitted file or folder in a shell.',
    run(ctx,args){
      const p=args.find(a=>!a.startsWith('-'));
      if(!p)return ctx.out('usage: rm [-r] <path>','err');
      const abs=ctx.res(p),result=deleteSessionNode(ctx.g,ctx.sh.sess,abs,args.includes('-r'));
      ctx.out(result.err||'removed '+abs,result.err?'err':'dim');
    },
  },
  mkdir: {
    group:'files',usage:'mkdir <path>',help:'Makes a folder in a writable directory.',
    run(ctx,[p]){
      if(!p)return ctx.out('usage: mkdir <path>','err');
      const r=createSessionNode(ctx.g,ctx.sh.sess,ctx.res(p),'d');
      if(r.err)ctx.out(r.err,'err');
    },
  },
  touch: {
    group:'files',usage:'touch <file> [text...]',help:'Creates or edits a permitted text file.',
    run(ctx,[p,...text]){
      if(!p)return ctx.out('usage: touch <file> [text]','err');
      const {g,sh}=ctx,s=sh.sess,abs=ctx.res(p),n=readSessionNode(g,s,abs);
      if(n){
        if(!writeSessionFile(g,s,abs,n,text.join(' ')))ctx.out('Permission denied or not an editable text file.','err');
      }else{
        const r=createSessionNode(g,s,abs,'f',text.join(' '));
        if(r.err)ctx.out(r.err,'err');
      }
    },
  },

  cp: {
    group: 'files', usage: 'cp <from> <to>', help: 'Copies a file.',
    run(ctx, [a, b]) { copyMove(ctx, a, b, false); },
  },
  mv: {
    group: 'files', usage: 'mv <from> <to>', help: 'Moves or renames a file.',
    run(ctx, [a, b]) { copyMove(ctx, a, b, true); },
  },

  // ---------------- network ----------------
  ifconfig: {
    group: 'net', usage: 'ifconfig', help: 'Shows this machine\'s addresses.',
    run(ctx) {
      const a=ctx.sh.networkView();
      if(!a)return ctx.out('Public IP  (offline)\nLAN IP     (not attached)\nGateway    (none)');
      ctx.out(`Public IP  ${a.publicIp}\nLAN IP     ${a.lan}\nGateway    ${a.gateway}`,'',[touch('Public IP',null,a.publicIp),touch('LAN IP',null,a.lan),touch('Gateway',null,a.gateway)]);
    },
  },

  arp: {
    group: 'net', usage: 'arp', help: 'Lists the machines on this LAN.',
    run(ctx) {
      const a=ctx.sh.networkView();if(!a)return ctx.out('No connected LAN.','warn');
      recordObservation(ctx.g,'lan',a.publicIp,a.rows.map(m=>({address:m.lan,host:m.host,router:m.isRouter,self:m.self})));
      for(const m of a.rows)ctx.out(`${pad(m.lan,15)}${pad(m.host,14)}${m.isRouter?'router':m.self?'(this)':m.routed?'routed':m.segment||''}`,'',[touch('Inspect','nmap '+m.lan,m.lan)]);
    },
  },

  ping: {
    group: 'net', usage: 'ping <ip|domain>', help: 'Checks a host is reachable.',
    async run(ctx, [a]) {
      if (!a) return ctx.out('usage: ping <ip>', 'err');
      const loc = ctx.sh.locate(a);
      if (!await ctx.wait(500)) return;
      const live=ctx.sh.locate(a);
      if (!loc||!live||live.net!==loc.net||live.m!==loc.m) return ctx.out(`${a}: unreachable`, 'err');
      ctx.out(`${a} is up (${10 + (a.length * 7) % 80}ms)`, 'ok');
    },
  },

  whois: {
    group: 'net', usage: 'whois <domain|ip>', help: 'Public registry info for a network.',
    async run(ctx, [a]) {
      if (!a) return ctx.out('usage: whois <domain|ip>', 'err');
      const ip = W.resolveHost(ctx.g.world, a);
      if (!await ctx.wait(400)) return;
      if (!ip) return ctx.out(`${a}: no record`, 'err');
      const n = ctx.g.world.nets[ip];
      ctx.out(`Domain     ${n.domain || '(none)'}\nIP         ${n.ip}\nOwner      ${n.name}\nType       ${n.type}\nAdmin      ${n.admin.name}\nEmail      ${n.admin.email}\nSecurity   ${'*'.repeat(n.sec)}${'-'.repeat(5 - n.sec)} (${n.sec}/5)`,'',[touch('Inspect','nmap '+n.ip,n.ip),touch('Email',null,n.admin.email)]);
    },
  },

  nmap: {
    group: 'net', usage: 'nmap <ip|domain>', help: 'Scans which ports are open. On a public IP each port forwards to a LAN machine.',
    async run(ctx, [a]) {
      const { g } = ctx;
      if (!needShell(ctx)) return;
      if (!a) return ctx.out('usage: nmap <ip>', 'err');
      const loc = ctx.sh.locate(a);
      if (!loc) return ctx.out(`${a}: host unreachable`, 'err');
      ctx.out(`Starting nmap on ${a} ...`, 'dim');
      if (!await ctx.progress('scanning', 1.2, 'net')) return;
      const live=ctx.sh.locate(a);
      if(!live||live.net!==loc.net||live.m!==loc.m)return ctx.out('Connection changed.','err');
      const rows = [];
      if (loc.m) {
        if (loc.m.isRouter) rows.push(['0', 'router', loc.m.routerVer, loc.m.lan]);
        for (const s of loc.m.services) if(serviceOperational(loc.m,s))rows.push([s.port, s.name, s.ver, loc.m.lan]);
      } else {
        for (const [port, lan] of Object.entries(loc.net.fwd)) {
          const m = loc.net.machines.find(x => x.lan === lan);
          if(!g.devicePowered(loc.net,m))continue;
          const s = svcFor(m, +port);if(!s||!serviceOperational(m,s))continue;
          rows.push([port, s.name, s.ver, lan]);
        }
      }
      recordObservation(g,'services',a,rows.map(r=>({address:r[3],service:r[1],version:r[2]})),loc.m?null:loc.net.ip);
      recordKnownServices(g,loc,rows);
      if (!rows.length) ctx.out('All ports closed.', 'warn');
      else {
        ctx.out(`${pad('PORT', 6)}${pad('SERVICE', 8)}${pad('VER', 7)}LAN`, 'accent');
        for (const r of rows) ctx.out(`${pad(r[0], 6)}${pad(r[1], 8)}${pad(r[2], 7)}${r[3]}`,'',[touch('Scan','scan '+a+' '+r[0],String(r[0]))]);
      }
      if (!loc.m) ctx.out(`Router at this address. "scan ${a}" inspects it.`, 'dim');
    },
  },

  ssh: {
    group: 'net', usage: 'ssh <user>@<ip> <password> [port]', help: 'Logs in with a known password. Default port 22.',
    async run(ctx, [ua, pw, portArg]) {
      const { g } = ctx;
      if (!needShell(ctx)) return;
      const mt = /^([^@]+)@(.+)$/.exec(ua || '');
      if (!mt || !pw) return ctx.out('usage: ssh user@ip password [port]', 'err');
      const [, user, host] = mt;
      const port = parseInt(portArg || '22', 10);
      const loc = ctx.sh.locate(host);
      if (!loc) return ctx.out(`${host}: unreachable`, 'err');
      const m = g.machineForPort(loc.net, port, loc.m);
      if (!m || svcFor(m, port).name !== 'ssh') return ctx.out(`${host}:${port}: no ssh service`, 'err');
      if(ctx.expectedMapTarget&&deviceKey(g,loc.net,m)!==ctx.expectedMapTarget)return ctx.out('Saved route no longer identifies the selected computer.','err');
      ctx.out(`Connecting to ${host}:${port} ...`, 'dim');
      if (!await ctx.wait(900)) return;
      const current=ctx.sh.locate(host);
      if(!current||current.net!==loc.net||g.machineForPort(current.net,port,current.m)!==m||!sessionLive(g,ctx.sh.sess))return ctx.out('Connection changed.','err');
      if (!authenticateVirtualAccount(m,user,pw)) {
        g.auditEvent({net:loc.net,m,user,route:ctx.sh.auditRoute(loc.net,m)},'failed');
        return ctx.out('Access denied.', 'err');
      }
      ctx.sh.connect(loc.net, m, user, 'shell', 'ssh');
      rememberLogin(g,ctx.sh.sess,user,pw,host,port);
      ctx.out(`Connected to ${m.host} as ${user}.`, 'ok');
    },
  },

  scan: {
    group: 'net', usage: 'scan <ip> [port]  |  scan local', help: 'Looks for memory vulnerabilities in the library behind a port. No port = the router. "scan local" checks this machine\'s own libraries.',
    async run(ctx, [a, portArg]) {
      const { g } = ctx;
      if (!needShell(ctx)) return;
      let targets;
      if (a === 'local') {
        targets = libsOf(ctx.sh.sess.m);
        ctx.out(`Scanning ${targets.length} local libraries ...`, 'dim');
      } else {
        const t = target(ctx, a, portArg);
        if (t.err) return ctx.out(t.err, 'err');
        targets = [t];
        ctx.out(`Connecting to ${t.lib} on ${a}${t.port ? ':' + t.port : ''} ...`, 'dim');
      }
      for (const t of targets) {
        if (!await ctx.progress(`${t.lib} ${t.ver}`, 1.4 + Math.random() * 1.2, 'net')) return;
        if(a!=='local'){const live=target(ctx,a,portArg);if(live.err||live.net!==t.net||live.m!==t.m||live.ver!==t.ver)return ctx.out('Connection changed.','err');}
        const vs = g.vulns(t.lib, t.ver);
        g.remember(t.lib, t.ver, vs);
        if (!vs.length) { ctx.out(`${t.lib} ${t.ver}: no vulnerabilities found`, 'warn'); continue; }
        ctx.out(`${t.lib} ${t.ver}: ${vs.length} found`, 'ok');
        for (const v of vs) {
          ctx.out(`  ${v.addr}  ${v.key}`, 'hi',[touch('Use','exploit '+(a==='local'?'local '+t.lib:a+' '+(t.port||'router'))+' '+v.addr+' '+v.key,v.addr+' '+v.key)]);
          if (g.hasItem('scanpro')) {
            if (!v.reqs.length) ctx.out('    no requirements', 'dim');
            for (const q of v.reqs) ctx.out('    ' + W.reqText(q), 'dim');
          }
        }
      }
      ctx.out(`Use: exploit ${a === 'local' ? 'local <lib>' : a + ' ' + (targets[0].port || 'router')} <addr> <key>`, 'dim');
    },
  },

  exploit: {
    group: 'net', usage: 'exploit <ip> <port|router> <addr> <key>\nexploit local <lib> <addr> <key>', help: 'Overflows a memory address found with scan. May open a shell or file access.',
    async run(ctx, [a, b, addr, key]) {
      const { g } = ctx;
      if (!needShell(ctx)) return;
      if (!a || !b || !addr || !key) return ctx.out('usage: exploit <ip> <port> <addr> <key>', 'err');
      let t;
      if (a === 'local') {
        const lib = libsOf(ctx.sh.sess.m).find(l => l.lib === b);
        if (!lib) return ctx.out(`${b}: no such library in /lib`, 'err');
        t = { net: ctx.sh.sess.net, m: ctx.sh.sess.m, lib: lib.lib, ver: lib.ver, local: true };
      } else {
        t = target(ctx, a, b);
        if (t.err) return ctx.out(t.err, 'err');
      }
      ctx.out(`Overflowing ${addr} in ${t.lib} ...`, 'dim');
      if (!await ctx.progress('injecting', 1.6, 'cpu')) return;
      if(a!=='local'){const live=target(ctx,a,b);if(live.err||live.net!==t.net||live.m!==t.m||live.ver!==t.ver)return ctx.out('Connection changed.','err');}
      const v = g.vulns(t.lib, t.ver).find(x => x.addr.toLowerCase() === addr.toLowerCase() && x.key === key);
      if (!v) return ctx.out('Exploit failed: nothing to overflow at that address.', 'err');
      // Active-user conditions are a snapshot, not a device power-state change.
      const targetState={...t.m,active:g.isActive(t.net,t.m)};
      const failed = v.reqs.filter(q => !W.reqMet(q, t.net, targetState));
      if (failed.length) {
        ctx.out('Exploit failed: target conditions not met.', 'err');
        if (g.hasItem('scanpro')) failed.forEach(q => ctx.out('  ' + W.reqText(q), 'dim'));
        else {const classes={users:'account configuration',active:'user activity',fwd:'network configuration'};ctx.out('  Unmet condition: '+[...new Set(failed.map(q=>classes[q.k]||'target configuration'))].join(', ')+'. Try a different discovered option; ScanPro can explain exact requirements. For contract help, type "tutorial".', 'dim');}
        return;
      }
      const user = W.landUser(t.m, v.level);
      g.learnResult(t.lib, t.ver, v.addr, `${v.result} as ${v.level}`);
      ctx.sh.connect(t.net, t.m, user, v.result, t.lib);
      if (v.result === 'shell') ctx.out(`Success. Shell opened on ${t.m.host} as ${user}.`, 'ok');
      else ctx.out(`Success. File access on ${t.m.host} as ${user}.\nYou can browse and read permitted files, not run programs. Use exit to return to your previous session; you do not need another terminal.`, 'ok');
      if (ctx.sh.traceRate()>0) ctx.out('Security monitoring has detected an unusual session.', 'warn');
    },
  },

  exploits: {
    group: 'net', usage: 'exploits', file: true, help: 'Your notes: every vulnerability you have scanned, and what it did.',
    run(ctx) {
      const db = ctx.g.p.db;
      const keys = Object.keys(db).sort();
      if (!keys.length) return ctx.out('Nothing yet. Scan something.', 'dim');
      for (const k of keys) {
        ctx.out(k.replace('@', ' '), 'accent');
        if (!db[k].length) ctx.out('  (clean)', 'dim');
        for (const v of db[k]) ctx.out(`  ${v.addr}  ${pad(v.key, 13)}${v.result || '?'}`);
      }
    },
  },

  decipher: {
    group: 'net', usage: 'decipher <hash | file>', file: true, help: 'Cracks a password hash, or every user:hash line in a file.',
    async run(ctx, [a]) {
      const { g } = ctx;
      if (!a) return ctx.out('usage: decipher <hash|file>', 'err');
      let items;
      if (/^[0-9a-f]{32}$/.test(a)) items = [['hash', a]];
      else {
        const r = readable(ctx, a);
        if (!r) return;
        items = r.n.c.split('\n').map(l => l.split(':')).filter(x => x.length === 2);
        if (!items.length) return ctx.out('no user:hash lines in that file', 'err');
      }
      for (const [u, h] of items) {
        const c = g.crackSeconds(h.trim());
        if (!c) { ctx.out(`${u}: not a hash I can crack`, 'err'); continue; }
        if (!await ctx.progress(`cracking ${u}`, c.work, 'gpu')) return;
        ctx.out(`${pad(u, 10)}=> ${c.pw}`, 'ok');
      }
    },
  },

  upload: {
    group:'net',usage:'upload <local-file> [remote-folder]',help:'Copies an existing file from your primary computer into a permitted remote folder.',
    async run(ctx,[source,folder]){
      if(!source)return ctx.out('usage: upload <local-file> [remote-folder]','err');
      const g=ctx.g,home='/home/'+g.p.user;
      const r=await uploadSessionFile(g,ctx.sh.sess,normalize(source,home,home),ctx.res(folder||'.'),ctx.progress);
      ctx.out(r.err||r.message,r.err?'err':'ok');
    }
  },

  get: {
    group: 'net', usage: 'get <path>', file: true, help: 'Downloads a file from the remote machine to ~/Downloads at home.',
    async run(ctx, [p]) {
      const { g } = ctx;
      if (!ctx.sh.remote) return ctx.out('You are already home. Use cp.', 'err');
      if (!p) return ctx.out('usage: get <path>', 'err');
      const r = readable(ctx, p);
      if (!r) return;
      if (r.n.t !== 'f') return ctx.out('only files can be downloaded', 'err');
      const result=await downloadSessionFile(g,ctx.sh.sess,r.abs,ctx.progress);
      ctx.out(result.err||result.message,result.err?'err':'ok');
    },
  },

  wipelog: {
    group: 'net', usage: 'wipelog', item: 'logwipe', help: 'LogWipe: removes your IP from a remote log with shell write permission.',
    async run(ctx) {
      const { g } = ctx;
      if (!g.hasItem('logwipe')) return ctx.out('command not found: wipelog (buy LogWipe in the shop)', 'err');
      if (!ctx.sh.remote) return ctx.out('Run this on a remote machine.', 'err');
      const s=ctx.sh.sess,path='/var/system.log',n=readSessionNode(g,s,path);
      if(!n||!canModifyNode(g,s,path)||n.t!=='f'||n.x)return ctx.out('LogWipe requires shell write permission on the log.','err');
      if (!await ctx.progress('scrubbing', 1.5, 'cpu')) return;
      if(readSessionNode(g,s,path)!==n||!canModifyNode(g,s,path))return ctx.out('Connection or log permissions changed.','err');
      const lines = n.c.split('\n');
      const keep = lines.filter(l => !l.includes(g.p.ip));
      if(!writeSessionFile(g,s,path,n,keep.join('\n')))return ctx.out('Log write denied.','err');
      ctx.out(`Removed ${lines.length - keep.length} lines.`, 'ok');
    },
  },

  exit: {
    group: 'net', usage: 'exit', file: true, help: 'Closes the current remote session or returns from local root to your normal account.',
    run(ctx) {
      const { g } = ctx;
      if(ctx.sh.exitLocalRoot?.())return ctx.out('Returned to '+g.p.user+'.','dim');
      const s = ctx.sh.disconnect();
      if (!s) return ctx.out('You are home. Nothing to exit.', 'dim');
      ctx.out(`Connection to ${s.m.host} closed.`, 'dim');
    },
  },

  // ---------------- work ----------------
  jobs: {
    group: 'game', usage: 'jobs [n] | jobs accept/drop/negotiate/remediate/request-record <n>', file: true, help: 'Contract board. Accept up to 3 at once.',
    run(ctx, [a, b]) {
      const { g } = ctx;
      const J = g.s.jobs;
      g.operationExpire();
      g.prepareStarterBoard();
      if(['accept','drop','negotiate','remediate','request-record'].includes(a)){
        const r=g.contractBoardAction(a,parseInt(b,10));
        ctx.out(r.err||r.message,r.err?'err':'ok');
        if(r.ok&&r.job){const j=r.job;ctx.out(j.desc);if(g.beginnerContract(j))ctx.out('Beginner assignment: direct route, starter tools, one terminal. Type "tutorial '+j.id+'" for contextual help.','dim');if(g.advancedJob(j))ctx.out(g.operationTime(j),'warn');}
        return;
      }
      if (a) {
        const j = g.jobById(parseInt(a, 10));
        if (!j) return ctx.out(`no contract #${a}`, 'err');
        ctx.out(`#${j.id} ${j.title}  ${g.rewardText(j)}`, 'hi');
        ctx.out(j.desc);
        ctx.out(g.beginnerContract(j)?'Difficulty: Beginner · one terminal, starter tools.':'Security rating is not a guarantee of difficulty. Type "tutorial '+j.id+'" for help.','dim');
        if(g.advancedJob(j))ctx.out(g.operationTime(j),'warn');
        return;
      }
      const line = j => `${g.beginnerContract(j)?'[Beginner] ':''}${j.sponsor?'[Private referral] ':''}#${pad(j.id, 4)}${pad(j.currency === 'crypto' ? 'Ƞ' + g.fmtNul(j.rewardNul) : '$' + j.reward, 9)}${'*'.repeat(j.sec)}${' '.repeat(6 - j.sec)}${j.title}\n      ${j.where} (${j.netType})`;
      if (J.active.length) { ctx.out('ACTIVE', 'accent'); J.active.forEach(j => ctx.out(line(j), 'ok',[touch('Details','jobs '+j.id,String(j.id))])); }
      ctx.out('OPEN', 'accent');
      if (!J.open.length) ctx.out('  (nothing right now)', 'dim');
      J.open.forEach(j => ctx.out(line(j),'',[touch('Details','jobs '+j.id,String(j.id))]));
      ctx.out('Stars indicate network security, not route difficulty. "jobs <n>" for details; "tutorial <n>" for help; "jobs drop <n>" to abandon an ordinary job without penalty.', 'dim');
    },
  },

  mailreport: {
    group:'game',file:true,usage:'mailreport <event> <client-email> "<conclusion>" <record> [record ...]',help:'Send an investigation report through Mail. Quote paths or conclusions containing spaces; use a visited event reference or local file path. Responses arrive after 1–2 hours or at the next business opening.',
    run(ctx,[event,recipient,conclusion,...records]){
      const refs=records.filter(x=>/^EV-[1-9][0-9]*$/.test(x)),files=records.filter(x=>!/^EV-[1-9][0-9]*$/.test(x));
      const result=sendPlayerMail(ctx.g,{intent:'investigation.submit',to:recipient,event,conclusion,references:refs.join('\n'),attachments:files.join('\n')});
      ctx.out(result.err||result.message,result.err?'err':'ok');
      if(result.ok)ctx.g.save();
    }
  },
  submit: {
    group: 'game', usage: 'submit <job> <answer>', file: true, help: 'Submit a contract answer. For investigation contracts, use a local evidence file, a visited event reference or supported conclusion. Mail also accepts investigation contract submissions.',
    run(ctx, [id, ...parts]) {
      const { g } = ctx;
      const j=g.jobById(parseInt(id,10));
      const ans=isWorldReview(j)?parts.join(' '):parts[0];
      const r=g.contractBoardAction('submit',parseInt(id,10),ans);ctx.out(r.err||r.message,r.err?'err':'ok');
    },
  },

  mail: {
    group: 'game', usage: 'mail [n]', file: true, help: 'Your inbox. "mail <n>" reads one.',
    run(ctx, [n]) {
      const { g } = ctx;
      if (n) {
        const m = g.s.mail.find(x => x.id === parseInt(n, 10));
        if (!m) return ctx.out('no such mail', 'err');
        m.read = true;
        ctx.out(`From: ${m.from}\nSubject: ${m.subject}\n${m.t}`, 'accent');
        ctx.out('\n' + m.body);
        return;
      }
      if (!g.s.mail.length) return ctx.out('Inbox empty.', 'dim');
      for (const m of g.s.mail.slice(0, 15)) ctx.out(`${m.read ? ' ' : '*'} ${pad(m.id, 4)}${pad(m.from, 10)}${m.subject}`, m.read ? 'dim' : '',[touch('Read','mail '+m.id,String(m.id))]);
    },
  },

  shop: {
    group: 'game', usage: 'shop | shop buy <id>', file: true, help: 'Buy better tools.',
    run(ctx, [a, id]) {
      const { g } = ctx;
      if (a === 'buy') {
        const r=g.buySoftware(id);
        return ctx.out(r.err||r.message,r.err?'err':'ok');
      }
      ctx.out(`Balance $${g.p.money}`, 'ok');
      for (const it of D.SHOP_ITEMS) {
        ctx.out(`${pad(it.id, 10)}${pad('$' + it.price, 7)}${it.name}${g.hasItem(it.id) ? '  [owned]' : ''}`, g.hasItem(it.id) ? 'dim' : 'hi');
        ctx.out(`          ${it.desc}`, 'dim');
      }
      ctx.out('"shop buy <id>" to purchase.', 'dim');
    },
  },

  rig: {
    group: 'game', usage: 'rig | rig buy <cpu|gpu|ram|net>', file: true, help: 'Your computer. Upgrade CPU, GPU, RAM and network.',
    run(ctx, [a, part]) {
      const { g } = ctx;
      if (a === 'buy') {
        if (!D.HARDWARE[part]) return ctx.out('Pick one of: cpu, gpu, ram, net', 'err');
        const res = g.upgrade(part);
        return ctx.out(res.err || res.ok, res.err ? 'err' : 'ok');
      }
      ctx.out(`Balance $${g.p.money}`, 'ok');
      for (const [key, h] of Object.entries(D.HARDWARE)) {
        const cur = h.tiers[g.p.hw[key]];
        const next = h.tiers[g.p.hw[key] + 1];
        const stat = h.unit === 'win' ? `${cur.terms} terminal${cur.terms > 1 ? 's' : ''}` : `${cur.mult}x`;
        ctx.out(`${pad(key, 5)}${pad(h.label, 9)}${cur.name}  (${stat})`, 'hi');
        ctx.out(`     ${h.affects}${next ? `  ->  next: ${next.name} $${next.price}` : '  (maxed)'}`, 'dim');
      }
      ctx.out('Use Hardware to assemble components; Living & Network for subscriptions.', 'dim');
    },
  },
};

function copyMove(ctx,a,b,move){
  if(!a||!b)return ctx.out('usage: '+(move?'mv':'cp')+' <from> <to>','err');
  const r=copySessionNode(ctx.g,ctx.sh.sess,ctx.res(a),ctx.res(b),move);
  if(r.err)ctx.out(r.err,'err');
}

// Resolve built-ins first; an installed name is scoped to the current virtual shell.
// Player-desktop commands must not silently operate on the player's state
// from a remote shell, even when that shell is authenticated as root.
export const LOCAL_COMMANDS=Object.freeze(['export','unset','edit','free','top','output','alias','unalias','sales','coverage','books','payroll','openings','inquiries','tickets','reconcile','bulletin','receipts','agenda','pipes','mail','mailreport','jobs','submit','shop','rig','status','linklab','tutorial','map','browse','news','netscope','save','newgame','history','exploits']);
const localCommandContext=(g,s)=>!!s?.local&&s.net===g.homeNet&&s.m===g.homeNet.machines[1]&&(s.user===g.p.user||s.user==='root'&&sessionLive(g,s));
export function commandAvailable(g,s,name){
 const cmd=Object.hasOwn(COMMANDS,name)?COMMANDS[name]:null;
 return !!cmd&&(!LOCAL_COMMANDS.includes(name)||localCommandContext(g,s))&&(!BIN.includes(name)||!!s?.m?.fs&&nativeInstalled(s.m.fs,name,s.user));
}
// Guard direct invocations as well as normal terminal dispatch.
for(const name of LOCAL_COMMANDS){const cmd=COMMANDS[name],run=cmd.run;cmd.run=function(ctx,args){if(!localCommandContext(ctx.g,ctx.sh?.sess))return ctx.out(name+': available on your own desktop only.','err');return run.call(this,ctx,args);};}
export function resolveCommand(g,s,name){
 if(Object.hasOwn(COMMANDS,name))return commandAvailable(g,s,name)?COMMANDS[name]:null;
 const custom=installedCommand(g,s,name);if(!custom)return null;
 return {group:'system',usage:name+' [name=value ...]',help:'Installed Prestige OS utility (revision '+custom.revision+').',run(ctx,args){return COMMANDS.run.run(ctx,[custom.path,...args]);}};
}

// Keep traditional single-command parsing unchanged. Only standalone,
// unquoted operators in a supported text command opt into composition.
const FILTERS=['cut','nl','grep','head','tail','sort','uniq','wc'];
const SOURCES=[...FILTERS,'ps','free','top','output','tree','du','diff','file','env','cat','ls','find','pwd','echo','date','sales','coverage','books','payroll','openings','inquiries','tickets','bulletin','receipts','agenda'];
export function textPlan(line,s=null){
  if(!/[|>]/.test(line)||!SOURCES.includes(parse(line)[0]))return null;
  const parts=[[]];let dest=null,append=false;
  const tokens=line.match(/"[^"]*"|'[^']*'|\S+/g)||[];
  for(const [idx,token] of tokens.entries()){
    if((token.startsWith('"')||token.startsWith("'"))&&(token.length<2||token.at(-1)!==token[0]))throw Error('Unclosed quote.');
    if(token==='|'){
      if(!parts.at(-1).length||parts.length>=8)throw Error('Expected 1–8 commands. Type pipes for examples.');
      parts.push([]);
    }else if(token==='>'||token==='>>'){
      append=token==='>>';
      const next=tokens[idx+1];
      if(next&&['"',"'"].includes(next[0])&&(next.length<2||next.at(-1)!==next[0]))throw Error('Unclosed quote.');
      if(idx+2!==tokens.length||['|','>','>>'].includes(next)||!(dest=expandWord(s,next)))throw Error('Redirect to one file at the end.');
      break;
    }else parts.at(-1).push(parts.at(-1).length?expandWord(s,token):parse(token)[0]);
  }
  if(parts.length===1&&dest===null)return null;
  if(!parts.at(-1).length)throw Error('Missing command after pipe.');
  return {parts,dest,append};
}

// Only data transforms can join a local pipeline. Inspect the full validated
// program, including unused functions and nested branches, before launch.
export function filterProblem(program){
  if(!program.inputs?.some(x=>x.name==='stdin'&&x.type==='string'))return 'Declare a text input named stdin.';
  if(program.interface)return 'Use a program without a window.';
  const stack=[program];
  while(stack.length){
    const node=stack.pop();
    if(['system','input','wait'].includes(node.kind))return 'Filters cannot use system calls, prompts or waits.';
    for(const child of Object.values(node))if(child&&typeof child==='object')stack.push(child);
  }
  return '';
}
function filterCommands(g,s){
  if(!localCommandContext(g,s))return [];
  return installedCommands(g,s).filter(x=>{
    if(Object.hasOwn(COMMANDS,x.name))return false;
    const pkg=readExecutable(g,x.path,s);
    return pkg.ok&&!filterProblem(pkg.program);
  });
}
// Classify the actual executable, not the author's description or category.
export function releaseFilter(g,entry){
  const pkg=parseExecutable(entry.text);
  if(!pkg.ok||pkg.name!==entry.title||pkg.revision!==entry.revision||filterProblem(pkg.program))return null;
  const defaults=pkg.program.inputs.filter(x=>x.name!=='stdin').map(x=>x.name+'='+JSON.stringify(x.default)).join(' ');
  const name=pkg.name.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').slice(0,32);
  const suggested=/^[a-z]/.test(name)&&!Object.hasOwn(COMMANDS,name)&&!['prototype','constructor'].includes(name)?name:'myfilter';
  const deps=executableDependencies(g,localFileSession(g),pkg);
  return {suggested,defaults,problem:deps.ok?'':deps.error};
}
export function installDepotFilter(g,name,id,upgrade=false){
  const fail=err=>({err});
  if(!depotOnline(g))return fail('Software Depot unavailable. Check internet access.');
  if(!/^[a-z][a-z0-9_-]{0,31}$/.test(name||'')||['prototype','constructor'].includes(name)||Object.hasOwn(COMMANDS,name)||Object.hasOwn(g.p.textAliases||{},name))
    return fail('Choose a free lowercase command name (1–32 characters).');
  const releases=communityReleases(g),entry=releases.find(x=>x.id===id);
  const info=entry&&releaseFilter(g,entry);
  if(!info)return fail('Choose a Terminal filter ID from commands depot.');
  if(info.problem)return fail(info.problem);
  const s=localFileSession(g),installed=installedCommand(g,s,name);
  if(upgrade){
    const current=installed&&readExecutable(g,installed.path,s);
    if(!current?.ok||!releases.some(x=>x.text===current.text&&x.author===entry.author&&x.owner===entry.owner&&x.title===entry.title))
      return fail('Choose a command from the same publisher and title.');
    if(current.revision>=entry.revision)return fail('Choose a newer release.');
  }else if(installed)return fail('Command already installed. Choose another name or use commands upgrade.');
  const file=downloadUtility(g,id);
  if(!file.ok)return file;
  const result=(upgrade?updateInstalledCommand:installCommand)(g,s,name,file.path);
  if(!result.ok)return fail(result.error);
  return {ok:true,message:(upgrade?'Updated ':'Installed ')+name+' · revision '+entry.revision+' · Try echo coffee | '+name};
}
function filterTools(ctx,action,name,path){
  const {g,sh}=ctx,s=sh.sess;
  if(!localCommandContext(g,s)||s.user!==g.p.user)return ctx.out('Use your desktop account.','err');
  const fail=t=>ctx.out(t,'err');
  if(action==='depot'){
    if(!depotOnline(g))return fail('Software Depot unavailable. Check internet access.');
    ctx.out('Software Depot · Terminal filters','hi');
    for(const entry of communityReleases(g)){
      const info=releaseFilter(g,entry);if(!info)continue;
      ctx.out(entry.id+' · '+entry.title+' r'+entry.revision+' · '+entry.author+' · '+(entry.source?'Open source':'Executable only'));
      ctx.out([entry.description,info.defaults,info.problem||'commands get '+info.suggested+' '+entry.id].filter(Boolean).join(' · '),'dim');
    }
    return;
  }
  if(action==='get'||action==='upgrade'){
    const r=installDepotFilter(g,name,path,action==='upgrade');
    return r.ok?ctx.out(r.message,'ok'):fail(r.err);
  }
  if(action==='filters'){
    const list=filterCommands(g,s);
    if(!list.length)return ctx.out('No text filters installed. Try commands depot or lesson 13 in POS Wiki.','dim');
    for(const x of list){
      const pkg=readExecutable(g,x.path,s);
      const args=pkg.program.inputs.filter(i=>i.name!=='stdin').map(i=>i.name+'='+JSON.stringify(i.default));
      ctx.out(x.name+' · revision '+x.revision+(args.length?' · '+args.join(' '):''));
    }
    return;
  }
  if(action==='source'){
    const cmd=installedCommand(g,s,name);
    if(!cmd)return fail('Choose an installed command.');
    const pkg=readExecutable(g,cmd.path,s);
    if(!pkg.ok)return fail(pkg.error);
    const exported=exportGLS(pkg.program);
    if(!exported.ok)return fail(exported.error);
    if(!path){
      ctx.out(pkg.name+' · revision '+pkg.revision+' · reconstructed Method source','hi');
      for(const x of pkg.program.inputs||[])ctx.out(x.name+' ('+x.type+') = '+JSON.stringify(x.default),'dim');
      ctx.out(exported.source);
      return;
    }
    if(!path.endsWith('.meth'))return fail('Choose a new .meth filename.');
    const encoded=writeGLSProject(exported.source,exported.metadata);
    if(!encoded.ok)return fail(encoded.error);
    const draft=openDraft(ctx,path);
    if(!draft.fresh)return fail('Choose a new filename. The destination exists.');
    ctx.out('Saved '+draft.save(encoded.text),'ok');
    return;
  }
  if(!name||!path?.endsWith('.meth'))return fail('usage: commands build <package name> <source.meth>');
  const src=readSessionNode(g,s,ctx.res(path));
  if(src?.t!=='f'||src.x)return fail('Choose a readable Method text file.');
  const compiled=readGLSProject(src.c,{loadLibrary:key=>{
    const n=readSessionNode(g,s,'/home/'+s.user+'/Projects/'+key);
    return n?.t==='f'&&!n.x?n.c:null;
  }});
  if(!compiled.ok)return fail((compiled.line?'Line '+compiled.line+': ':'')+compiled.error);
  // A plain source file has no launch metadata. Supply the input convention
  // only when there is no declaration, preserving Studio project defaults.
  if(!compiled.program.inputs?.length)compiled.program.inputs=[{name:'stdin',type:'string',default:''}];
  const issue=filterProblem(compiled.program);if(issue)return fail(issue);
  const built=packageProgram(g,compiled.program,name);
  if(!built.ok)return fail(built.error);
  ctx.out('Built '+built.path+' · revision '+built.revision+'. Install it with commands install.','ok');
}

function prepareFilter(ctx,s,name,args){
  const pkg=installedCommand(ctx.g,s,name);
  if(!pkg)throw Error(name+': no installed text filter. Type commands filters.');
  const r=readExecutable(ctx.g,pkg.path,s);
  if(!r.ok)throw Error(r.error);
  const problem=filterProblem(r.program);
  if(problem)throw Error(name+': '+problem);
  const inputs=parseExecutableArgs(r.program,['stdin=',...args]);
  if(!inputs.ok)throw Error(name+': '+inputs.error);
  return {name,path:pkg.path,text:r.text,values:inputs.values};
}

async function runFilter(ctx,s,filter,input,check){
  if(input.length>LIMITS.text)throw Error(filter.name+': input exceeds '+LIMITS.text+' characters. Narrow the report first.');
  if(!ctx.wait)throw Error('Run this filter in Terminal.');
  const started=startExecutable(ctx.g,filter.path,{...filter.values,stdin:input},filter.text,'',{session:s});
  if(!started.ok)throw Error(filter.name+': '+started.error);
  const job=started.job;
  try{
    while(!job.result){
      if(!await ctx.wait(50))throw Error('Pipeline cancelled.');
      check();
    }
    if(job.status!=='finished'||!job.result.ok)throw Error(filter.name+': '+(job.result.error||'Program stopped.'));
    const text=job.result.output.join('\n');
    if(text.length>131072)throw Error('Pipeline exceeds 128K characters.');
    return text;
  }finally{
    if(ctx.g.programs.jobs.get(job.id)===job)ctx.g.programs.stop(job,'Pipeline cancelled.');
  }
}

// Native-only pipelines remain synchronous. A Method stage yields to the
// normal game clock and returns through the same output and commit path.
export function runTextPlan(ctx,plan){
  const {g,sh}=ctx,s=sh.sess,user=s.user,m=s.m;
  const check=()=>{
    if(sh.sess!==s||s.user!==user||s.m!==m||!localCommandContext(g,s)||!sessionLive(g,s))
      throw Error('Pipes require your own desktop shell.');
    if(ctx.cancelled?.())throw Error('Pipeline cancelled.');
  };
  check();
  const stages=plan.parts.map(([name,...args],i)=>{
    if(i&&!Object.hasOwn(COMMANDS,name))return {filter:prepareFilter(ctx,s,name,args)};
    if(!(i?FILTERS:SOURCES).includes(name)||!commandAvailable(g,s,name))
      throw Error(name+': unavailable in a pipeline. Type pipes for examples.');
    return {name,args};
  });
  const draft=plan.dest===null?null:openDraft(ctx,plan.dest);
  function advance(index,input){
    check();
    for(let i=index;i<stages.length;i++){
      const {name,args,filter}=stages[i];
      if(filter)return runFilter(ctx,s,filter,input,check).then(text=>advance(i+1,text));
      if(!commandAvailable(g,s,name))throw Error(name+': command no longer available.');
      const rows=[];let size=0;
      const out=(value,cls)=>{
        const text=String(value);
        if(cls==='err')throw Error(text);
        size+=text.length+(rows.length?1:0);
        if(size>131072)throw Error('Pipeline exceeds 128K characters.');
        rows.push(text);
      };
      COMMANDS[name].run({...ctx,piping:true,stdin:input,out},args);
      input=rows.join('\n');
    }
    check();
    if(!draft){if(input)ctx.out(input);return;}
    const old=plan.append?draft.text:'';
    const path=draft.save(old+(old&&input&&!old.endsWith('\n')?'\n':'')+input);
    ctx.out('Saved '+path,'dim');
  }
  return advance(0,undefined);
}
// Tab completion: commands for the first word, paths after.
export function complete(g, shell, line) {
  const parts = line.split(/\s+/);
  const last = parts[parts.length - 1];
  let options;
  if(parts.at(-2)==='|'&&localCommandContext(g,shell.sess)&&SOURCES.includes(parse(expandAlias(g,shell.sess,line))[0]))options=FILTERS.filter(name=>commandAvailable(g,shell.sess,name)).concat(filterCommands(g,shell.sess).map(x=>x.name));
  else if(parts[0]==='inquiries'&&parts.length===2&&localCommandContext(g,shell.sess)&&commandAvailable(g,shell.sess,'inquiries'))options=inquiryVerbs;
  else if (parts.length === 1) options = [...Object.keys(COMMANDS).filter(c => commandAvailable(g,shell.sess,c)&&(!COMMANDS[c].item || g.hasItem(COMMANDS[c].item))&&(shell.sess.kind!=='file'||COMMANDS[c].file)&&(c!=='explorer'||!explorerError(g,shell.sess))),...installedCommands(g,shell.sess).filter(x=>!Object.hasOwn(COMMANDS,x.name)).map(x=>x.name)];
  else {
    const s = shell.sess;
    const slash = last.lastIndexOf('/');
    const dpart = slash >= 0 ? last.slice(0, slash + 1) : '';
    const home = s.user==='root'?'/root':`/home/${s.user}`;
    const abs = normalize(dpart||'.',s.cwd,home);
    const n = readSessionNode(g,s,abs.length > 1 ? abs.replace(/\/$/, '') : abs);
    options = n && n.t === 'd' ? Object.entries(n.c).map(([k, v]) => dpart + k + (v.t === 'd' ? '/' : '')) : [];
  }
  if(parts.length===1)options.push(...Object.keys(aliases(g,shell.sess)));
  const hits = options.filter(o => o.startsWith(last));
  if (!hits.length) return { line, hits };
  let common = hits[0];
  for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
  parts[parts.length - 1] = hits.length === 1 && !common.endsWith('/') ? common + ' ' : common;
  return { line: line.slice(0,line.length-last.length)+parts.at(-1), hits };
}
