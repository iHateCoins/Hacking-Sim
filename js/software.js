// Fictional software catalog and existing ledger-backed tool licenses.
import { SHOP_ITEMS } from './data.js';
import { serviceHealth,packageVersions,stagedService } from './software-state.js';
import { purposeAppBonus } from './npc-tasks.js';
import { applicationAvailable,enrollApplications } from './application-state.js';
export const NPC_PACKAGES={
 'Prestige OS Desktop':{cost:[.8,.05,0],purpose:'Desktop environment',kind:'system'},
 'Prestige OS Server':{cost:[1,.06,0],purpose:'Server environment',kind:'system'},
 'Prestige Router':{cost:[.25,.03,0],purpose:'Gateway environment',kind:'system'},
 'Service Console':{cost:[.5,.08,0],purpose:'Service administration'},
 'Files':{cost:[.15,.04,0],purpose:'File navigation',interactive:true},
 'Notepad':{cost:[.12,.02,0],purpose:'Text notes',interactive:true},
 'Browser':{cost:[.65,.12,0],purpose:'Web browsing',interactive:true},
 'Mail':{cost:[.25,.04,0],purpose:'Correspondence',interactive:true,work:true},
 'Office Suite':{cost:[.75,.10,0],purpose:'Work documents',interactive:true,work:true},
 'Ledger Desk':{cost:[.45,.10,0],purpose:'Accounting documents',interactive:true,work:true},
 'MAD Studio':{cost:[1.1,.28,0],purpose:'Project documents',interactive:true,work:true},
 'Media Studio':{cost:[1.4,.30,.35],purpose:'Creative projects',interactive:true},
 'Task Board':{cost:[.28,.06,0],purpose:'Resident-authored checklist utility',interactive:true,work:true},
 'Personal Budget':{cost:[.35,.09,0],purpose:'Scheduled personal financial reports'},
 'Business Summary':{cost:[.40,.10,0],purpose:'Scheduled operating reports'},
 'Work Planner':{cost:[.30,.08,0],purpose:'Daily work reports',interactive:true,work:true},
 'Personal Planner':{cost:[.30,.08,0],purpose:'Daily personal reports',interactive:true},
 'Security Monitor':{cost:[.35,.05,0],purpose:'Security monitoring',kind:'system'}
};
const builtin=[
 ['terminal','Terminal','Command line'],['files','Files','File management'],['notepad','Notepad','Text editing'],
 ['notebook','Investigator’s Notebook','Local investigation notes'],['browser','Web Browser','Web access'],['mail','Mail','Electronic mail'],['resources','Resource Monitor','Resource allocation'],
 ['developer','MAD Studio','Visual programming'],['programs','Program Manager','Launch and manage executables'],
 ['software','Software Center','Software inventory'],['living','Living & Network','Housing and connectivity'],
 ['hardware','Hardware','Computer assembly'],['defense','Network & Security','Owned infrastructure'],
 ['compute','Compute Manager','Workload management'],['exploits','Exploit DB','Library references'],['map','Network Map','Discovered devices and connections'],
 ['wallet','Wallet','Currency accounts'],['justice','Case Desk','Case status']
];
export function installedNpcPackages(net,m){
 const names=new Set(m.environment?.packages||[]);
 names.add(m.isRouter?'Prestige Router':m.role==='server'?'Prestige OS Server':'Prestige OS Desktop');
 if(net.sec>=3)names.add('Security Monitor');
 return [...names].map(name=>({name,kind:'application',purpose:'Installed package',...NPC_PACKAGES[name],available:applicationAvailable(m,name)}));
}
export function clearResidentSoftware(m){
 if(!m.environment)return;
 delete m.environment.npcTaskBoard;
 m.environment.packages=(m.environment.packages||[]).filter(name=>name!=='Task Board');
}
export function reconcileNpcPackages(m,person){
 if(!m.environment||m.isRouter||m.role==='server')return;
 if(m.environment.npcTaskBoard?.owner!==person?.id)clearResidentSoftware(m);
 const names=['Prestige OS Desktop','Files','Notepad','Browser','Mail'];
 if(m.role==='staff')names.push('Office Suite','Work Planner');
 if(m.role==='home')names.push('Personal Planner','Personal Budget');
 if(m.role==='staff'&&/account|teller|loan|clerk|office/i.test(person?.role||''))names.push('Ledger Desk','Business Summary');
 if(/admin|engineer|developer|design|technician|it manager/i.test(person?.role||''))names.push('MAD Studio');
 if(m.role==='home'&&m.environment.hardware?.gpu==='Dedicated')names.push('Media Studio');
 m.environment.packages=[...new Set([...(m.environment.packages||[]),...names])];
 if(m.environment.appDescriptors)enrollApplications(m);
}
// Relative preferences only; installed packages and normal activity/RAM gates
// still determine which applications are available.
function baseNpcAppWeight(name,person,staff){
 const role=person?.role||'',goal=person?.goal?.kind;
 if(staff){
  if(name==='Ledger Desk')return /account|teller|loan|clerk|office/i.test(role)?4:1;
  if(name==='MAD Studio')return /admin|engineer|developer|design|technician|it manager/i.test(role)?4:1;
  if(name==='Office Suite')return 3;
  if(name==='Work Planner')return 2;
  if(name==='Mail')return 2;
 }
 if(!staff&&name==='Personal Planner')return ['payoff','save','promotion'].includes(goal)?3:1;
 return 1;
}
export function npcAppWeight(name,person,staff,minute=Infinity){
 const searching=!staff&&!person?.employer&&person?.searchStarted!=null&&minute>=person.searchStarted&&minute-person.searchStarted<14*1440;
 const pending=!staff&&minute<person?.correspondenceUntil&&minute>=person.correspondenceUntil-1440;
 const bonus=searching&&['Mail','Browser','Personal Planner'].includes(name)?3:0;
 return baseNpcAppWeight(name,person,staff)+purposeAppBonus(name,person,staff,minute)+bonus+(pending&&name==='Mail'?5:0);
}
export function selectNpcApp(choices,person,staff,rng,minute=Infinity){
 if(!choices.length)return null;
 const weights=choices.map(x=>npcAppWeight(x.name,person,staff,minute));
 let pick=rng.next()*weights.reduce((a,b)=>a+b,0);
 for(let i=0;i<choices.length;i++){pick-=weights[i];if(pick<0)return choices[i].name;}
 return choices.at(-1).name;
}
export function npcProcessRow(name,kind='application'){
 const c=NPC_PACKAGES[name]?.cost||[.15,.04,0];
 return {name,kind,ram:c[0],cpu:c[1],gpu:c[2]};
}
export const softwareMethods={
 softwareCatalog(){
  return SHOP_ITEMS.map(x=>({...x,installed:this.hasItem(x.id),app:['netscope','scanlan'].includes(x.id)?x.id:null}));
 },
 buySoftware(id){
  const p=SHOP_ITEMS.find(x=>x.id===id);
  if(!p)return {err:'No such software.'};
  if(this.s.busted)return {err:'This profile has ended.'};
  if(!this.livingWorkReady())return {err:'Connect and join Accomplice to access software purchases.'};
  if(this.hasItem(id))return {err:'You own that already.'};
  if(this.p.money<p.price)return {err:'Not enough money. Need $'+p.price+'.'};
  if(!this.spend(p.price,'Tool: '+p.name))return {err:'Purchase could not be completed.'};
  this.p.items.push(id);
  this.log?.(this.homeNet?.machines[1],'[system] Software entitlement installed · '+p.name);
  return {ok:true,message:'Installed '+p.name+'. Balance $'+this.p.money+'.'};
 },
 softwareVersions(){return packageVersions(this);},
 softwareInventory(net=this.homeNet,m=this.homeNet.machines[1]){
  if(!net||!m||!net.machines.includes(m))return [];
  const services=(m.services||[]).map(s=>{const h=serviceHealth(m,s);return {name:s.name+' service',kind:'service',purpose:'Version '+s.ver+' · '+h.reason,state:h.state,active:h.state==='Running'&&(!net.player||m.active!==false)};});
  if(m.softwareSchema===1&&!m.isRouter)for(const p of packageVersions(this)){
   if(m.services.some(s=>s.name===p.name))continue;
   const s=stagedService(m,p.name);
   if(s)services.push({name:s.name+' service',kind:'service',purpose:'Version '+s.ver+' · Installed package',state:'Stopped',active:false});
  }
  if(!net.player){
   const running=new Set(this.npcSnapshot(net,m).rows.map(r=>r.name));
   return [...installedNpcPackages(net,m).map(p=>({...p,state:p.available?undefined:'Unavailable',active:p.available&&running.has(p.name)})),...services.map(p=>({...p,active:p.active&&running.has(p.name)}))];
  }
  if(net!==this.homeNet)return [];
  if(m!==this.homeNet.machines[1])return [{name:m.isRouter?'Prestige Router':'Prestige OS Server',kind:'system',purpose:'Owned infrastructure',active:m.active!==false},...services];
  const windows=this.resourceWindows?.()||[];
  const apps=builtin.map(([id,name,purpose])=>({id,name,purpose,kind:'application',app:id,active:windows.some(w=>w.kind===id)}));
  const paid=this.softwareCatalog().filter(p=>p.installed).map(p=>({...p,kind:'licensed',purpose:p.desc,active:p.app?windows.some(w=>w.kind===p.app):null}));
  for(const id of this.p.items)if(!SHOP_ITEMS.some(p=>p.id===id))paid.push({id,name:id,kind:'legacy license',purpose:'Existing entitlement',active:null});
  return [{name:'Prestige OS Desktop',kind:'system',purpose:'Primary environment',active:true},...apps,...paid,...services];
 }
};
