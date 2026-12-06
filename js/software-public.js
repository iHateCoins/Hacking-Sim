// Voluntary publication of a resident-authored, generated utility. The public
// copy is rebuilt from its known template, never copied from private files.
import {taskBoardPackage,TASK_BOARD} from './npc-software.js';
import {parseExecutable} from './program-package.js';
import {localFileSession,readSessionNode,createSessionNode} from './file-access.js';
import {getNode,nodeMetadata} from './fs.js';
import {DAY} from './clock.js';
import {hostingStatus} from './hosting-status.js';
import {REPOSITORY_HOST} from './software-repository.js';
const CAP=32;
export function publicUtilities(g){return (Array.isArray(g.s.softwarePublic)?g.s.softwarePublic:[]).slice(0,CAP).filter(x=>typeof x.id==='string'&&typeof x.author==='string'&&parseExecutable(x.text).ok);}
export function publishNpcUtility(g,net,m,snap,minute){
 const p=g.world.sim.people[m.personId],r=p?.npcSoftwareRelease;
 if(!r||p.npcPublicRelease||net.player||Math.floor(minute/60)!==Math.floor(g.clock.min/60)||!snap.active||snap.app!=='Developer Studio'||m.powered===false||!m.users.includes(p.login)||r.ip!==net.ip||r.lan!==m.lan||Math.floor(minute/DAY)<=r.day)return false;
 if(m.role==='staff'&&p.employer!==net.orgId)return false;
 if(!['home','staff'].includes(m.role)||!hostingStatus(g,REPOSITORY_HOST).ok)return false;
 const source=getNode(m.fs,'/home/'+p.login+'/Desktop/'+TASK_BOARD+'.gex');
 if(source?.t!=='f'||!source.x||source.o!==p.login||source.c!==JSON.stringify(taskBoardPackage(p)))return false;
 const text=JSON.stringify(taskBoardPackage({login:p.full||'Resident developer'}));
 if(!parseExecutable(text).ok)return false;
 const entries=g.s.softwarePublic??=[];
 if(entries.length>=CAP)return false;
 const id='utility-'+(entries.length+1);
 entries.push({id,author:p.full||'Resident developer',title:TASK_BOARD,minute,text});
 p.npcPublicRelease=id;return true;
}
export function downloadUtility(g,id){
 if(g.s.busted||!g.livingOnline()||!hostingStatus(g,REPOSITORY_HOST).ok)return {err:'Repository unavailable.'};
 const entry=publicUtilities(g).find(x=>x.id===id);
 if(!entry)return {err:'Unknown published utility.'};
 const s=localFileSession(g),folder=s.cwd+'/Applications',path=folder+'/'+entry.id+'.gex';
 if(!readSessionNode(g,s,folder)){const r=createSessionNode(g,s,folder,'d');if(!r.ok)return r;}
 const old=readSessionNode(g,s,path);
 if(old)return old.t==='f'&&old.x&&old.c===entry.text?{ok:true,message:'Utility already downloaded.',path}:{err:'Destination exists.'};
 const result=createSessionNode(g,s,path,'executable',entry.text);
 if(!result.ok)return result;
 g.trafficRecord?.({lan:s.m.lan,app:'Software Center',peer:REPOSITORY_HOST,direction:'in',bytes:nodeMetadata(readSessionNode(g,s,path)).size,kind:'Utility download'});
 return {ok:true,path,message:'Saved to ~/Applications/'+entry.id+'.gex. Open Program Manager to launch it.'};
}
