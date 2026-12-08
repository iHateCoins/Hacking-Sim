// Fictional Bad Connection incident and activity records. No host or external I/O.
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
    this.npcActivityStep();
  },
  auditMonitor(net){
    if(net.player||net.sec<3)return false;
    return net.sec>=4||net.alertUntil>this.clock.min||new RNG('audit-monitor:'+this.s.seed+':'+net.ip+':'+Math.floor(this.clock.min)).chance(.55);
  },
  auditEvent(s,kind,path=''){
    if(!s?.net||!s?.m||this.s.busted)return;
    const {net,m}=s,sec=net.sec,policy=POLICY[sec]||POLICY[1];
    // Operational history is distinct from incident attribution. Record real
    // actions on ordinary machines without creating a security review merely
    // because the event was logged. Keep the historical low-tier wipe policy.
    const ordinary=s.local||net.player||kind==='disconnect'||kind==='password'||kind==='account'||kind==='connection'&&sec<3||kind==='transfer'&&sec<2||kind==='failed'&&sec<3;
    if(ordinary&&!(kind==='mutation'&&path==='/var/system.log')){
      const label={connection:'Session opened',disconnect:'Session closed',failed:'Authentication failed',account:'Account switched',password:'Password changed',mutation:'Filesystem change',transfer:'File transfer'}[kind];
      if(label){const source=s.local?'local':s.route?.at(-1)?.ip||this.livingAttachment?.()?.publicIp||this.p?.ip||'unknown';this.log(m,'[system] '+label+' · account '+s.user+' · source '+source+(path&&['mutation','transfer'].includes(kind)?' · '+path:''));}
    }
    if(s.local||net.player||['disconnect','password','account'].includes(kind))return;
    if(kind==='mutation'&&m.role==='home'){
      const p=this.world.sim.people[m.personId],prefix=p&&'/home/'+p.login+'/Desktop/';
      if(prefix&&path.startsWith(prefix)&&!path.slice(prefix.length).includes('/')){
        const n=getNode(m.fs,path);if(n?.t==='f'&&!n.x&&n.o===p.login)n.playerDesktopEdit=true;
      }
    }
    // Low-tier systems record significant changes, not mere presence.
    if(kind==='connection'&&sec<3)return;
    if(kind==='transfer'&&sec<2)return;
    if(kind==='mutation'&&path==='/var/system.log'&&sec<3)return;
    if(kind==='failed'&&sec<3)return;
    const route=(s.route||[]).map(x=>({ip:x.ip,lan:x.lan,proof:x.proof?{...x.proof}:null}));
    const routeKey=JSON.stringify(route.map(x=>[x.ip,x.lan,x.proof?.auditId??null]));
    let review=this.s.reviews.find(x=>x.ip===net.ip&&x.lan===m.lan&&x.auditId&&!x.reported&&x.routeKey===routeKey);
    if(!review){
      review={ip:net.ip,lan:m.lan,auditId:this.s.audit.seq++,at:this.clock.min+policy.review,retained:false,route,routeKey,proven:false};
      this.s.reviews.push(review);
    }
    const tag='[incident '+review.auditId+']';
    const desc={connection:'Unusual session',transfer:'File transfer',mutation:'Filesystem change',failed:'Unusual access attempt'}[kind]||'Unusual activity';
    if(kind!=='failed')review.proven=true;
    this.log(m,tag+' '+desc+' · account '+s.user+' · source '+(route.at(-1)?.ip||this.p.ip)+(path&&['mutation','transfer'].includes(kind)?' · '+path:''));
    // Advanced monitors retain a simulated incident independent of the text file.
    if(sec>=4){
      review.retained=true;
      if(!m.isRouter)this.log(net.machines[0],tag+' Security monitor report · '+m.host);
    }
    if(kind!=='failed')s.auditProof={auditId:review.auditId,retained:review.retained};
  },
  auditTrace(net,m){
    // The same confirmed incident should not produce a second penalty merely
    // because its scheduled review is still pending.
    for(const r of this.s.reviews)if(r.ip===net.ip)r.reported=true;
    this.scheduleAdmin(net,m);
  },
  auditRouteProven(route){
    if(!Array.isArray(route))return true; // preserve old save semantics
    return route.every(hop=>{
      const proof=hop.proof;if(!proof?.auditId)return false;
      if(proof.retained)return true;
      const net=this.world.nets[hop.ip],m=net?.machines.find(x=>x.lan===hop.lan);
      const n=m&&getNode(m.fs,'/var/system.log');
      return n?.t==='f'&&n.c.includes('[incident '+proof.auditId+']');
    });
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
      if(evidence&&new RNG('audit-review:'+this.s.seed+':'+r.ip+':'+r.lan+':'+(r.auditId||r.at)).chance(chance)){
        const attributed=r.proven!==false&&this.auditRouteProven(r.route);
        if(attributed)this.addHeat(1,'The administrator of '+net.name+' linked a recorded intrusion to you.',{kind:'log',target:net.ip,label:net.name});
        this.recordEvent('incident',2,(attributed?'Attributed intrusion':'Unattributed unusual activity')+' reported at '+net.name+' after a security review of '+m.host+'.',true);
        this.scheduleAdmin(net,m);
      }
    }
  },
  // Historical logs are retained; new ordinary activity comes from npc-activity.js.
  npcIncidentAudit(net,m,success,noticed,actor){
    if(!m||net.player||(!success&&!noticed))return;
    const r=new RNG('npc-incident:'+this.s.seed+':'+this.clock.min+':'+net.ip+':'+actor.id);
    // Retained anonymous traces are a simulated outcome; do not expose
    // rival aliases, civilian identity, or operational procedures.
    if(noticed||r.chance(.55)){
      const id=this.npcEventId(this.clock.min,'anonymous:'+net.ip+':'+m.lan+':'+(this.s.audit.rivalSeq=(this.s.audit.rivalSeq||0)+1));
      const line=this.log(m,'[security] ['+id+'] Unattributed '+(success?'unusual session':'activity alert'));
      if(net.sec>=3)this.log(net.machines[0],'[security] ['+id+'] Monitor report · '+m.host);
      return line;
    }
  }
};
