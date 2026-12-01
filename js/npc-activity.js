import { getNode, put, file, updateContent } from './fs.js';
// Fictional NPC application schedules and correlated activity records.
// No external connections or host processes. Time is the game clock.
import { RNG, hashStr } from './rng.js';
import { DAY, fmt } from './clock.js';
const STEP=15, MAX_STEPS=96;
const COST={
  'GreyOS Desktop':[.8,.05,0], 'GreyOS Server':[1,.06,0],
  'GreyRoute':[.25,.03,0], 'Service Console':[.5,.08,0],
  'Files':[.15,.04,0], 'Notepad':[.12,.02,0], 'Browser':[.65,.12,0],
  'Mail':[.25,.04,0], 'Office Suite':[.75,.10,0], 'Ledger Desk':[.45,.10,0],
  'Developer Studio':[1.1,.28,0], 'Media Studio':[1.4,.30,.35],
  'Security Monitor':[.35,.05,0]
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const make=(name,kind='application')=>{
  const c=COST[name]||[.15,.04,0];
  return {name,kind,ram:c[0],cpu:c[1],gpu:c[2]};
};
const gateway=net=>net.machines.find(m=>m.isRouter);
const owns=(m,p)=>!!p&&m.personId===p.id&&m.users.includes(p.login);
export function npcDeviceSnapshot(seed,net,m,sim,minute){
  const p=sim.people[m.personId],day=Math.floor(minute/DAY);
  const hour=Math.floor((minute-day*DAY)/60),weekend=[0,6].includes((day+2)%7);
  const schedule=new RNG('npc-schedule:'+seed+':'+day+':'+(p?.id||net.ip+':'+m.lan));
  const start=8+schedule.int(-1,1),end=start+8;
  const staff=m.role==='staff'&&owns(m,p)&&p.employer===net.orgId;
  const home=m.role==='home'&&owns(m,p);
  const workHours=!!p?.employer&&!weekend&&hour>=start&&hour<end;
  const homeHours=home&&!workHours&&(hour>=6&&hour<8||hour>=17&&hour<23||(!p?.employer||weekend)&&hour>=9&&hour<17);
  const r=new RNG('npc-slot:'+seed+':'+day+':'+net.ip+':'+m.lan+':'+hour);
  const active=!!(staff&&workHours&&r.chance(.88)||homeHours&&r.chance(.72));
  const server=m.role==='server',router=m.isRouter;
  const packages=m.environment?.packages||[];
  const rows=[make(router?'GreyRoute':server?'GreyOS Server':'GreyOS Desktop','system')];
  for(const svc of m.services||[])rows.push(make(svc.name+' service','service'));
  if(net.sec>=3)rows.push(make('Security Monitor','system'));
  if(server&&packages.includes('Service Console'))rows.push(make('Service Console'));
  let app=null;
  if(active){
    const pool=packages.filter(x=>['Files','Notepad','Browser','Mail','Office Suite','Ledger Desk','Developer Studio','Media Studio'].includes(x));
    const preferred=staff?pool.filter(x=>['Office Suite','Ledger Desk','Developer Studio','Mail'].includes(x)):pool;
    const choices=preferred.length?preferred:pool;
    if(choices.length)app=r.pick(choices);
    if(app)rows.push(make(app));
  }
  const hardware=m.environment?.hardware||{cores:2,ram:4,gpu:'Integrated',condition:100};
  const total=()=>rows.reduce((n,x)=>n+x.ram,0);
  if(app&&total()>hardware.ram){rows.pop();app=null;}
  const cpu=clamp(rows.reduce((n,x)=>n+x.cpu,0)*4/hardware.cores/Math.max(.2,hardware.condition/100),0,1);
  const gpu=hardware.gpu==='Dedicated'?clamp(rows.reduce((n,x)=>n+x.gpu,0),0,1):0;
  return {active,app,rows,ram:total(),cpu:Math.round(cpu*100),gpu:Math.round(gpu*100),hardware};
}
export const npcActivityMethods={
  npcSnapshot(net,m,minute=this.clock.min){
    return npcDeviceSnapshot(this.s.seed,net,m,this.world.sim,minute);
  },
  npcEventId(minute,scope){
    return 'GL-'+Math.floor(minute).toString(36)+'-'+hashStr(scope).toString(36);
  },
  npcRoutineRecord(net,m,text,id,minute){
    if(!net||net.player||!m)return;
    this.log(m,'[routine] ['+id+'] '+text,minute);
  },
  npcServiceActivity(net,m,snap,minute){
    if(!snap.active||m.role!=='staff'||!['Office Suite','Ledger Desk','Developer Studio'].includes(snap.app))return;
    const p=this.world.sim.people[m.personId],org=this.world.sim.orgs[net.orgId];
    if(!owns(m,p)||!org||p.employer!==org.id)return;
    const servers=net.machines.filter(x=>x!==m&&x.role==='server'&&x.services?.some(s=>['sql','http'].includes(s.name)));
    if(!servers.length)return;
    const r=new RNG('npc-service:'+this.s.seed+':'+net.ip+':'+m.lan+':'+minute);
    if(!r.chance(.35))return;
    const server=r.pick(servers),service=server.services.find(s=>['sql','http'].includes(s.name));
    const id=this.npcEventId(minute,net.ip+':'+m.lan+':'+server.lan+':service');
    this.npcRoutineRecord(net,m,snap.app+' · directory request · '+server.host+' · '+server.lan,id,minute);
    this.npcRoutineRecord(net,server,'Service request · '+service.name+' · workstation '+m.host+' · '+m.lan,id,minute);
    this.npcRoutineRecord(net,gateway(net),'Internal service activity · '+m.host+' / '+server.host,id,minute);
  },
  npcSaveDocument(net,m,snap,minute){
    if(!snap.active||!['Notepad','Office Suite','Ledger Desk','Developer Studio'].includes(snap.app))return;
    const p=this.world.sim.people[m.personId];if(!owns(m,p))return;
    const day=Math.floor(minute/DAY);if(m.environment.documentDay===day)return;
    const folder='/home/'+p.login+'/Desktop',parent=getNode(m.fs,folder);
    if(parent?.t!=='d'||parent.o!==p.login)return;
    const path=folder+'/Activity journal.txt',old=getNode(m.fs,path);
    if(old&&(old.t!=='f'||old.x||old.o!==p.login))return;
    const id=this.npcEventId(minute,net.ip+':'+m.lan+':document'),stamp=fmt(minute);
    const text='['+stamp.date+' '+stamp.time+'] ['+id+'] '+snap.app+' · '+(m.role==='staff'?'Work session summary':'Personal session summary');
    const content=((old?.c?old.c.split('\n'):[]).concat(text)).slice(-30).join('\n');
    if(old)updateContent(old,content,Math.max(old.modified??minute,minute));else put(m.fs,path,file(content,p.login,false),minute);
    m.environment.documentDay=day;
    this.npcRoutineRecord(net,m,snap.app+' saved Activity journal.txt',id,minute);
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
          const snap=this.npcSnapshot(net,m,minute),before=m.environment.activity;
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
              this.npcRoutineRecord(net,gateway(net),'Profile directory reference · '+m.host+' · '+other.ip,id,minute);
            }
            this.npcServiceActivity(net,m,snap,minute);
            this.npcSaveDocument(net,m,snap,minute);
          }
          m.environment.activity={owner,active:snap.active,app:snap.app};
        }
      }
    }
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
      this.npcRoutineRecord(src.net,gateway(src.net),'Mail delivery request · '+src.m.host+' · '+q.email.split('@').at(-1),id,minute);
    }
    if(dst){
      this.npcRoutineRecord(dst.net,dst.m,'Mail received · '+p.email,id,minute);
      this.npcRoutineRecord(dst.net,gateway(dst.net),'Mail delivery accepted · '+dst.m.host,id,minute);
    }
  }
};
