// Fictional Greyline incident and activity records. No host or external I/O.
// NPC activity is separate from player incident evidence.
import { getNode } from './fs.js';
import { RNG } from './rng.js';
import { DAY } from './clock.js';
const POLICY={
  1:{review:240,chance:.40},
  2:{review:120,chance:.65},
  3:{review:75,chance:.80},
  4:{review:45,chance:.95},
  5:{review:25,chance:1}
};
export const auditMethods={
  initAudit(){
    this.s.reviews??=[];
    if(!this.s.audit)this.s.audit={seq:1,day:-1};
    this.npcAuditDay();
  },
  auditMonitor(net){
    if(net.player||net.sec<3)return false;
    return net.sec>=4||net.alertUntil>this.clock.min||Math.random()<.55;
  },
  auditEvent(s,kind,path=''){
    if(!s||s.local||s.net.player||this.s.busted)return;
    const {net,m}=s,sec=net.sec,policy=POLICY[sec]||POLICY[1];
    // Low-tier systems record significant changes, not mere presence.
    if(kind==='connection'&&sec<3)return;
    if(kind==='transfer'&&sec<2)return;
    if(kind==='mutation'&&path==='/var/system.log'&&sec<3)return;
    if(kind==='failed'&&sec<3)return;
    let review=this.s.reviews.find(x=>x.ip===net.ip&&x.lan===m.lan&&x.auditId&&!x.reported);
    if(!review){
      review={ip:net.ip,lan:m.lan,auditId:this.s.audit.seq++,at:this.clock.min+policy.review,retained:false};
      this.s.reviews.push(review);
    }
    const tag='[incident '+review.auditId+']';
    const desc={connection:'Unusual session',transfer:'File transfer',mutation:'Filesystem change',failed:'Unusual access attempt'}[kind]||'Unusual activity';
    this.log(m,tag+' '+desc+' · account '+s.user+' · simulated source '+this.p.ip);
    // Advanced monitors retain a simulated incident independent of the text file.
    if(sec>=4){
      review.retained=true;
      if(!m.isRouter)this.log(net.machines[0],tag+' Security monitor report · '+m.host);
    }
  },
  auditTrace(net,m){
    // The same confirmed incident should not produce a second penalty merely
    // because its scheduled review is still pending.
    for(const r of this.s.reviews)if(r.ip===net.ip)r.reported=true;
    this.scheduleAdmin(net,m);
  },
  auditReview(){
    const now=this.clock.min;
    for(const r of this.s.reviews.slice()){
      if(now<r.at)continue;
      this.s.reviews.splice(this.s.reviews.indexOf(r),1);
      if(r.reported)continue;
      const net=this.world.nets[r.ip],m=net?.machines.find(x=>x.lan===r.lan);
      if(!net||!m||net.player)continue;
      const log=getNode(m.fs,'/var/system.log');
      const content=log?.t==='f'?log.c:'';
      // Old saves contain pre-M17 reviews. Only legacy player-origin records
      // qualify; ordinary NPC records never enter this attribution path.
      const evidence=r.auditId?!!r.retained||content.includes('[incident '+r.auditId+']'):content.split('\n').some(line=>line.includes(this.p.ip)&&(/connection from |file transfer: |failed login/.test(line)));
      const chance=Math.min(1,(POLICY[net.sec]||POLICY[1]).chance+this.justiceScrutiny());
      if(evidence&&Math.random()<chance){
        this.addHeat(1,'The administrator of '+net.name+' discovered evidence of a simulated intrusion.',{kind:'log',target:net.ip,label:net.name});
        this.recordEvent('incident',2,'Break-in reported at '+net.name+' after a security review of '+m.host+'.',true);
        this.scheduleAdmin(net,m);
      }
    }
  },
  npcAuditDay(){
    if(!this.s.audit)return;
    const day=Math.floor(this.clock.min/DAY);
    if(this.s.audit.day>=day)return;
    this.s.audit.day=day;
    const sim=this.world.sim;
    // One bounded daily pass, independent RNG: no change to world economics.
    for(const net of Object.values(this.world.nets)){
      if(net.player)continue;
      const r=new RNG('npc-activity:'+this.s.seed+':'+day+':'+net.ip);
      const gateway=net.machines.find(m=>m.isRouter);
      for(const m of net.machines){
        if(m.isRouter)continue;
        const p=sim.people[m.personId],org=sim.orgs[m.orgId||p?.employer];
        const user=p?.login||m.users.find(x=>x!=='root')||'system';
        const activity=m.role==='server'?'Scheduled service maintenance':m.role==='staff'?'Routine office application activity':r.pick(['Desktop session','Personal application activity','Scheduled application update']);
        this.log(m,'[routine] '+activity+' · '+user);
        if(!p||!gateway)continue;
        const linkedIp=m.role==='home'?p.workIp:p.homeIp,linked=this.world.nets[linkedIp];
        if(linked&&!linked.player&&linked!==net&&r.chance(.45)){
          const label=linked.domain||linked.name;
          this.log(m,'[routine] Linked profile · '+label+' · '+linked.ip);
          this.log(gateway,'[routine] Profile reference · '+m.host+' · '+label+' · '+linked.ip);
        }else if(org&&m.role==='staff'){
          this.log(m,'[routine] Organization directory · '+org.name);
        }
      }
      if(gateway)this.log(gateway,'[routine] Network inventory refreshed · '+net.machines.length+' devices');
    }
  },
  npcMailAudit(from,to){
    if(!this.s.audit||!from||from.player||!from.personId||!to||to.player)return;
    const sim=this.world.sim,p=sim.people[from.personId],recipient=sim.people[to.personId];
    if(!p||!recipient)return;
    const net=this.world.nets[p.homeIp]||this.world.nets[p.workIp];
    const m=net?.machines.find(x=>x.personId===p.id&&!x.isRouter);
    if(!m||net.player)return;
    this.log(m,'[routine] Mail sent · '+recipient.email);
  },
  npcIncidentAudit(net,m,success,noticed,actor){
    if(!m||net.player||(!success&&!noticed))return;
    const r=new RNG('npc-incident:'+this.s.seed+':'+this.clock.min+':'+net.ip+':'+actor.id);
    // Retained anonymous traces are a simulated outcome; do not expose
    // rival aliases, civilian identity, or operational procedures.
    if(noticed||r.chance(.55)){
      this.log(m,'[security] Unattributed '+(success?'unusual session':'activity alert'));
      if(net.sec>=3)this.log(net.machines[0],'[security] Monitor report · '+m.host);
    }
  }
};
