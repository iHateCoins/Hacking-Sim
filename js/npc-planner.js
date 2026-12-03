// NPC-owned, data-only planner utilities. Execute only the trusted generated
// template, with explicit resident-local inputs; never dispatch arbitrary files.
import {newProgram,literal,variable,runProgram} from './visual-program.js';
import {getNode,put,file,updateContent} from './fs.js';
import {hashStr} from './rng.js';
import {DAY} from './clock.js';
import {personalPriority} from './npc-goals.js';

export const NPC_PLANNERS=['Work Planner','Personal Planner'];
export function npcPlannerPackage(name){
 if(!NPC_PLANNERS.includes(name))return null;
 const program=newProgram();
 program.inputs=['owner','context','priority','day'].map(x=>({name:x,type:'string',default:''}));
 const line=(prefix,key)=>({kind:'display',value:{kind:'operation',op:'concat',args:[literal(prefix),variable(key)]}});
 program.body=[{kind:'display',value:literal(name+' — daily report')},line('Prepared for: ','owner'),line('Day: ','day'),line('Context: ','context'),line('Priority: ','priority')];
 program.interface={components:[{kind:'heading',text:name},...program.inputs.map(x=>({kind:'input',text:x.name,bind:x.name})),{kind:'button',text:'Prepare report'},{kind:'output',text:'Daily report'}]};
 return {format:'greyline.executable',version:1,name,revision:1,program};
}
export function npcPlannerActivity(g,net,m,snap,minute){
 if(net.player||m.powered===false||!snap.active||!NPC_PLANNERS.includes(snap.app)||!m.environment?.packages?.includes(snap.app))return false;
 const sim=g.world.sim,p=sim.people[m.personId],staff=m.role==='staff',org=sim.orgs[p?.employer];
 if(!p||p.id!==m.personId||!m.users.includes(p.login)||staff&&(!org||org.id!==net.orgId)||!staff&&m.role!=='home')return false;
 if(snap.app!==(staff?'Work Planner':'Personal Planner'))return false;
 const day=Math.floor(minute/DAY),previous=m.environment.plannerRun;
 if(previous?.owner===p.id&&previous.day===day)return false;
 const home='/home/'+p.login,folder=home+'/Desktop',parent=getNode(m.fs,folder);
 if(getNode(m.fs,home)?.o!==p.login||parent?.t!=='d'||parent.o!==p.login)return false;
 const pkg=npcPlannerPackage(snap.app),text=JSON.stringify(pkg),path=folder+'/'+pkg.name+'.gex',existing=getNode(m.fs,path);
 // A modified, replaced or foreign-owned executable is never run or overwritten.
 if(existing&&(existing.t!=='f'||!existing.x||existing.o!==p.login||existing.p||existing.c!==text))return false;
 const reportName=pkg.name+' report.txt',reportPath=folder+'/'+reportName,old=getNode(m.fs,reportPath);
 if(old&&(old.t!=='f'||old.x||old.o!==p.login||old.p||old.npcPlanner?.owner!==p.id||old.npcPlanner.hash!==hashStr(old.c)))return false;
 const goal={payoff:'Review outstanding debt and planned payments.',save:'Review progress toward emergency savings.',promotion:'Prepare for a career development discussion.'}[p.goal?.kind];
 const priority=staff?(/account|teller|loan|clerk|office/i.test(p.role||'')?'Review pending account paperwork.':/admin|engineer|developer|design|technician/i.test(p.role||'')?'Review outstanding technical work.':'Review assigned work and upcoming team requests.'):(personalPriority(p,minute)||goal||'Review upcoming expenses and personal plans.');
 const clip=x=>String(x??'').slice(0,240);
 const values={owner:clip(p.full||p.login),context:clip(staff?org.name+' — '+(p.role||'staff'):org?'Personal plans around work at '+org.name:'Personal plans'),priority,day:String(day)};
 const result=runProgram(pkg.program,null,values);
 if(!result.ok)return false;
 const content=result.output.join('\n');
 if(!existing)put(m.fs,path,file(text,p.login,false,true),minute);
 const node=old||put(m.fs,reportPath,file(content,p.login,false),minute);
 if(old)updateContent(node,content,Math.max(node.modified??minute,minute));
 node.npcPlanner={owner:p.id,hash:hashStr(content)};
 m.environment.plannerRun={owner:p.id,day,minute,app:pkg.name,steps:result.steps};
 const id=g.npcEventId(minute,net.ip+':'+m.lan+':planner');
 g.npcRoutineRecord(net,m,pkg.name+' prepared '+reportName,id,minute);
 return true;
}
