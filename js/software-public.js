import {compileGLS} from './gls-compiler.js';
// Voluntary publication of a resident-authored, generated utility. The public
// copy is rebuilt from its known template, never copied from private files.
import {taskBoardPackage,TASK_BOARD,recognizedCommunityUtility} from './npc-software.js';
import {parseExecutable,readExecutable} from './program-package.js';
import {exportGLS,writeGLSProject} from './gls-export.js';
import {exampleProject} from './program-examples.js';
import {localFileSession,readSessionNode,createSessionNode} from './file-access.js';
import {getNode,nodeMetadata} from './fs.js';
import {DAY} from './clock.js';
import {hostingStatus} from './hosting-status.js';
import {REPOSITORY_HOST} from './software-repository.js';
const CAP=32,PLAYER_CAP=16,UPDATE_CAP=32;
const rows=g=>Array.isArray(g.s.softwarePublic)?g.s.softwarePublic:[];
const validEntry=x=>x&&typeof x.id==='string'&&typeof x.author==='string'&&parseExecutable(x.text).ok;
export function publicUtilities(g){const all=rows(g);return [...all.filter(x=>x?.owner!=='player'&&(x?.revision||1)===1).slice(0,CAP),...all.filter(x=>x?.owner!=='player'&&x?.revision===2).slice(0,UPDATE_CAP),...all.filter(x=>x?.owner==='player').slice(0,PLAYER_CAP)].filter(validEntry);}
export function publishNpcUtility(g,net,m,snap,minute){
 const p=g.world.sim.people[m.personId],r=p?.npcSoftwareRelease;
 if(!r||(p.npcPublicRevision||(p.npcPublicRelease?1:0))>=(r.revision||1)||net.player||Math.floor(minute/60)!==Math.floor(g.clock.min/60)||!snap.active||snap.app!=='MAD Studio'||m.powered===false||!m.users.includes(p.login)||r.ip!==net.ip||r.lan!==m.lan||Math.floor(minute/DAY)<=r.day)return false;
 if(m.role==='staff'&&p.employer!==net.orgId)return false;
 if(!['home','staff'].includes(m.role)||!hostingStatus(g,REPOSITORY_HOST).ok)return false;
 const source=getNode(m.fs,'/home/'+p.login+'/Desktop/'+TASK_BOARD+'.pex');
 if(source?.t!=='f'||!source.x||source.o!==p.login||source.c!==JSON.stringify(taskBoardPackage(p,r.revision||1)))return false;
 const revision=r.revision||1,text=JSON.stringify(taskBoardPackage({login:p.full||'Resident developer'},revision));
 if(!parseExecutable(text).ok)return false;
 const entries=g.s.softwarePublic??=[];
 const resident=entries.filter(x=>x?.owner!=='player'),count=resident.filter(x=>(x.revision||1)===revision).length;
 if(count>=(revision===1?CAP:UPDATE_CAP))return false;
 const id='utility-'+(resident.length+1);
 entries.push({id,author:p.full||'Resident developer',title:TASK_BOARD,minute,text,revision,description:revision===2?'Checklist review output added.':'Daily checklist utility.'});
 p.npcPublicRelease=id;p.npcPublicRevision=revision;return true;
}
// Public release snapshots are immutable and explicitly confirmed by the player.
const online=g=>!g.s.busted&&!g.saveDisabled&&g.livingOnline()&&hostingStatus(g,REPOSITORY_HOST).ok;
const sourceFor=program=>{const e=exportGLS(program);return e.ok?writeGLSProject(e.source,e.metadata):e;};
// The Depot ships two editable utilities without copying them into every save.
let starters;
function starterFilters(){
 if(starters)return starters;
 const specs=[
  ['tidy','Tidy','Trim each row and drop blank lines.',{},'clean = text.trim(row)\n    if clean != "" then\n        print(clean)\n    end if'],
  ['swap','Swap','Replace a phrase on each line.',{find:'coffee',with:'tea'},'print(text.replace(row, find, with))']
 ];
 starters=specs.map(([id,title,description,options,body])=>{
  const inputs=Object.entries({stdin:'',...options}).map(([name,value])=>({name,type:'string',default:value}));
  const r=compileGLS('for row in text.split(stdin, "\\n")\n    '+body+'\nend for',{inputs});
  if(!r.ok)throw Error(title+' '+r.error);
  const source=sourceFor(r.program);
  if(!source.ok)throw Error(source.error);
  const text=JSON.stringify({format:'greyline.executable',version:1,name:title,revision:1,program:r.program});
  return Object.freeze({id,title,description,author:'Depot Workshop',owner:'workshop',revision:1,text,source:source.text});
 });
 return starters;
}
export const communityReleases=g=>[...publicUtilities(g).reverse(),...starterFilters()];
export const depotOnline=g=>online(g)&&(!g.livingFullInternet||g.livingFullInternet());
export function publishPlayerUtility(g,path,description='',openSource=false){
 if(!online(g))return {err:'Repository unavailable.'};
 if(typeof description!=='string'||description.length>240||typeof openSource!=='boolean')return {err:'Invalid release description.'};
 const r=readExecutable(g,path),s=localFileSession(g);if(!r.ok||r.node.o!==s.user)return {err:'Choose an executable owned by this civilian account.'};
 const entries=g.s.softwarePublic??=[],prior=entries.filter(x=>x?.owner==='player');
 if(communityReleases(g).some(x=>x?.owner!=='player'&&x.text===r.text))return {err:'This community release cannot be republished as your own work.'};
 if(prior.length>=PLAYER_CAP)return {err:'Community publication limit reached (16 player releases).'};
 if(prior.some(x=>x.title===r.name&&x.revision>=r.revision))return {err:'Publish a higher executable revision for this title.'};
 let source=null;
 if(openSource){const generated=sourceFor(r.program);if(!generated.ok)return {err:'Unable to generate editable matching source: '+generated.error};source=generated.text;}
 const id='player-utility-'+(prior.length+1),category=recognizedCommunityUtility(r.program,r.requires);
 entries.push({id,owner:'player',author:g.p.user,title:r.name,revision:r.revision,description:description.trim(),minute:g.clock.min,text:r.text,source,category});
 return {ok:true,id,message:'Published '+r.name+' revision '+r.revision+' as '+g.p.user+'.'};
}
export function sourceExamples(){
 return ['calculator','monitor','inventory','taskboard'].map(id=>{const e=exampleProject(id);return {id,title:e.name,description:'Working Prestige OS utility source',program:e.program};});
}
function saveSource(g,name,text){
 const s=localFileSession(g),folder=s.cwd+'/Projects',path=folder+'/'+name+'.meth';
 if(!readSessionNode(g,s,folder)){const made=createSessionNode(g,s,folder,'d');if(!made.ok)return made;}
 const old=readSessionNode(g,s,path);if(old)return old.t==='f'&&!old.x&&old.c===text?{ok:true,path,message:'Source already saved.'}:{err:'A different source file exists.'};
 const made=createSessionNode(g,s,path,'f',text);return made.ok?{ok:true,path,message:'Saved to ~/Projects/'+name+'.meth'}:made;
}
export function downloadExampleSource(g,id){
 if(g.s.busted||g.saveDisabled)return {err:'Profile unavailable.'};
 const e=sourceExamples().find(x=>x.id===id);if(!e)return {err:'Unknown source example.'};
 const source=sourceFor(e.program);return source.ok?saveSource(g,e.title,source.text):{err:source.error};
}
export function downloadUtilitySource(g,id){
 if(!online(g))return {err:'Repository unavailable.'};
 const entry=communityReleases(g).find(x=>x.id===id);
 if(entry?.owner==='workshop'&&!depotOnline(g))return {err:'Full internet access required.'};
 if(!entry||!['player','workshop'].includes(entry.owner)||typeof entry.source!=='string')return {err:'Source not published.'};
 const r=parseExecutable(entry.text),generated=sourceFor(r.program);
 if(!generated.ok||generated.text!==entry.source)return {err:'Published source unavailable or inconsistent.'};
 const result=saveSource(g,entry.id,entry.source);
 if(result.ok)g.trafficRecord?.({lan:g.homeNet.machines[1].lan,app:'Software Center',peer:REPOSITORY_HOST,direction:'in',bytes:entry.source.length,kind:'Source download'});
 return result;
}
export function downloadUtility(g,id){
 if(!online(g))return {err:'Repository unavailable.'};
 const entry=communityReleases(g).find(x=>x.id===id);
 if(entry?.owner==='workshop'&&!depotOnline(g))return {err:'Full internet access required.'};
 if(!entry)return {err:'Unknown published utility.'};
 const s=localFileSession(g),folder=s.cwd+'/Applications',path=folder+'/'+entry.id+'.pex';
 if(!readSessionNode(g,s,folder)){const r=createSessionNode(g,s,folder,'d');if(!r.ok)return r;}
 const old=readSessionNode(g,s,path);
 if(old)return old.t==='f'&&old.x&&old.c===entry.text?{ok:true,message:'Utility already downloaded.',path}:{err:'Destination exists.'};
 const result=createSessionNode(g,s,path,'executable',entry.text);
 if(!result.ok)return result;
 g.trafficRecord?.({lan:s.m.lan,app:'Software Center',peer:REPOSITORY_HOST,direction:'in',bytes:nodeMetadata(readSessionNode(g,s,path)).size,kind:'Utility download'});
 return {ok:true,path,message:'Saved to ~/Applications/'+entry.id+'.pex. Open Program Manager to launch it.'};
}
