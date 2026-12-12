// NPC-owned, data-only planner utilities. Execute only the trusted generated
// template, with explicit resident-local inputs; never dispatch arbitrary files.
import {newProgram,literal,variable,runProgram} from './visual-program.js';
import {getNode,put,file,updateContent} from './fs.js';
import {hashStr} from './rng.js';
import {DAY} from './clock.js';
import {activePurpose} from './npc-tasks.js';
import {hostingStatus} from './hosting-status.js';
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
 const pkg=npcPlannerPackage(snap.app),text=JSON.stringify(pkg),path=folder+'/'+pkg.name+'.pex',existing=getNode(m.fs,path);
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
 const content=result.output.join('\n')+(staff?'':planText(p,m,minute));
 if(!existing)put(m.fs,path,file(text,p.login,false,true),minute);
 const node=old||put(m.fs,reportPath,file(content,p.login,false),minute);
 if(old)updateContent(node,content,Math.max(node.modified??minute,minute));
 node.npcPlanner={owner:p.id,hash:hashStr(content)};
 m.environment.plannerRun={owner:p.id,day,minute,app:pkg.name,steps:result.steps};
 const id=g.npcEventId(minute,net.ip+':'+m.lan+':planner');
 g.npcRoutineRecord(net,m,pkg.name+' prepared '+reportName,id,minute);
 return true;
}

