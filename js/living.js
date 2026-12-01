// Single-city personal progression; wireless interactions are invented puzzles.
import { DAY } from './clock.js';
import { hashStr } from './rng.js';
import { UNDERGROUND } from './underground.js';
export const DISTRICTS=['Old Quarter','Market District','Northside','Riverside','Industrial Park','Downtown'];
export const HOUSING={street:{name:'No fixed address',rent:0,servers:0},studio:{name:'Studio',rent:450,servers:0},apartment:{name:'Apartment',rent:750,servers:2},house:{name:'Small house',rent:1200,servers:4},legacy:{name:'Established home',rent:0,servers:4}};
export const INTERNET=[{name:'DSL',monthly:30},{name:'Cable',monthly:60},{name:'Fiber',monthly:100},{name:'Dedicated',monthly:250}];
const BILL=30*DAY,GRACE=3*DAY;
export const districtOf=n=>DISTRICTS[hashStr('district:'+n.ip)%DISTRICTS.length];
// LinkLab is an invented GreyOS signal-matching protocol, not Wi-Fi security.
const LINK_CAP=32;
const LINK_SYMBOLS=['◆','●','▲','■','✦','◈'];
const linkClamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function streetStart(){return {housing:'street',district:0,link:'offline',wifi:null,wiredTier:0,paidUntil:null,netUntil:null,graceUntil:null,firstConnected:false,mentor:null,revision:0,linkLab:{work:null,passes:[]}};}
export const livingMethods={
  initLiving(){this.s.living??={...streetStart(),housing:'legacy',link:'wired',wiredTier:this.p.hw.net,firstConnected:true};if(this.s.living.firstConnected)this.s.living.mentor=this.mentorActor()?.id||null;this.s.living.linkLab??={work:null,passes:[]};},
  livingOnline(){return this.s.living?.link!=='offline';},
  livingWired(){return !this.s.living||this.s.living.link==='wired';},
  livingWorkReady(){return this.livingOnline()&&(this.s.living.housing==='legacy'||this.s.underground.player.joined);},
  livingMonthlyCost(){const l=this.s.living;return HOUSING[l.housing].rent+(l.link==='wired'&&l.netUntil!=null?INTERNET[l.wiredTier].monthly:0);},
  livingStatus(){const l=this.s.living;return HOUSING[l.housing].name+' · '+(l.link==='wired'?INTERNET[l.wiredTier].name:l.link==='shared'?'Shared Wi-Fi':l.link==='borrowed'?'Borrowed Wi-Fi':'Offline');},
  livingAccessPoints(){const l=this.s.living;return Object.values(this.world.nets).filter(n=>!n.player&&districtOf(n)===DISTRICTS[l.district]).sort((a,b)=>a.sec-b.sec||a.ip.localeCompare(b.ip)).map(n=>({id:n.ip,name:n.name+' Wi-Fi',security:n.sec,signal:2+hashStr(n.ip)%3}));},
  livingMove(i){const l=this.s.living;if(this.s.busted||l.housing!=='street'||!Number.isInteger(i)||i<0||i>=DISTRICTS.length)return {err:'Neighborhood movement is available while roaming.'};this.livingDisconnect();l.linkLab.work=null;l.district=i;l.revision++;return {ok:true};},
  linkTarget(id){
    const l=this.s.living,n=this.world.nets[id];
    return !this.s.busted&&l.housing==='street'&&n&&!n.player&&n.sec<=2&&districtOf(n)===DISTRICTS[l.district]?n:null;
  },
  linkKnown(id){return this.s.living.linkLab.passes.includes(id)&&!!this.linkTarget(id);},
  linkPattern(id){
    if(!this.linkTarget(id))return null;
    // Synthetic symbol profiles, all distinct and deterministically ordered.
    const key=this.s.seed+':linklab:'+id;
    const symbols=Array.from({length:6},(_,i)=>LINK_SYMBOLS[hashStr(key+':'+i)%LINK_SYMBOLS.length]);
    const variants=[symbols.slice()];
    for(let i=0;i<3;i++){
      const v=symbols.slice(),pos=hashStr(key+':position:'+i)%v.length;
      v[pos]=LINK_SYMBOLS[(LINK_SYMBOLS.indexOf(v[pos])+i+1)%LINK_SYMBOLS.length];
      if(variants.some(x=>x.join('')===v.join('')))v[(pos+1)%v.length]=LINK_SYMBOLS[(LINK_SYMBOLS.indexOf(v[(pos+1)%v.length])+i+1)%LINK_SYMBOLS.length];
      variants.push(v);
    }
    // Use stable identifiers so a save or UI refresh cannot move the answer.
    const profiles=variants.map((v,i)=>({id:'P'+(i+1),symbols:v,rank:hashStr(key+':order:'+i)})).sort((a,b)=>a.rank-b.rank);
    return {symbols,profiles:profiles.map((v,i)=>({id:'P'+(i+1),symbols:v.symbols}))};
  },
  linkStart(id){
    if(!this.linkTarget(id))return {err:'Choose an available low-security network in this neighborhood.'};
    if(this.linkKnown(id))return {ok:true,message:'Saved link pass available. Connect from the tray.'};
    const l=this.s.living,lab=l.linkLab;
    if(lab.work)return {err:'LinkLab already has a session. Cancel it before selecting another network.'};
    const n=this.world.nets[id],signal=2+hashStr(id)%3;
    const duration=6+n.sec*3+(4-signal)*3;
    lab.work={id,stage:'survey',start:this.s.clock.min,due:this.s.clock.min+duration};
    l.revision++;return {ok:true,message:'LinkLab is surveying fictional signal symbols.'};
  },
  linkCancel(){
    const l=this.s.living;if(!l.linkLab.work)return {err:'No active LinkLab session.'};
    l.linkLab.work=null;l.revision++;return {ok:true,message:'LinkLab session cancelled.'};
  },
  linkStatus(){
    const w=this.s.living.linkLab.work;
    if(!w)return null;
    const percent=w.due==null?100:linkClamp(Math.floor((this.s.clock.min-w.start)/Math.max(1,w.due-w.start)*100),0,100);
    const q=w.stage==='match'?this.linkPattern(w.id):null;
    return {id:w.id,stage:w.stage,percent,symbols:q?.symbols||[],profiles:q?.profiles||[]};
  },
  linkSelect(id,profile){
    const l=this.s.living,w=l.linkLab.work;
    if(!this.linkTarget(id)||!w||w.id!==id||w.stage!=='match')return {err:'Finish the LinkLab survey first.'};
    const q=this.linkPattern(id),chosen=q.profiles.find(x=>x.id===profile);
    if(!chosen||chosen.symbols.join('')!==q.symbols.join(''))return {err:'Profile does not match the observed symbol sequence. Compare all six symbols.'};
    const duration=linkClamp(Math.ceil((8+this.world.nets[id].sec*4)/Math.max(.2,this.cpuMult())),4,60);
    Object.assign(w,{stage:'decode',start:this.s.clock.min,due:this.s.clock.min+duration});
    l.revision++;return {ok:true,message:'LinkLab is resolving the fictional link pass.'};
  },
  linkTick(){
    const l=this.s.living,lab=l.linkLab,w=lab.work;
    if(!w)return;
    if(!this.linkTarget(w.id)){lab.work=null;l.revision++;return;}
    if(w.due==null||this.s.clock.min<w.due)return;
    if(w.stage==='survey'){w.stage='match';w.due=null;}
    else if(w.stage==='decode'){
      lab.passes=lab.passes.filter(id=>id!==w.id&&this.world.nets[id]);
      lab.passes.push(w.id);if(lab.passes.length>LINK_CAP)lab.passes.shift();
      lab.work=null;
    }
    l.revision++;
  },
  livingConnect(id){
    const l=this.s.living;
    if(!this.linkTarget(id))return {err:'That simulated access point is unavailable.'};
    if(!this.linkKnown(id))return {err:'Resolve its fictional link pass using LinkLab first.'};
    if(l.wifi!==id&&l.link==='borrowed')this.livingDisconnect();
    l.link='borrowed';l.wifi=id;l.revision++;
    if(!l.firstConnected){
      l.firstConnected=true;l.mentor=this.mentorActor()?.id||null;
      this.s.underground.player.invited=true;
      this.mentorMail('First steps','Not bad. You found a way onto the net. Visit '+UNDERGROUND.host+' in your Browser and choose an alias. Start with small jobs in Contracts and save for a studio. — Unknown');
    }return {ok:true,message:'Simulated internet connection established.'};
  },
  livingDisconnect(){
    const l=this.s.living;if(!l)return;l.link='offline';l.wifi=null;l.revision++;
    for(const sh of this.shells||[])sh.disconnectAll();
    if(this.s.compute)for(const [lan,d] of Object.entries(this.s.compute.devices))if(d.run)this.computeStop(lan,true);
    if(this.s.defense){this.syncHomeFirewall();this.defenseRecheck();}
  },
  livingRent(kind){
    const l=this.s.living,h=HOUSING[kind];
    if(this.s.busted||!Object.hasOwn(HOUSING,kind)||!h.rent||l.housing===kind||!this.livingOnline())return {err:'Connect and choose another rental.'};
    if(this.p.money<h.rent||!this.spend(h.rent,'Rent: '+h.name))return {err:'Insufficient checking funds for first month.'};
    this.livingDisconnect();l.linkLab.work=null;l.housing=kind;l.paidUntil=this.s.clock.min+BILL;l.graceUntil=null;l.link='shared';l.netUntil=null;this.p.hw.net=0;l.revision++;this.livingRefreshDevices();this.syncHomeFirewall();return {ok:true,message:'Moved into '+h.name+'. Shared Wi-Fi included.'};
  },
  livingSubscribe(tier){
    const l=this.s.living,p=INTERNET[tier];if(this.s.busted||!Number.isInteger(tier)||!p||l.housing==='street'||!this.livingOnline())return {err:'A home and internet connection are required.'};
    if(l.link==='wired'&&l.wiredTier===tier)return {err:'Already subscribed.'};
    if(this.p.money<p.monthly||!this.spend(p.monthly,'Internet: '+p.name))return {err:'Insufficient checking funds.'};
    // Do not let a downgrade retain workloads above its bandwidth.
    if(this.s.compute)for(const [lan,d] of Object.entries(this.s.compute.devices))if(d.run)this.computeStop(lan,true);
    l.link='wired';l.wiredTier=tier;l.netUntil=this.s.clock.min+BILL;this.p.hw.net=tier;l.revision++;this.livingRefreshDevices();this.syncHomeFirewall();return {ok:true,message:p.name+' activated.'};
  },
  livingRefreshDevices(){
    const l=this.s.living,cap=HOUSING[l.housing].servers;
    if(this.s.compute)for(const [i,m] of this.homeNet.machines.slice(2).entries()){m.active=this.livingWired()&&i<cap;if(!m.active&&this.s.compute.devices[m.lan]?.run)this.computeStop(m.lan,true);}
    if(l.housing==='street'&&this.s.rig)this.rigUseLaptop(true);
  },
  livingTick(){
    const l=this.s.living,now=this.s.clock.min;if(!l||this.s.busted)return;
    this.linkTick();
    if(l.link==='borrowed'&&!this.world.nets[l.wifi]){this.livingDisconnect();this.mail('GreyOS Network','Connection unavailable','The borrowed access point is gone. Choose another nearby fictional network.');}
    if(l.paidUntil!=null&&now>=l.paidUntil){
      const h=HOUSING[l.housing];
      if(this.p.money>=h.rent&&this.spend(h.rent,'Monthly rent: '+h.name)){l.paidUntil=now+BILL;l.graceUntil=null;l.revision++;}
      else if(l.graceUntil==null){l.graceUntil=now+GRACE;l.revision++;this.mail('Rental office','Rent overdue','Three game days to cover rent. Equipment remains yours.');}
      else if(now>=l.graceUntil){this.livingDisconnect();l.housing='street';l.paidUntil=null;l.graceUntil=null;l.netUntil=null;this.p.hw.net=0;this.livingRefreshDevices();l.revision++;this.mail('Rental office','Rental ended','Equipment retained in storage. Reconnect and rent again.');}
    }
    if(l.link==='wired'&&l.netUntil!=null&&now>=l.netUntil){
      const p=INTERNET[l.wiredTier];
      if(this.p.money>=p.monthly&&this.spend(p.monthly,'Monthly internet: '+p.name)){l.netUntil=now+BILL;l.revision++;}
      else{this.livingDisconnect();l.link='shared';l.netUntil=null;this.p.hw.net=0;this.livingRefreshDevices();this.syncHomeFirewall();l.revision++;this.mail('GreyOS Network','Subscription ended','Shared Wi-Fi remains available. Resubscribe when funds permit.');}
    }
  }
};