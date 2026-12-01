// Single-city personal progression; wireless interactions are invented puzzles.
import { DAY } from './clock.js';
import { hashStr } from './rng.js';
import { UNDERGROUND } from './underground.js';
export const DISTRICTS=['Old Quarter','Market District','Northside','Riverside','Industrial Park','Downtown'];
export const HOUSING={street:{name:'No fixed address',rent:0,servers:0},studio:{name:'Studio',rent:450,servers:0},apartment:{name:'Apartment',rent:750,servers:2},house:{name:'Small house',rent:1200,servers:4},legacy:{name:'Established home',rent:0,servers:4}};
export const INTERNET=[{name:'DSL',monthly:30},{name:'Cable',monthly:60},{name:'Fiber',monthly:100},{name:'Dedicated',monthly:250}];
const BILL=30*DAY,GRACE=3*DAY;
export const districtOf=n=>DISTRICTS[hashStr('district:'+n.ip)%DISTRICTS.length];
export function streetStart(){return {housing:'street',district:0,link:'offline',wifi:null,wiredTier:0,paidUntil:null,netUntil:null,graceUntil:null,firstConnected:false,mentor:null,revision:0};}
export const livingMethods={
  initLiving(){this.s.living??={...streetStart(),housing:'legacy',link:'wired',wiredTier:this.p.hw.net,firstConnected:true};},
  livingOnline(){return this.s.living?.link!=='offline';},
  livingWired(){return !this.s.living||this.s.living.link==='wired';},
  livingWorkReady(){return this.livingOnline()&&(this.s.living.housing==='legacy'||this.s.underground.player.joined);},
  livingMonthlyCost(){const l=this.s.living;return HOUSING[l.housing].rent+(l.link==='wired'&&l.netUntil!=null?INTERNET[l.wiredTier].monthly:0);},
  livingStatus(){const l=this.s.living;return HOUSING[l.housing].name+' · '+(l.link==='wired'?INTERNET[l.wiredTier].name:l.link==='shared'?'Shared Wi-Fi':l.link==='borrowed'?'Borrowed Wi-Fi':'Offline');},
  livingAccessPoints(){const l=this.s.living;return Object.values(this.world.nets).filter(n=>!n.player&&districtOf(n)===DISTRICTS[l.district]).sort((a,b)=>a.sec-b.sec||a.ip.localeCompare(b.ip)).map(n=>({id:n.ip,name:n.name+' Wi-Fi',security:n.sec,signal:2+hashStr(n.ip)%3}));},
  livingMove(i){const l=this.s.living;if(this.s.busted||l.housing!=='street'||!Number.isInteger(i)||i<0||i>=DISTRICTS.length)return {err:'Neighborhood movement is available while roaming.'};this.livingDisconnect();l.district=i;l.revision++;return {ok:true};},
  livingPuzzle(id){if(!this.livingAccessPoints().some(x=>x.id===id&&x.security<=2))return null;const s=['A','B','C','D','E','F'],n=hashStr(this.s.seed+':link:'+id),tiles=[s[n%6],s[Math.floor(n/6)%6],s[Math.floor(n/36)%6]];return {tiles,answer:tiles.slice().reverse().join('')};},
  livingConnect(id,answer){
    const l=this.s.living,p=this.livingPuzzle(id);
    if(this.s.busted||l.housing!=='street'||!p)return {err:'That simulated access point is unavailable.'};
    if(String(answer||'').trim().toUpperCase()!==p.answer)return {err:'Read the three fictional symbols right to left.'};
    if(l.wifi!==id&&l.link==='borrowed')this.livingDisconnect();
    l.link='borrowed';l.wifi=id;l.revision++;
    if(!l.firstConnected){
      l.firstConnected=true;const elite=Object.values(this.s.underground.actors).sort((a,b)=>b.tier-a.tier||b.id.localeCompare(a.id))[0];l.mentor=elite?.id||null;
      this.s.underground.player.invited=true;
      this.mail('Unknown','First steps','Not bad. You found a way onto the net. Visit '+UNDERGROUND.host+' in your Browser and choose an alias. Start with small jobs in Contracts and save for a studio. — Unknown');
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
    this.livingDisconnect();l.housing=kind;l.paidUntil=this.s.clock.min+BILL;l.graceUntil=null;l.link='shared';l.netUntil=null;this.p.hw.net=0;l.revision++;this.livingRefreshDevices();this.syncHomeFirewall();return {ok:true,message:'Moved into '+h.name+'. Shared Wi-Fi included.'};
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