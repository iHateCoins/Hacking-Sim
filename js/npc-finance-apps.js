// Scheduled resident-local reports, using trusted visual templates and existing ledger data.
import {newProgram,literal,variable,runProgram} from './visual-program.js';
import {getNode,put,file,updateContent} from './fs.js';
import {hashStr} from './rng.js';
import {DAY} from './clock.js';
import {purposeFinanceApp} from './npc-tasks.js';
import {applicationAvailable} from './application-state.js';
export const FINANCE_APPS=['Personal Budget','Business Summary'];
const accounting=role=>/account|teller|loan|clerk|office/i.test(role||'');
export function financeAppFor(m,p,net){
 if(!p||net.player||m.isRouter||m.personId!==p.id||!m.users.includes(p.login))return null;
 if(m.role==='home')return 'Personal Budget';
 if(m.role==='staff'&&p.employer===net.orgId&&accounting(p.role))return 'Business Summary';
 return null;
}
// Stable daily slot, distributed across devices. No missed-slot replay.
export function financeSlot(seed,net,m,p,minute){
 const name=financeAppFor(m,p,net);
 if(!name||m.powered===false||!m.environment?.packages?.includes(name)||!applicationAvailable(m,name))return null;
 const day=Math.floor(minute/DAY),hour=Math.floor((minute-day*DAY)/60);
 const slot=(name==='Personal Budget'?18:10)+hashStr(seed+':'+net.ip+':'+m.lan+':'+p.id)%3;
 if(hour!==slot||name==='Business Summary'&&[0,6].includes((day+2)%7))return null;
 return name;
}
export function financePackage(name){
 if(!FINANCE_APPS.includes(name))return null;
 const personal=name==='Personal Budget',program=newProgram();
 const fields=personal?['Checking','Savings','Outstanding debt','Monthly debt payments']:['Operating balance','Employee count','Recent inflows','Recent outflows'];
 program.inputs=[{name:'context',type:'string',default:''},{name:'asOf',type:'string',default:''},...fields.map((_,i)=>({name:'amount'+i,type:'number',default:0}))];
 const op=(op,...args)=>({kind:'operation',op,args});
 const display=value=>({kind:'display',value});
 const label=(label,key)=>display(op('concat',literal(label+': '),op('toText',variable(key))));
 program.body=[display(literal(name)),label('Context','context'),label('Snapshot game minute','asOf'),...fields.map((x,i)=>label(x,'amount'+i)),
 {kind:'set',name:'net',value:personal?op('sub',op('add',variable('amount0'),variable('amount1')),variable('amount2')):op('sub',variable('amount2'),variable('amount3'))},label(personal?'Net liquid position':'Net recorded cash flow','net')];
 program.interface={components:[{kind:'heading',text:name},...program.inputs.map((x,i)=>({kind:'input',text:i<2?x.name:fields[i-2],bind:x.name})),{kind:'button',text:'Calculate'},{kind:'output',text:'Summary'}]};
 return {format:'greyline.executable',version:1,name,revision:1,program};
}
export function financeInputs(g,net,m,name){
 const sim=g.world.sim,p=sim.people[m.personId];
 if(financeAppFor(m,p,net)!==name||typeof g.acct!=='function'||typeof g.acctBalance!=='function')return null;
 const owned=(id,type,owner)=>{const a=g.acct(id);return a?.owner?.type===type&&a.owner.id===owner?a:null;};
 let amounts,context;
 if(name==='Personal Budget'){
  if(!owned(p.accChk,'person',p.id)||!owned(p.accSav,'person',p.id)||typeof g.loansOf!=='function')return null;
  const loans=g.loansOf(p.id);
  amounts=[g.acctBalance(p.accChk),g.acctBalance(p.accSav),loans.reduce((sum,x)=>sum+x.balance,0),loans.reduce((sum,x)=>sum+x.payment,0)];
  context=p.full||p.login;
 }else{
  const org=sim.orgs[p.employer],account=org&&owned(org.accOp,'org',org.id);
  if(!account)return null;
  const history=(account.history||[]).filter(x=>x.t>=g.clock.min-7*DAY&&x.t<=g.clock.min);
  amounts=[g.acctBalance(org.accOp),org.employees.length,history.reduce((sum,x)=>sum+Math.max(0,x.amt),0),history.reduce((sum,x)=>sum+Math.max(0,-x.amt),0)];
  context=org.name+' — retained ledger entries, last 7 days';
 }
 if(!amounts.every(Number.isFinite))return null;
 return {context:String(context).slice(0,240),asOf:String(Math.floor(g.clock.min)),...Object.fromEntries(amounts.map((x,i)=>['amount'+i,x]))};
}
export function runNpcFinance(g,net,m,name,minute,foreground=null){
 // Routine activity may reconstruct past hourly sessions; do not run a
 // missed financial task with today's ledger and a historical timestamp.
 if(Math.floor(minute/60)!==Math.floor(g.clock.min/60)||!applicationAvailable(m,name))return false;
 const p=g.world.sim.people[m.personId];
 if(financeSlot(g.s.seed,net,m,p,minute)!==name&&!(name==='Personal Budget'&&financeAppFor(m,p,net)===name&&m.powered!==false&&m.environment?.packages?.includes(name)&&m.environment.packages.includes(foreground)&&purposeFinanceApp(p,minute,foreground)===name))return false;
 const day=Math.floor(minute/DAY),prev=m.environment.financeRun;
 if(prev?.owner===p.id&&prev.day===day)return false;
 const home='/home/'+p.login,folder=home+'/Desktop';
 if(getNode(m.fs,home)?.o!==p.login||getNode(m.fs,folder)?.t!=='d'||getNode(m.fs,folder)?.o!==p.login)return false;
 const pkg=financePackage(name),text=JSON.stringify(pkg),path=folder+'/'+name+'.pex',oldPkg=getNode(m.fs,path);
 if(oldPkg&&(oldPkg.t!=='f'||!oldPkg.x||oldPkg.o!==p.login||oldPkg.p||oldPkg.c!==text))return false;
 const reportName=name+' report.txt',reportPath=folder+'/'+reportName,old=getNode(m.fs,reportPath);
 if(old&&(old.t!=='f'||old.x||old.o!==p.login||old.p||old.npcFinance?.owner!==p.id||old.npcFinance.hash!==hashStr(old.c)))return false;
 const inputs=financeInputs(g,net,m,name);if(!inputs)return false;
 const result=runProgram(pkg.program,null,inputs);if(!result.ok)return false;
 const content=result.output.join('\n');
 if(!oldPkg)put(m.fs,path,file(text,p.login,false,true),minute);
 const node=old||put(m.fs,reportPath,file(content,p.login,false),minute);
 if(old)updateContent(node,content,Math.max(node.modified??minute,minute));
 node.npcFinance={owner:p.id,hash:hashStr(content)};
 m.environment.financeRun={owner:p.id,day,minute,name,steps:result.steps};
 g.npcRoutineRecord(net,m,name+' scheduled report saved · '+reportName,g.npcEventId(minute,net.ip+':'+m.lan+':finance'),minute);
 return true;
}
