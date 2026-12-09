// Entirely fictional computing workloads. No actual mining, networking,
// distributed computation or use of the host machine's resources.
import { RNG } from './rng.js';
import * as D from './data.js';
import { DAY } from './clock.js';
import { DEFENSE } from './defense.js';

export const COMPUTE = {
  cycle:360, maxCatchup:12, historyCap:40, minCondition:2000, maxCondition:10000,
  desktopCapacity:[0.5,1,2,4], bandwidth:[4,8,12,16],
  miningPerUnit:0.4, distributedPerUnit:4.2, meteredDistributedPerUnit:18, researchPerUnit:1, researchGoal:12,
  powerPerUnit:1, connectivity:1, wear:12, repairFraction:0.12
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const MODES=['mining','distributed','research'];
export const computeMethods={
  initCompute(){
    if(!this.s.compute)this.s.compute={devices:{},difficulty:1,regional:1,lastDay:Math.floor(this.s.clock.min/DAY),seq:1,revision:0,research:0,history:[],totals:{cost:0,fiat:0,nits:0,maintenance:0,cycles:0,discoveries:0}};
    this.s.compute.autoService ??= false;
    this.s.compute.profitGuard ??= false;
    this.computeReconcile();
  },
  computeSet(key,value){
    if(!['autoService','profitGuard'].includes(key)||typeof value!=='boolean')return {err:'Unknown setting.'};
    this.s.compute[key]=value;
    this.computeLog('manager',(key==='autoService'?'Automatic maintenance':'Mining profitability guard')+(value?' enabled.':' disabled.'));
    return {ok:true};
  },
  computeReconcile(){
    const c=this.s.compute;
    for(const m of this.homeNet.machines)if(!m.isRouter&&!c.devices[m.lan])c.devices[m.lan]={condition:COMPUTE.maxCondition,run:null,repeat:false,cycles:0};
    for(const d of Object.values(c.devices))d.condition=Math.max(COMPUTE.minCondition,d.condition);
  },
  computeCapacity(lan){
    const kind=this.s.defense.devices[lan]?.kind;
    if(kind==='custom'){const h=this.resourceHardware(lan);return h?({1:.5,2.5:1,5:2,9:4}[h.gpu]||.5):0;}
    return kind==='desktop'?(COMPUTE.desktopCapacity[this.p.hw.gpu]||0.5):(DEFENSE.serverTypes[kind]?.capacity||0);
  },
  computeBandwidth(){const l=this.s.living;if(this.livingStarterLine?.()||l?.link==='borrowed')return 0;if(l?.owned)return this.livingWired()?(this.internetPlan()?.units||4):0;if(l?.rentalLimits&&l.link==='wired')return l.rentalLimits.speed>=100?8:4;return COMPUTE.bandwidth[this.p.hw.net]||4;},
  computeUsed(){return Object.values(this.s.compute.devices).reduce((n,d)=>n+(d.run?.capacity||0),0);},
  computeMiningUsed(){return Object.values(this.s.compute.devices).reduce((n,d)=>n+(d.run?.mode==='mining'?d.run.capacity:0),0);},
  computeQuarantined(lan){return Object.values(this.s.defense.quarantine).some(q=>q.lan===lan);},
  computeQuote(lan,mode){
    const d=this.s.compute.devices[lan],capacity=this.computeCapacity(lan);
    if(!d||!capacity||!MODES.includes(mode))return null;
    const metered=!!this.s.living?.utility,power=metered?0:Math.ceil(capacity*COMPUTE.powerPerUnit),cost=power+(metered?0:COMPUTE.connectivity);
    const efficiency=Math.max(.2,d.condition/COMPUTE.maxCondition);
    const miningUnits=Math.max(0,this.computeMiningUsed()-(d.run?.mode==='mining'?d.run.capacity:0)+(mode==='mining'?capacity:0));
    const difficulty=clamp(this.s.compute.regional*(1+miningUnits*.025),.65,2);
    const kind=this.s.defense.devices[lan]?.kind,watts=kind==='custom'?this.rigCheck(this.rigExtra(lan)?.parts).watts:kind==='rack'?1000:kind==='workstation'?650:kind==='mini'?250:(this.rigCheck?.(this.s.rig?.installed)?.watts||40);
    const estimatedCost=metered?watts*6/1000*this.utilityRate():cost;
    return {capacity,power,cost,estimatedCost,difficulty,efficiency,nul:COMPUTE.miningPerUnit*capacity*efficiency/difficulty,
      fiat:Math.round((metered?COMPUTE.meteredDistributedPerUnit:COMPUTE.distributedPerUnit)*capacity*efficiency*.85),research:capacity*COMPUTE.researchPerUnit*efficiency};
  },
  computeLog(lan,text,kind='info'){
    const c=this.s.compute;c.history.unshift({t:this.s.clock.min,lan,text,kind});
    if(c.history.length>COMPUTE.historyCap)c.history.length=COMPUTE.historyCap;
    c.revision++;
  },
  computeStart(lan,mode,at=this.s.clock.min){
    const c=this.s.compute,d=c.devices[lan],m=this.homeDevice(lan),q=this.computeQuote(lan,mode);
    if(!this.livingWired()||this.s.living?.utility?.suspended||(m===this.homeNet.machines[1]&&this.s.rig?.active!=='desktop'))return {err:'Personal wired internet and an assembled desktop or server are required.'};
    if(this.s.busted||!m||!m.active||!q||!d||d.run)return {err:'Device or workload unavailable.'};
    if(this.computeQuarantined(lan))return {err:'Remediate the security quarantine first.'};
    if(d.condition<COMPUTE.minCondition)return {err:'Service the hardware before running a workload.'};
    if(this.resourceCanCompute&&!this.resourceCanCompute(lan,q.capacity))return {err:'Insufficient available memory. Close applications or choose another device.'};
    if(this.computeUsed()+q.capacity>this.computeBandwidth())return {err:'Network capacity exceeded. Upgrade your connection or stop another workload.'};
    if(!Number.isFinite(this.p.money)||this.p.money<q.cost)return {err:'Insufficient checking funds for the next cycle.'};
    // Local utility receives power revenue when present; connectivity is an
    // explicit external cost. No debt or free work from an unpaid cycle.
    const utility=Object.values(this.world.sim.orgs).find(o=>o.kind==='utility'&&o.accOp&&this.acct(o.accOp));
    if(!this.s.living?.utility){this.tx(this.p.accChk,utility?utility.accOp:this.s.fin.extWorld,q.power,'Compute electricity');this.spend(COMPUTE.connectivity,'Compute connectivity');}
    c.totals.cost+=q.cost;
    d.run={id:c.seq++,mode,capacity:q.capacity,cost:q.cost,efficiency:q.efficiency,difficulty:q.difficulty,started:at,due:at+COMPUTE.cycle};
    d.repeat=true;
    this.computeLog(lan,'Started '+mode+' cycle ('+(this.s.living?.utility?'daily utility billing':'$'+q.cost+' prepaid')+').');
    return {ok:true};
  },
  computeStop(lan,immediate=false){
    const d=this.s.compute.devices[lan];
    if(!d?.run)return {err:'No active workload.'};
    d.repeat=false;
    if(immediate){d.run=null;this.computeLog(lan,'Cycle cancelled; prepaid costs are not refunded.');}
    else this.computeLog(lan,'Will stop after the current paid cycle.');
    return {ok:true};
  },
  computeInterrupt(lan){
    const d=this.s.compute?.devices[lan];
    if(d?.run){
      d.run=null;d.repeat=false;
      this.computeLog(lan,'Workload interrupted by a security compromise. Current cycle lost.','warn');
    }
  },
  computeRepairQuote(lan){
    const d=this.s.compute.devices[lan],kind=this.s.defense.devices[lan]?.kind;
    if(!d)return 0;
    if(kind==='desktop'&&this.s.rig)return this.rigServiceQuote();
    if(kind==='custom')return this.rigExtraServiceQuote(lan);
    const value=kind==='desktop'?1000+(this.p.hw.gpu||0)*1500:(DEFENSE.serverTypes[kind]?.price||1200);
    return d.condition>=COMPUTE.maxCondition?0:Math.ceil(value*COMPUTE.repairFraction*(1-d.condition/COMPUTE.maxCondition));
  },
  computeRepair(lan){
    const d=this.s.compute.devices[lan],cost=this.computeRepairQuote(lan);
    if(!d||d.run||!cost)return {err:'Stop the workload before servicing worn hardware.'};
    if(lan===this.homeNet.machines[1].lan&&this.s.rig){const result=this.rigService();if(result.ok){this.s.compute.totals.maintenance+=result.cost;this.computeLog(lan,'Workstation serviced for $'+result.cost+'.');}return result;}
    if(this.rigExtra?.(lan)){const result=this.rigExtraService(lan);if(result.ok)this.s.compute.totals.maintenance+=result.cost;return result;}
    if(this.p.money<cost)return {err:'Insufficient checking funds.'};
    const shop=Object.values(this.world.sim.orgs).find(o=>o.kind==='tech'&&o.accOp&&this.acct(o.accOp));
    this.tx(this.p.accChk,shop?shop.accOp:this.s.fin.extWorld,cost,'Compute hardware service');
    d.condition=COMPUTE.maxCondition;this.s.compute.totals.maintenance+=cost;
    this.computeLog(lan,'Hardware serviced for $'+cost+'.');
    return {ok:true};
  },
  computeResearch(amount,r){
    const c=this.s.compute;c.research+=amount;
    while(c.research>=COMPUTE.researchGoal){
      const libs=[...new Set([...Object.values(D.SERVICES).map(s=>s.lib),D.KERNEL_LIB,D.ROUTER_LIB])];
      const choices=[];
      for(const lib of libs)for(const ver of D.LIB_VERSIONS){
        const records=this.vulns(lib,ver),known=this.p.db[lib+'@'+ver]||[];
        if(records.some(v=>!known.some(k=>k.addr===v.addr)))choices.push({lib,ver,records});
      }
      if(!choices.length){c.research=COMPUTE.researchGoal;return;}
      const x=r.pick(choices);this.remember(x.lib,x.ver,x.records);c.research-=COMPUTE.researchGoal;c.totals.discoveries++;
      this.computeLog('research','Library reference added to Exploit DB: '+x.lib+' '+x.ver+'.','ok');
    }
  },
  computeFinish(lan,at){
    const c=this.s.compute,d=c.devices[lan],run=d.run;
    if(!run)return;
    const repeat=d.repeat,r=new RNG('compute:'+this.s.seed+':'+lan+':'+run.id);
    d.run=null;d.repeat=false;
    if(!this.homeDevice(lan)?.active||this.computeQuarantined(lan)){
      this.computeLog(lan,'Cycle interrupted; no payout.','warn');return;
    }
    if(lan===this.homeNet.machines[1].lan&&this.s.rig)this.rigWear(COMPUTE.wear);
    else if(this.rigExtra?.(lan))this.rigExtraWear(lan,COMPUTE.wear);
    else d.condition=Math.max(COMPUTE.minCondition,d.condition-COMPUTE.wear);
    d.cycles++;c.totals.cycles++;
    if(run.mode==='mining'){
      const nits=this._nits(COMPUTE.miningPerUnit*run.capacity*run.efficiency/run.difficulty*(.8+r.next()*.4));
      const w=this.wallet(this.s.crypto.player.exWallet);
      if(w?.owner.type==='player'&&Number.isSafeInteger(w.balance+nits)){
        this._credit(w,nits,'HushCoin mining','Regional mining pool','legitimate');
        this.s.crypto.extPool-=nits;c.totals.nits+=nits;
        this.computeLog(lan,'Mining payout: '+this.fmtNul(nits)+' HUSH.','ok');
      }
    }else if(run.mode==='distributed'){
      const amount=Math.round((this.s.living?.utility?COMPUTE.meteredDistributedPerUnit:COMPUTE.distributedPerUnit)*run.capacity*run.efficiency*(.6+r.next()*.5));
      if(amount>0){this.earn(amount,'Regional compute workload');c.totals.fiat+=amount;}
      this.computeLog(lan,'Distributed workload: $'+amount+' paid.','ok');
    }else{
      this.computeResearch(run.capacity*COMPUTE.researchPerUnit*run.efficiency,r);
      this.computeLog(lan,'Research cycle complete.','ok');
    }
    if(repeat){
      const pause=message=>{this.computeLog(lan,'Workload paused: '+message,'warn');this.mail('Prestige OS Compute','Workload paused',this.homeDevice(lan).host+': '+message);};
      // Servers earn more over time when serviced proactively. Keep the
      // workstation threshold lower: a full rig service can be costly.
      const serviceThreshold=lan===this.homeNet.machines[1].lan||this.rigExtra?.(lan)?4000:7500;
      if(c.autoService&&d.condition<serviceThreshold){
        const repair=this.computeRepair(lan);
        if(repair.err){pause(repair.err);return;}
      }
      if(c.profitGuard&&run.mode==='mining'){
        const q=this.computeQuote(lan,'mining');
        // Estimate realized fiat proceeds after existing exchange fee/slippage.
        // Maintenance is an additional expense, not part of this simple guard.
        if(this.quoteSell(this._nits(q.nul)).net<=(q.estimatedCost??q.cost)){pause('Estimated mining proceeds no longer cover power and connectivity.');return;}
      }
      const result=this.computeStart(lan,run.mode,at);
      if(result.err)pause(result.err);
    }
  },
  computeAdvance(){
    const c=this.s.compute;if(!c||this.s.busted)return;
    const now=this.s.clock.min,day=Math.floor(now/DAY);
    if(day>c.lastDay){
      const r=new RNG('compute-difficulty:'+this.s.seed+':'+day);
      c.regional=clamp(c.regional*.94+.06+(r.next()-.5)*.08,.8,1.25);c.lastDay=day;c.revision++;
    }
    // Process due work in time order, bounded even after a large clock jump.
    // Rebase any still-due repeating work rather than manufacture offline income.
    const limit=COMPUTE.maxCatchup*Math.max(1,Object.keys(c.devices).length);
    for(let i=0;i<limit;i++){
      const due=Object.entries(c.devices).filter(([lan,d])=>d.run&&d.run.due<=now).sort((a,b)=>a[1].run.due-b[1].run.due||a[0].localeCompare(b[0]))[0];
      if(!due)break;
      this.computeFinish(due[0],due[1].run.due);
    }
    for(const [lan,d] of Object.entries(c.devices))if(d.run&&d.run.due<=now){d.run.started=now;d.run.due=now+COMPUTE.cycle;this.computeLog(lan,'Catch-up capped; cycle rescheduled.','warn');}
    c.difficulty=clamp(c.regional*(1+this.computeMiningUsed()*.025),.65,2);
  },
  computeDesktopPenalty(part){
    const mode=this.s.compute?.devices[this.homeNet.machines[1].lan]?.run?.mode;
    return ((part==='gpu'&&mode==='mining')||(part==='cpu'&&['research','distributed'].includes(mode))) ? 0.75 : 1;
  }
};