// City Directory hosts immutable, data-only Personal Planner editions.
// Customers own their copy even if the seller later retires the listing.
export const planTopics=Object.freeze({save:'Savings',payoff:'Debt repayment',employment:'Job search',promotion:'Career development'});
export const shopURL='citydirectory.net/studio';
export const siteURL=s=>'citydirectory.net/sites/'+s.slug;
export function updateSite(g,action,f){
 const old=g.s.businessSite;
 if(g.saveDisabled||g.s.busted||!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return 'Connect to City Directory first.';
 if(String(f.version||'0')!==String(old?.version||0))return 'Page changed. Reopen the editor.';
 if(action==='site-close'){
  if(!old?.live)return 'Page already offline.';
  old.live=false;old.version++;
  return '';
 }
 const slug=String(f.slug||'').trim().toLowerCase(),title=String(f.title||'').trim();
 const intro=String(f.intro||'').trim(),note=String(f.note||'').trim();
 if(!/^[a-z][a-z0-9-]{2,29}$/.test(slug)||slug.endsWith('-')||old&&old.slug!==slug)return 'Use 3–30 letters, numbers or hyphens. Start with a letter. Published addresses are permanent.';
 if(!title||title.length>48||!intro||intro.length>140||note.length>600||/[\x00-\x1f]/.test(title+intro)||/[\x00-\x09\x0b\x0c\x0e-\x1f]/.test(note))return 'Enter a name and short introduction. Use up to 600 characters for the update.';
 if(!['grove','press','dusk'].includes(f.theme)||!['all','plans','practice','none'].includes(f.show))return 'Choose a design and a section.';
 g.s.businessSite={slug,title,intro,note,theme:f.theme,show:f.show,version:(old?.version||0)+1,
  posted:g.clock.min,live:true,visits:0,socialVisits:0,sales:0,requests:0};
 return '';
}
export function siteShows(s,kind,minute){
 return !!s?.live&&s.posted<=minute&&(s.show==='all'||s.show===kind);
}
export function planListings(g){return Object.values(g.s.planShop?.offers||{});}
export function managePlans(g,action,f){
 if(g.saveDisabled||g.s.busted||!g.livingFullInternet()||!hostingStatus(g,'citydirectory.net').ok)return 'Connect to City Directory first.';
 const key=f.topic;
 if(!Object.hasOwn(planTopics,key))return 'Choose a planner category.';
 const old=g.s.planShop?.offers[key];
 if(String(f.version||'0')!==String(old?.version||0))return 'This listing changed. Refresh before editing it.';
 if(action==='plan-retire'){
  if(!old?.live)return 'Listing unavailable.';
  old.live=false;old.version++;
  return 'Listing withdrawn. Existing copies still work.';
 }
 const title=String(f.title||'').trim(),price=Number(f.price);
 const steps=String(f.steps||'').trim().split(/\r?\n/).map(x=>x.trim());
 if(!title||title.length>48||/[\x00-\x1f]/.test(title))return 'Use a title of 1–48 characters.';
 if(!Number.isSafeInteger(price)||price<1||price>20)return 'Enter a whole price from $1 to $20.';
 if(steps.length!==3||new Set(steps.map(x=>x.toLowerCase())).size!==3||steps.some(x=>x.length<4||x.length>90||/[\x00-\x1f]/.test(x)))return 'Write three different steps, one per line, each 4–90 characters.';
 const shop=g.s.planShop??={offers:{},sales:[],units:0,revenue:0};
 const cover=['sage','ink','clay'].includes(f.cover)?f.cover:'sage';
 shop.offers[key]={topic:key,title,price,steps,cover,version:(old?.version||0)+1,live:true,posted:g.clock.min,views:0,units:0};
 return 'Published '+title+' for $'+price+'.';
}
export function visitPlanShop(g,net,m,p,minute,via){
 const shop=g.s.planShop;
 if(!shop||g.s.busted||g.saveDisabled||net.player||m.role!=='home'||m.powered===false||!p||p.age<18||
   p.id!==m.personId||!m.users.includes(p.login)||!m.environment?.packages?.includes('Personal Planner')||
   Math.floor(minute/60)!==Math.floor(g.clock.min/60)||!['webseek.net','citydirectory.net','statusphere.net'].includes(via))return false;
 const topic=activePurpose(p,minute)?.kind;
 const item=shop.offers[topic];
 if(!item?.live||item.posted>minute||p.plansOwned?.[topic]||!hostingStatus(g,'citydirectory.net').ok)return false;
 const day=Math.floor(minute/DAY);
 if(p.planVisit?.day===day)return false;
 const site=g.s.businessSite;
 const social=via==='statusphere.net';
 if(social){
  const feed=g.s.social;
  if(!siteShows(site,'plans',minute)||!feed?.profiles?.[p.id]||!hostingStatus(g,via).ok)return false;
  const url=siteURL(site);
  const post=feed.posts.slice(0,40).find(x=>x.minute<=minute&&x.minute>=minute-3*DAY&&x.reference?.url===url);
  if(!post)return false;
  const id=g.npcEventId(minute,net.ip+':'+m.lan+':feed');
  g.npcRoutineRecord(net,m,'Browser opened '+via+'/post/'+post.id,id,minute);
  g.npcNetworkRecord?.(net,m.lan,via,'Statusphere post',id,minute);
  site.socialVisits=(site.socialVisits||0)+1;
 }
 p.planVisit={day,topic};
 item.views++;
 if(siteShows(site,'plans',minute)&&(social||via==='webseek.net')){
  site.visits++;
  const page=siteURL(site);
  g.npcRoutineRecord(net,m,'Browser opened '+page+' via '+via,g.npcEventId(minute,net.ip+':'+m.lan+':site'),minute);
  via=page;
 }
 const event=g.npcEventId(minute,net.ip+':'+m.lan+':market');
 g.npcRoutineRecord(net,m,'Browser opened '+shopURL+'?topic='+topic+' via '+via,event,minute);
 g.npcNetworkRecord?.(net,m.lan,'citydirectory.net','Planner listing',event,minute);
 // One consideration per resident/day, independent of page refreshes.
 const willingness=hashStr(g.s.seed+'|plan|'+p.id+'|'+day)%100;
 const threshold=Math.max(1,42-2*item.price-15*(p.persona?.frugality??.5));
 const price=item.price,folder='/home/'+p.login+'/Desktop',path=folder+'/Planner-'+topic+'.txt';
 const parent=getNode(m.fs,folder);
 if(willingness>=threshold||!p.accChk||g.acctBalance(p.accChk)-price<Math.max(120,7*g._residentDailyCosts(p))||
   parent?.t!=='d'||parent.o!==p.login||getNode(m.fs,path))return true;
 const content=[item.title,...item.steps.map(x=>'[ ] '+x)].join('\n');
 const tx=g.tx(p.accChk,g.p.accChk,price,'Planner sale · '+item.title);
 if(!tx)return true;
 put(m.fs,path,file(content,p.login,false),g.clock.min);
 (p.plansOwned??={})[topic]={path,hash:hashStr(content),bought:g.clock.min};
 if(site&&via===siteURL(site))site.sales++;
 item.units++;shop.units++;shop.revenue+=price;
 shop.sales.unshift({id:tx.id,title:item.title,topic,price,minute:g.clock.min,via:social?'statusphere.net → '+via:via});
 if(shop.sales.length>30)shop.sales.length=30;
 g.npcRoutineRecord(net,m,'Personal Planner saved '+path,event,minute);
 return true;
}
function planText(p,m,minute){
 const topic=activePurpose(p,minute)?.kind,copy=p.plansOwned?.[topic];
 if(!copy||minute<copy.bought||copy.path!=='/home/'+p.login+'/Desktop/Planner-'+topic+'.txt')return '';
 const n=getNode(m.fs,copy.path);
 if(n?.t!=='f'||n.x||n.p||n.o!==p.login||hashStr(n.c)!==copy.hash)return '';
 return '\n\n'+n.c;
}
