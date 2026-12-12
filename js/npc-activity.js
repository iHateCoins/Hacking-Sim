import {considerPractice} from './investigations.js';
import {personalPriority} from './npc-goals.js';
import {npcAdminRoutine,residentMaintenance,platformMaintenance} from './npc-admin.js';
import { applicationAvailable } from './application-state.js';
import {businessPriority} from './npc-business.js';
import {activePurpose,purposeHosts,rememberResearch,researchNote,purposeFinanceApp} from './npc-tasks.js';
import {hostingStatus} from './hosting-status.js';
import {serviceOperational} from './software-state.js';
import {purposefulParticipation} from './npc-public.js';
import {recentExperienceNote} from './npc-memory.js';
import { getNode, put, file, updateContent, nodeMetadata, markModified } from './fs.js';
// Fictional NPC application schedules and correlated activity records.
// No external connections or host processes. Time is the game clock.
import { RNG, hashStr } from './rng.js';
import { DAY, fmt } from './clock.js';
import { installedNpcPackages, npcProcessRow, selectNpcApp } from './software.js';
import { npcPlannerActivity,visitPlanShop,siteShows,siteURL } from './npc-planner.js';
import { financeSlot,runNpcFinance } from './npc-finance-apps.js';
import { developNpcSoftware,adoptNpcSoftware,useNpcSoftware } from './npc-software.js';
import { publishNpcUtility } from './software-public.js';
import {authenticateVirtualAccount,replaceVirtualPasswords,makeGamePassword} from './credentials.js';
import {TRAITS} from './data.js';
const STEP=15, MAX_STEPS=96;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const make=npcProcessRow;
const gateway=net=>net.machines.find(m=>m.isRouter);
const owns=(m,p)=>!!p&&m.personId===p.id&&m.users.includes(p.login);
// Resident memory is distinct from the current device account. A player
// change does not teach the NPC the new password or end an existing login.
const rememberedPassword=(m,p)=>m.role==='staff'?p?.workPw:p?.homePw;
function residentLoginAvailable(m,p){
 if(!p||!owns(m,p))return false;
 const a=m.environment?.auth;
 if(a?.owner===p.id&&a.user===p.login&&a.loggedIn)return true;
 return authenticateVirtualAccount(m,p.login,rememberedPassword(m,p));
}
function recoveryActor(g,net,m,p){
 if(m.role==='home')return net.householdId===p.household?p:null;
 const org=g.world.sim.orgs[net.orgId],admin=g.world.sim.people[org?.adminId];
 if(!org||!admin||p.employer!==org.id||admin.employer!==org.id||!org.employees.includes(p.id)||!org.employees.includes(admin.id))return null;
 if(admin.id===p.id)return admin; // verified organization administrator on site
 const desk=net.machines.find(x=>x.role==='staff'&&owns(x,admin)&&x.powered!==false&&x.environment?.auth?.loggedIn&&x.environment.auth.owner===admin.id&&x.environment.auth.user===admin.login);
 return desk?admin:null;
}
// Called only at existing simulated activity boundaries. No per-frame scans.
export function npcAuthenticationStep(g,net,m,planned,minute){
 if(!['home','staff'].includes(m.role))return true;
 const p=g.world.sim.people[m.personId],env=m.environment;
 if(!env)return false;
 const want=!!(planned.active||planned.scheduled),prior=env.auth;
 const same=prior&&p&&prior.owner===p.id&&prior.user===p.login;
 const event=(label)=>g.npcRoutineRecord(net,m,label,g.npcEventId(minute,net.ip+':'+m.lan+':auth:'+label),minute);
 if(!p||!owns(m,p)||m.powered===false||!want){
  if(prior?.loggedIn){prior.loggedIn=false;event('Account session closed · '+prior.user);}
  if(prior&&!same)delete env.auth;
  return false;
 }
 const a=same?prior:(env.auth={owner:p.id,user:p.login,loggedIn:false,retryAt:minute,failedSince:null});
 if(a.loggedIn)return true;
 if(minute<a.retryAt)return false;
 const remembered=rememberedPassword(m,p);
 if(authenticateVirtualAccount(m,p.login,remembered)){
  a.loggedIn=true;a.failedSince=null;a.retryAt=minute;event('Account authenticated · '+p.login);return true;
 }
 a.retryAt=minute+60;
 if(a.failedSince==null){
  a.failedSince=minute;event('Authentication failed · '+p.login);event('Account recovery requested · '+p.login);return false;
 }
 const delay=m.role==='home'?120:240;
 if(minute-a.failedSince<delay||Math.floor(minute/60)!==Math.floor(g.clock.min/60))return false;
 const actor=recoveryActor(g,net,m,p);if(!actor)return false;
 const rng=new RNG('npc-account-recovery:'+g.s.seed+':'+net.ip+':'+m.lan+':'+p.id+':'+minute);
 const credential=makeGamePassword(rng,p.passwordPolicy??TRAITS[p.trait]?.strength??2),password=credential.pw;
 if(!replaceVirtualPasswords(g,m,{...m.pw,[p.login]:password}))return false;
 if(m.role==='home'){p.homePw=password;p.homePwS=credential.s;}
 else{p.workPw=password;p.workPwS=credential.s;}
 a.failedSince=null;a.loggedIn=true;a.retryAt=minute;
 event('Account recovered · '+p.login+' · authorized by '+actor.login);
 event('Account authenticated · '+p.login);return true;
}
export function npcDeviceSnapshot(seed,net,m,sim,minute,planned=false){
  if(m.powered===false)return {active:false,app:null,rows:[],ram:0,cpu:0,gpu:0,hardware:m.environment?.hardware||{cores:2,ram:4,gpu:'Integrated',condition:100}};
  const p=sim.people[m.personId],day=Math.floor(minute/DAY);
  const hour=Math.floor((minute-day*DAY)/60),weekend=[0,6].includes((day+2)%7);
  const schedule=new RNG('npc-schedule:'+seed+':'+day+':'+(p?.id||net.ip+':'+m.lan));
  const start=8+schedule.int(-1,1),end=start+8;
  const staff=m.role==='staff'&&owns(m,p)&&p.employer===net.orgId;
  const home=m.role==='home'&&owns(m,p);
  const workHours=!!p?.employer&&!weekend&&hour>=start&&hour<end;
  const homeHours=home&&!workHours&&(hour>=6&&hour<8||hour>=17&&hour<23||(!p?.employer||weekend)&&hour>=9&&hour<17);
  const r=new RNG('npc-slot:'+seed+':'+day+':'+net.ip+':'+m.lan+':'+hour);
  const loginAllowed=planned||!['home','staff'].includes(m.role)||residentLoginAvailable(m,p);
  const active=!!(staff&&workHours&&r.chance(.88)||homeHours&&r.chance(.72))&&loginAllowed;
  const server=m.role==='server',router=m.isRouter;
  const packages=installedNpcPackages(net,m);
  const rows=[make(router?'Prestige Router':server?'Prestige OS Server':'Prestige OS Desktop','system')];
  for(const svc of m.services||[])if(serviceOperational(m,svc))rows.push(make(svc.name+' service','service'));
  if(net.sec>=3)rows.push(make('Security Monitor','system'));
  if(server&&packages.some(p=>p.name==='Service Console'&&p.available))rows.push(make('Service Console'));
  let app=null;
  if(active){
    const pool=packages.filter(x=>x.interactive&&x.available);
    const preferred=staff?pool.filter(x=>x.work):pool;
    const choices=preferred.length?preferred:pool;
    app=selectNpcApp(choices,p,staff,r,minute);
    if(app)rows.push(make(app));
  }
  const hardware=m.environment?.hardware||{cores:2,ram:4,gpu:'Integrated',condition:100};
  const total=()=>rows.reduce((n,x)=>n+x.ram,0);
  if(app&&total()>hardware.ram){rows.pop();app=null;}
  let scheduled=null;
  const scheduledName=financeSlot(seed,net,m,p,minute)||(home&&m.environment?.packages?.includes('Personal Budget')?purposeFinanceApp(p,minute,app):null);
  if(loginAllowed&&scheduledName&&applicationAvailable(m,scheduledName)){const row=make(scheduledName,'scheduled');if(total()+row.ram<=hardware.ram){rows.push(row);scheduled=scheduledName;}}
  const cpu=clamp(rows.reduce((n,x)=>n+x.cpu,0)*4/hardware.cores/Math.max(.2,hardware.condition/100),0,1);
  const gpu=hardware.gpu==='Dedicated'?clamp(rows.reduce((n,x)=>n+x.gpu,0),0,1):0;
  return {active,app,scheduled,rows,ram:total(),cpu:Math.round(cpu*100),gpu:Math.round(gpu*100),hardware};
}
export const npcActivityMethods={
  npcSnapshot(net,m,minute=this.clock.min){
    return npcDeviceSnapshot(this.s.seed,net,m,this.world.sim,minute);
  },
  // The scheduler plans independently of authentication; the activity step
  // enforces login and recovery against live state. Both cache paths share this.
  npcPlannedSnapshot(net,m,minute){
    if(m.isRouter||!['home','staff'].includes(m.role))return {active:false,app:null};
    const {active,app,scheduled}=npcDeviceSnapshot(this.s.seed,net,m,this.world.sim,minute,true);
    return {active,app,scheduled};
  },
  // Only routine activity is cached; live process inventories remain fresh.
  // Check every input affecting scheduled active/app or RAM admission.
  npcRoutineSnapshot(net,m,minute){
    if(m.isRouter||!['home','staff'].includes(m.role))return {active:false,app:null};
    const p=this.world.sim.people[m.personId],env=m.environment;
    const inputs=[this.s.seed,Math.floor(minute/60),net.ip,net.orgId,net.sec,m.lan,m.role,m.personId,p?.id,p?.login,p?.employer,p?.role,p?.goal?.kind,activePurpose(p,minute)?.kind,
      !!p&&m.users.includes(p.login),env?.hardware?.ram,m.powered,...(m.services||[]).map(s=>s.name+':'+serviceOperational(m,s)),...(env?.packages||[]).map(name=>name+':'+applicationAvailable(m,name))];
    this.npcRoutineCache??=new WeakMap();
    const old=this.npcRoutineCache.get(m);
    if(old&&old.inputs.length===inputs.length&&inputs.every((v,i)=>v===old.inputs[i]))return old.snapshot;
    const snapshot=this.npcPlannedSnapshot(net,m,minute);
    this.npcRoutineCache.set(m,{inputs,snapshot});return snapshot;
  },
  npcEventId(minute,scope){
    return 'GL-'+Math.floor(minute).toString(36)+'-'+hashStr(scope).toString(36);
  },
  npcRoutineRecord(net,m,text,id,minute){
    if(!net||net.player||!m)return;
    this.log(m,'[routine] ['+id+'] '+text,minute);
  },
  npcServiceActivity(net,m,snap,minute){
    if(!snap.active||m.role!=='staff'||!['Office Suite','Ledger Desk','MAD Studio'].includes(snap.app))return;
    const p=this.world.sim.people[m.personId],org=this.world.sim.orgs[net.orgId];
    if(!owns(m,p)||!org||p.employer!==org.id)return;
    const servers=net.machines.filter(x=>x!==m&&x.role==='server'&&x.powered!==false&&x.services?.some(s=>['sql','http'].includes(s.name)&&serviceOperational(x,s)));
    if(!servers.length)return;
    const r=new RNG('npc-service:'+this.s.seed+':'+net.ip+':'+m.lan+':'+minute);
    if(!r.chance(.35))return;
    const server=r.pick(servers),service=server.services.find(s=>['sql','http'].includes(s.name)&&serviceOperational(server,s));
    const id=this.npcEventId(minute,net.ip+':'+m.lan+':'+server.lan+':service');
    this.npcRoutineRecord(net,m,snap.app+' · directory request · '+server.host+' · '+server.lan,id,minute);
    this.npcRoutineRecord(net,server,'Service request · '+service.name+' · workstation '+m.host+' · '+m.lan,id,minute);
    this.npcNetworkRecord?.(net,m.lan,server.lan,service.name,id,minute);
  },
  npcSaveDocument(net,m,snap,minute){
    if(net.player||!snap.active||!['Notepad','Office Suite','Ledger Desk','MAD Studio','Media Studio'].includes(snap.app))return;
    const sim=this.world.sim,p=sim.people[m.personId];
    if(!owns(m,p)||!m.environment)return;
    const day=Math.floor(minute/DAY);
    if(m.environment.documentDay===day)return;
    const folder='/home/'+p.login+'/Desktop',parent=getNode(m.fs,folder);
    if(parent?.t!=='d'||parent.o!==p.login)return;
    const staff=m.role==='staff',org=sim.orgs[p.employer];
    if(staff&&(!org||org.id!==net.orgId))return;
    const r=new RNG('npc-document:'+this.s.seed+':'+day+':'+p.id+':'+snap.app);
    const people=ids=>(ids||[]).map(id=>sim.people[id]).filter(q=>q&&q.id!==p.id&&q.email);
    const contacts=staff?people(org.employees):people(p.contacts);
    const contact=contacts.length?r.pick(contacts):null;
    const contactLine=contact?(staff?'Follow up with ':'Get in touch with ')+(contact.full||contact.login||contact.email)+' ('+contact.email+').':'';
    let name,lines;
    if(staff&&snap.app==='Ledger Desk'){
      name='Accounts checklist.txt';
      lines=[org.name+' — accounts checklist','Review outstanding paperwork before the next reconciliation.','Check whether any account records need clarification.',contactLine];
    }else if(snap.app==='Media Studio'){
      name='Creative project.txt';
      lines=['Creative project outline','Concept: '+r.pick(['family photo album','neighborhood poster','personal portfolio']),'Select the layout and review the draft.',contactLine];
    }else if(snap.app==='MAD Studio'){
      name='Project notes.txt';
      lines=[staff?org.name+' — project notes':'Personal project notes','Review outstanding changes.','Prepare a list of issues to revisit before the next release.',contactLine];
    }else if(staff){
      name='Work notes.txt';
      lines=[org.name+' — '+(p.role||'staff'),businessPriority(org,p)||'Priorities: review pending requests and prepare for the next team discussion.',contactLine];
    }else{
      name='Personal plans.txt';
      const goal={payoff:'Put extra money toward outstanding debt.',save:'Build up emergency savings.',promotion:'Discuss opportunities for advancement.'}[p.goal?.kind];
      lines=['Things to do',personalPriority(p,minute)||goal||'Review upcoming expenses and plans for the week.',contactLine];
      const research=researchNote(p,minute);
      if(research)lines.push(research);
      const recent=recentExperienceNote(p,minute);
      if(recent)lines.push('Recent: '+recent);
      if(org)lines.push('Work: '+org.name+' — '+(p.role||'staff'));
    }
    // Use only information available when this document was saved.
    const recent=x=>x&&x.minute<=minute&&minute-x.minute<7*DAY;
    if(!staff&&name==='Personal plans.txt'){
      const sale=p.experience?.lastPurchase;
      if(recent(sale))lines.push('Paid '+sale.merchant+' $'+sale.amount+' for '+sale.item+' on '+fmt(sale.minute).date+'.');
    }
    if(staff&&name==='Accounts checklist.txt'){
      const order=org.operatingPlan?.lastOrder,supplier=sim.orgs[order?.supplier];
      if(supplier&&recent(order))lines.push('Match the '+fmt(order.minute).date+' payment to '+supplier.name+' ($'+order.amount+') with the invoice for '+order.product+'.');
    }
    const path=folder+'/'+name,old=getNode(m.fs,path);
    const content=lines.filter(Boolean).join('\n');
    // Only update our own unmodified generated documents. Never replace a
    // resident/player-authored file with the same name or a contract record.
    if(old&&(old.t!=='f'||old.x||old.o!==p.login||old.npcDocument?.owner!==p.id||old.npcDocument.hash!==hashStr(old.c)))return;
    if(old?.c===content)return;
    const node=old||put(m.fs,path,file(content,p.login,false),minute);
    if(old)updateContent(node,content,Math.max(node.modified??minute,minute));
    node.npcDocument={owner:p.id,hash:hashStr(content)};
    m.environment.documentDay=day;
    const id=this.npcEventId(minute,net.ip+':'+m.lan+':document');
    // The system log records that a save occurred, not the document contents.
    // The file's modification time supplies the link between the two.
    this.npcRoutineRecord(net,m,snap.app+' saved '+name,id,minute);
  },
  // An owner notices ordinary desktop notes during their own computer use.
  // Keep unknown legacy files, executables, system files and contract targets.
  npcHousekeeping(net,m,snap,minute){
    if(net.player||m.role!=='home'||m.powered===false||!snap.active||!['Files','Notepad','Personal Planner'].includes(snap.app)||!m.environment)return 0;
    if(Math.floor(minute/60)!==Math.floor(this.clock.min/60))return 0;
    const p=this.world.sim.people[m.personId];if(!owns(m,p))return 0;
    const folder='/home/'+p.login+'/Desktop',parent=getNode(m.fs,folder);
    if(parent?.t!=='d'||parent.o!==p.login)return 0;
    const day=Math.floor(minute/DAY),order=Math.max(0,Math.min(1,Number(p.persona?.frugality??.5))),caution=1-Math.max(0,Math.min(1,Number(p.persona?.risk??.5)));
    const interval=3+Math.round((1-order)*5),previous=m.environment.housekeeping;
    if(previous?.owner===p.id&&day-previous.day<interval)return 0;
    if(previous?.owner!==p.id&&day%interval!==hashStr(this.s.seed+':tidy:'+p.id)%interval)return 0;
    m.environment.housekeeping={owner:p.id,day,minute,removed:0};
    const jobs=[...(this.s.jobs?.active||[]),...(this.s.jobs?.open||[])];
    const candidates=[];
    for(const [name,n] of Object.entries(parent.c)){
      const path=folder+'/'+name;
      if(n.t!=='f'||n.x||n.o!==p.login||!name.toLowerCase().endsWith('.txt'))continue;
      if(jobs.some(j=>j.ip===net.ip&&j.lan===m.lan&&j.path===path))continue;
      const age=Number.isFinite(n.modified)?(minute-n.modified)/DAY:null;
      if(age===null||age<0)continue;
      // Optional local-writing notes have a dedicated oldest-first cap.
      // Never infer that an unmarked note is disposable merely from its name.
      if(n.npcWriting)continue;
      const inv=this.s.investigations||{};
      if([...(inv.incidents||[]),...(inv.financials||[]),...(inv.personal||[])].some(q=>q.ip===net.ip&&q.lan===m.lan&&(q.observation?.path===path||q.response?.path===path)))continue;
      const changed=n.playerDesktopEdit===true||[n.npcDocument,n.npcPlanner,n.npcWriting,n.npcChecklist].some(meta=>meta?.owner===p.id&&meta.hash!==hashStr(n.c));
      // NPCs are not omniscient: the marker is only an input to a periodic
      // owner review. It never creates a security report or player heat.
      const unknown=changed&&age>=1+Math.round((1-caution)*5);
      if(unknown)candidates.push({name,n,age,changed});
    }
    candidates.sort((a,b)=>Number(b.changed)-Number(a.changed)||b.age-a.age||a.name.localeCompare(b.name));
    const limit=1+Math.round(order*3);let removed=0;
    for(const {name,n} of candidates.slice(0,limit)){
      if(parent.c[name]!==n)continue;
      delete parent.c[name];markModified(parent,minute);removed++;
      this.npcRoutineRecord(net,m,'Files · removed '+name,this.npcEventId(minute,net.ip+':'+m.lan+':tidy:'+name),minute);
    }
    m.environment.housekeeping.removed=removed;return removed;
  },
  npcBrowserActivity(net,m,snap,minute){
    if(net.player||!snap.active||snap.app!=='Browser')return;
    const sim=this.world.sim,p=sim.people[m.personId];
    if(!owns(m,p))return;
    const r=new RNG('npc-browser:'+this.s.seed+':'+p.id+':'+minute);
    // Do not retrospectively use today's objectives during catch-up.
    const purpose=m.role==='home'&&Math.floor(minute/60)===Math.floor(this.clock.min/60)?activePurpose(p,minute):null;
    if(!r.chance(purpose ? .75 : .3))return;
    const practice=this.s.investigations?.practice;
    const requests=practice?.requests;
    if(m.role==='home'&&practice?.live&&practice.leads.length&&hostingStatus(this,'citydirectory.net').ok&&considerPractice(this,p,minute)){
      const site=this.s.businessSite;
      if(siteShows(site,'practice',minute)){
        site.visits++;
        if(practice.requests>requests)site.requests++;
        this.npcRoutineRecord(net,m,'Browser opened '+siteURL(site)+' via City Directory',this.npcEventId(minute,net.ip+':'+m.lan+':site'),minute);
      }
      const event=this.npcEventId(minute,net.ip+':'+m.lan+':classified');
      this.npcRoutineRecord(net,m,'Browser opened citydirectory.net/classifieds',event,minute);
      this.npcNetworkRecord?.(net,m.lan,'citydirectory.net','Classifieds',event,minute);
      return;
    }
    const candidates=[p.employer,p.bank,...(p.contacts||[]).map(id=>sim.people[id]?.employer)];
    const available=host=>{
      const target=this.world.nets[this.world.domains?.[host]];
      return target&&!target.player&&hostingStatus(this,host).ok?{host,net:target}:null;
    };
    const targets=[...new Set(candidates)].map(id=>sim.orgs[id]?.domain).filter(Boolean);
    const focused=purpose?purposeHosts(p,minute,sim).map(available).filter(Boolean):[];
    const directed=focused.length>0&&r.chance(.8);
    if(!directed&&purpose&&this.s.businessSite?.live&&this.s.planShop&&this.s.social?.profiles?.[p.id]&&
       visitPlanShop(this,net,m,p,minute,'statusphere.net'))return;
    const existing=directed?focused:targets.map(available).filter(Boolean);
    if(!existing.length)return;
    const dest=r.pick(existing),id=this.npcEventId(minute,net.ip+':'+m.lan+':browser');
    this.npcRoutineRecord(net,m,'Browser opened public page | '+dest.host,id,minute);
    this.npcNetworkRecord?.(net,m.lan,dest.host,'Public web page',id,minute);
    if(dest.net!==net)this.npcNetworkRecord?.(dest.net,net.ip,dest.host,'Public web request',id,minute);
    const host=hostingStatus(this,dest.host);
    if(host.managed&&host.ok&&host.m)this.npcRoutineRecord(host.net,host.m,'HTTP page served · '+dest.host,id,minute);
    if(directed&&this.s.planShop)visitPlanShop(this,net,m,p,minute,dest.host);
    if(directed){rememberResearch(p,minute,dest.host);purposefulParticipation(this,p,dest.host,minute);}
  },
  npcActivityStep(){
    const now=Math.floor(this.clock.min/STEP)*STEP,a=this.s.audit;
    if(!a)return;
    if(!Number.isFinite(a.activityMinute))a.activityMinute=now-STEP;
    if(a.activityMinute>=now)return;
    const first=Math.max(a.activityMinute+STEP,now-(MAX_STEPS-1)*STEP);
    for(let minute=first;minute<=now;minute+=STEP){
      for(const net of Object.values(this.world.nets)){
        if(net.player)continue;
        for(const m of net.machines){
          if(!m.environment)continue;
          const planned=this.npcRoutineSnapshot(net,m,minute),before=m.environment.activity;
          const allowed=npcAuthenticationStep(this,net,m,planned,minute);
          const snap=allowed?planned:{active:false,app:null,scheduled:null};
          const owner=m.personId??null;
          if(!before||before.owner!==owner||before.active!==snap.active||before.app!==snap.app){
            const id=this.npcEventId(minute,net.ip+':'+m.lan+':activity');
            const user=this.world.sim.people[owner]?.login||'system';
            if(snap.active&&(!before?.active||before.owner!==owner))this.npcRoutineRecord(net,m,'Desktop session opened · '+user,id,minute);
            if(!snap.active&&before?.active)this.npcRoutineRecord(net,m,'Desktop session ended',id,minute);
            if(snap.app&&snap.app!==before?.app)this.npcRoutineRecord(net,m,snap.app+' started · '+user,id,minute);
            if(before?.app&&before.app!==snap.app)this.npcRoutineRecord(net,m,before.app+' ended',id,minute);
          }
          // Keep existing social references useful, but generate them only
          // when the relevant real simulated resident is using an application.
          if(minute%60===0&&snap.active){
            const p=this.world.sim.people[owner];
            const other=this.world.nets[m.role==='home'?p?.workIp:p?.homeIp];
            const r=new RNG('npc-profile:'+this.s.seed+':'+net.ip+':'+m.lan+':'+minute);
            if(owns(m,p)&&other&&!other.player&&other!==net&&other.machines.some(x=>owns(x,p))&&r.chance(.15)){
              const id=this.npcEventId(minute,net.ip+':'+m.lan+':profile');
              this.npcRoutineRecord(net,m,'Linked profile · '+(other.domain||other.name||other.ip)+' · '+other.ip,id,minute);
              // A directory reference is not a network connection. It stays in the application log.
            }
            this.npcServiceActivity(net,m,snap,minute);
            npcAdminRoutine(this,net,m,snap,minute);
            residentMaintenance(this,net,m,snap,minute);
            this.npcHousekeeping(net,m,snap,minute);
            this.npcSaveDocument(net,m,snap,minute);
            this.npcBrowserActivity(net,m,snap,minute);
            npcPlannerActivity(this,net,m,snap,minute);
            if(snap.app==='MAD Studio'){developNpcSoftware(this,net,m,snap,minute);publishNpcUtility(this,net,m,snap,minute);}
            if(snap.app==='Personal Planner'||snap.app==='Mail')adoptNpcSoftware(this,net,m,snap,minute);
            if(snap.app==='Task Board')useNpcSoftware(this,net,m,snap,minute);
          }
          if(minute%60===0&&snap.scheduled)runNpcFinance(this,net,m,snap.scheduled,minute,snap.app);
          m.environment.activity={owner,active:snap.active,app:snap.app};
        }
      }
    }
    platformMaintenance(this);
    a.activityMinute=now;
  },
  npcMailAudit(from,to,msg){
    if(!this.s.audit||!from||!to||from.player||to.player)return;
    const sim=this.world.sim,p=sim.people[from.personId],q=sim.people[to.personId];
    if(!p||!q)return;
    const locate=person=>{
      const candidates=[person.homeIp,person.workIp].map(ip=>this.world.nets[ip]).filter(n=>n&&!n.player)
        .map(net=>({net,m:net.machines.find(m=>!m.isRouter&&owns(m,person))})).filter(x=>x.m);
      return candidates.find(x=>this.npcSnapshot(x.net,x.m).active)||candidates[0];
    };
    const src=locate(p),dst=locate(q),minute=msg?.t??this.clock.min;
    const seq=this.s.audit.mailSeq=(this.s.audit.mailSeq||0)+1;
    const id=this.npcEventId(minute,'mail:'+seq);
    if(src){
      this.npcRoutineRecord(src.net,src.m,'Mail sent · '+q.email,id,minute);
      this.npcNetworkRecord?.(src.net,src.m.lan,'Mail relay','Mail submission',id,minute,nodeMetadata({t:'f',c:msg?.body||''}).size);
    }
    if(dst){
      this.npcRoutineRecord(dst.net,dst.m,'Mail received · '+p.email,id,minute);
      this.npcNetworkRecord?.(dst.net,'Mail relay',dst.m.lan,'Mail delivery',id,minute,nodeMetadata({t:'f',c:msg?.body||''}).size);
    }
  }
};
