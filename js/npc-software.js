// Resident-authored utilities and voluntary contact-based sharing.
// Only trusted generated templates are executed, never arbitrary uploaded code.
import {newProgram,literal,variable,serializeProgram,runProgram} from './visual-program.js';
import {getNode,put,file,updateContent} from './fs.js';
import {hashStr} from './rng.js';
import {DAY} from './clock.js';
import {purposeChecklist} from './npc-tasks.js';
import {hostingStatus} from './hosting-status.js';
import {REPOSITORY_HOST} from './software-repository.js';
export const TASK_BOARD='Task Board';
const technical=role=>/admin|engineer|developer|design|technician|it manager/i.test(role||'');
const owns=(net,m,p)=>!!p&&!net.player&&!m.isRouter&&m.powered!==false&&m.personId===p.id&&m.users.includes(p.login)&&(m.role==='home'||m.role==='staff'&&p.employer===net.orgId);
function desktop(m,p){
 const home='/home/'+p.login,folder=home+'/Desktop';
 return getNode(m.fs,home)?.o===p.login&&getNode(m.fs,folder)?.t==='d'&&getNode(m.fs,folder)?.o===p.login?folder:null;
}
export function taskBoardPackage(author,revision=1){
 const program=newProgram();
 program.inputs=[1,2,3].map(i=>({name:'task'+i,type:'string',default:''}));
 const op=(op,...args)=>({kind:'operation',op,args});
 const display=value=>({kind:'display',value});
 program.body=[{kind:'set',name:'tasks',value:{kind:'list',items:program.inputs.map(x=>variable(x.name))}},
  display(literal('Task Board · daily checklist')),
  {kind:'each',name:'task',list:variable('tasks'),body:[{kind:'if',branches:[{when:{kind:'compare',op:'ne',left:op('trim',variable('task')),right:literal('')},body:[display(op('concat',literal('[ ] '),variable('task')))]}],otherwise:null}]}];
 program.interface={components:[{kind:'heading',text:'Task Board'},{kind:'text',text:'Developed by '+String(author.login).slice(0,100)},...program.inputs.map((x,i)=>({kind:'input',text:'Task '+(i+1),bind:x.name})),{kind:'button',text:'Create checklist'},{kind:'output',text:'Checklist'}]};
 if(revision===2){program.body.push(display(literal('Checklist ready for review.')));program.interface.components[0].text='Task Board · revision 2';}
 return {format:'greyline.executable',version:1,name:TASK_BOARD,revision,program};
}
// Recognition is structural, not a player-supplied category or executable name.
export function recognizedCommunityUtility(program,requires=[]){
 if(requires.length)return null;
 const stable=value=>JSON.stringify(value,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 const text=stable(program);return [1,2].some(revision=>text===stable(taskBoardPackage({login:'Community developer'},revision).program))?'checklist':null;
}
const matches=(node,owner,text,executable)=>node?.t==='f'&&node.o===owner&&!node.p&&!!node.x===executable&&node.c===text;
const record=(g,net,m,minute,action,text)=>g.npcRoutineRecord(net,m,text,g.npcEventId(minute,net.ip+':'+m.lan+':'+action),minute);
export function developNpcSoftware(g,net,m,snap,minute){
 const p=g.world.sim.people[m.personId],day=Math.floor(minute/DAY);
 if(!owns(net,m,p)||!technical(p.role)||!snap.active||snap.app!=='Developer Studio'||!m.environment?.packages?.includes('Developer Studio') )return false;
 // Spread releases over multiple days without using the world RNG.
 if(day%3!==hashStr(g.s.seed+':developer:'+p.id)%3)return false;
 const folder=desktop(m,p);if(!folder)return false;
 const previous=p.npcSoftwareRelease,revision=previous?2:1;
 if(previous&&((previous.revision||1)>=2||previous.ip!==net.ip||previous.lan!==m.lan||day<previous.day+14+hashStr(g.s.seed+':revision:'+p.id)%14))return false;
 const pkg=taskBoardPackage(p,revision),source=serializeProgram(pkg.program);if(!source.ok)return false;
 const text=JSON.stringify(pkg),sourcePath=folder+'/'+TASK_BOARD+'.mad',path=folder+'/'+TASK_BOARD+'.pex';
 const oldSource=getNode(m.fs,sourcePath),old=getNode(m.fs,path);
 if(previous){
  const prior=taskBoardPackage(p,previous.revision||1),priorSource=serializeProgram(prior.program);
  if(!priorSource.ok||!matches(oldSource,p.login,priorSource.text,false)||!matches(old,p.login,JSON.stringify(prior),true))return false;
  updateContent(oldSource,source.text,minute);updateContent(old,text,minute);
 }else{
  if(oldSource&&!matches(oldSource,p.login,source.text,false)||old&&!matches(old,p.login,text,true))return false;
  if(!oldSource)put(m.fs,sourcePath,file(source.text,p.login,false),minute);
  if(!old)put(m.fs,path,file(text,p.login,false,true),minute);
 }
 p.npcSoftwareRelease={ip:net.ip,lan:m.lan,day,revision};
 m.environment.npcTaskBoard={owner:p.id,author:p.id,revision};
 if(!m.environment.packages.includes(TASK_BOARD))m.environment.packages.push(TASK_BOARD);
 record(g,net,m,minute,'software-build','Developer Studio built Task Board · revision '+revision);
 return true;
}
export function adoptNpcSoftware(g,net,m,snap,minute){
 const sim=g.world.sim,p=sim.people[m.personId],day=Math.floor(minute/DAY);
 if(!owns(net,m,p)||m.role!=='home'||!snap.active||!['Personal Planner','Mail'].includes(snap.app)||!m.environment?.packages?.includes(snap.app) )return false;
 if(day%3!==hashStr(g.s.seed+':adopter:'+p.id)%3)return false;
 const folder=desktop(m,p);if(!folder)return false;
 const path=folder+'/'+TASK_BOARD+'.pex',installed=getNode(m.fs,path),state=m.environment.npcTaskBoard;
 if(m.environment.packages.includes(TASK_BOARD)){
  if(!state||state.owner!==p.id)return false;
  if(state.publicId){
   if(day%7!==hashStr(g.s.seed+':community:'+p.id)%7||!hostingStatus(g,REPOSITORY_HOST).ok)return false;
   const entries=g.s.softwarePublic||[],old=entries.find(x=>x.id===state.publicId&&x.owner==='player');
   if(!old||!matches(installed,p.login,old.text,true))return false;
   const next=entries.filter(x=>x.owner==='player'&&x.title===old.title&&x.category==='checklist'&&x.revision>old.revision&&x.minute<minute-DAY).sort((a,b)=>b.revision-a.revision)[0];
   if(!next)return false;let pkg;try{pkg=JSON.parse(next.text);}catch{return false;}
   if(!recognizedCommunityUtility(pkg.program,pkg.requires||[]))return false;
   updateContent(installed,next.text,minute);state.publicId=next.id;record(g,net,m,minute,'software-update','Updated community checklist · revision '+next.revision);return true;
  }
  if(state.author===p.id||(state.revision||1)>=2)return false;
  const author=sim.people[state.author],release=author?.npcSoftwareRelease;if(!author||!release||release.revision!==2||release.day>=day||!(p.contacts||[]).includes(author.id))return false;
  if(!matches(installed,p.login,JSON.stringify(taskBoardPackage(author,1)),true))return false;
  const src=g.world.nets[release.ip],device=src?.machines.find(x=>x.lan===release.lan),sourceFolder=device&&desktop(device,author),next=JSON.stringify(taskBoardPackage(author,2));
  if(!src||!device||!owns(src,device,author)||!sourceFolder||!matches(getNode(device.fs,sourceFolder+'/'+TASK_BOARD+'.pex'),author.login,next,true))return false;
  updateContent(installed,next,minute);state.revision=2;record(g,net,m,minute,'software-update','Updated Task Board · revision 2');return true;
 }
 if(installed)return false;
 // Direct contacts only. No scanning unrelated residents or creating new relationships.
 for(const id of (p.contacts||[]).slice(0,32)){
  const author=sim.people[id],release=author?.npcSoftwareRelease;
  if(!release||id===p.id||release.day>=day)continue;
  const src=g.world.nets[release.ip],device=src?.machines.find(x=>x.lan===release.lan);
  if(!src||!device||!owns(src,device,author))continue;
  const sourceFolder=desktop(device,author);if(!sourceFolder)continue;
  const revision=release.revision||1,pkg=taskBoardPackage(author,revision),text=JSON.stringify(pkg);
  if(!matches(getNode(device.fs,sourceFolder+'/'+TASK_BOARD+'.pex'),author.login,text,true))continue;
  put(m.fs,path,file(text,p.login,false,true),minute);
  m.environment.npcTaskBoard={owner:p.id,author:id,revision};
  m.environment.packages.push(TASK_BOARD);
  record(g,net,m,minute,'software-adopt','Installed Task Board · shared by '+String(author.login).slice(0,100));
  return true;
 }
 // Public adoption is deliberately infrequent and only for an exact known
 // checklist template; arbitrary uploaded logic is never run by NPCs.
 if(day%7!==hashStr(g.s.seed+':community:'+p.id)%7)return false;
 if(!g.s.softwarePublic?.length||!hostingStatus(g,REPOSITORY_HOST).ok)return false;
 const releases=g.s.softwarePublic.filter(x=>x?.owner==='player'&&x.category==='checklist'&&x.minute<minute-DAY).slice(0,16).reverse();
 for(const entry of releases){
  let pkg;try{pkg=JSON.parse(entry.text);}catch{continue;}
  if(pkg?.format!=='greyline.executable'||pkg.version!==1||!recognizedCommunityUtility(pkg.program,pkg.requires||[]))continue;
  const h=m.environment.hardware;if(!h||h.ram<2)continue;
  put(m.fs,path,file(entry.text,p.login,false,true),minute);
  m.environment.npcTaskBoard={owner:p.id,publicId:entry.id};
  m.environment.packages.push(TASK_BOARD);
  record(g,net,m,minute,'software-adopt','Installed Task Board · community release '+entry.id);
  return true;
 }
 return false;
}
export function useNpcSoftware(g,net,m,snap,minute){
 const sim=g.world.sim,p=sim.people[m.personId],state=m.environment?.npcTaskBoard,day=Math.floor(minute/DAY);
 if(!owns(net,m,p)||!snap.active||snap.app!==TASK_BOARD||!m.environment?.packages?.includes(TASK_BOARD)||state?.owner!==p.id||state.day===day)return false;
 const author=sim.people[state.author],folder=desktop(m,p);if(!folder)return false;
 let pkg,text;
 if(state.publicId){
  const entry=g.s.softwarePublic?.find(x=>x?.owner==='player'&&x.id===state.publicId&&x.category==='checklist');
  if(!entry)return false;try{pkg=JSON.parse(entry.text);}catch{return false;}
  if(!recognizedCommunityUtility(pkg.program,pkg.requires||[]))return false;text=entry.text;
 }else{if(!author)return false;pkg=taskBoardPackage(author,state.revision||1);text=JSON.stringify(pkg);}
 if(!matches(getNode(m.fs,folder+'/'+TASK_BOARD+'.pex'),p.login,text,true))return false;
 const reportPath=folder+'/'+TASK_BOARD+' checklist.txt',old=getNode(m.fs,reportPath);
 if(old&&(old.t!=='f'||old.x||old.o!==p.login||old.p||old.npcChecklist?.owner!==p.id||old.npcChecklist.hash!==hashStr(old.c)))return false;
 const goal={payoff:'Review upcoming debt payments',save:'Review savings progress',promotion:'Prepare career development notes'}[p.goal?.kind]||'Review priorities for the day';
 const list=m.role==='home'?purposeChecklist(p,minute):null;
 const values=list?{task1:list[0],task2:list[1],task3:list[2]}:{task1:m.role==='staff'?'Review assigned work':goal,task2:m.role==='staff'?'Prepare team follow-up':'Check upcoming personal commitments',task3:'Review progress before tomorrow'};
 const result=runProgram(pkg.program,null,values);if(!result.ok)return false;
 const content=result.output.join('\n');
 const changed=!old||old.c!==content;
 const node=old||put(m.fs,reportPath,file(content,p.login,false),minute);
 if(old)updateContent(node,content,Math.max(node.modified??minute,minute));
 node.npcChecklist={owner:p.id,hash:hashStr(content)};
 state.day=day;state.minute=minute;state.steps=result.steps;
 record(g,net,m,minute,'software-use',changed?'Task Board saved checklist':'Task Board reviewed existing checklist');
 return true;
}
