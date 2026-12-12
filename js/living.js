// Single-city personal progression; wireless interactions are invented puzzles.
import { DAY, fmt } from './clock.js';
import { hashStr, RNG } from './rng.js';
import { UNDERGROUND } from './underground.js';
import { clone, getNode, put, dir, markModified } from './fs.js';
import {INTRO_TOOLS,nativeInstalled,nativeAttachment} from './netgen.js';
// Record only settled amounts. Partial billing consumers use the same state clock.
export function recordReceipt(g,merchant,item,amount){
  const rows=g.p.receipts??=[];
  rows.unshift({minute:g.s.clock.min,merchant,item,amount});
  if(rows.length>40)rows.length=40;
  return rows[0];
}
export const STARTER_WIRED=0.056;
export const DISTRICTS=['Old Quarter','Market District','Northside','Riverside','Industrial Park','Downtown'];
export const HOUSING={street:{name:'No fixed address',rent:0,servers:0},garage:{name:'Rented garage',rent:300,servers:0},studio:{name:'Studio',rent:450,servers:0},apartment:{name:'Apartment',rent:750,servers:2},house:{name:'Small house',rent:1200,servers:4},ownedHouse:{name:'Owned starter house',rent:0,servers:6},ownedLarge:{name:'Owned large house',rent:0,servers:16},ownedWorkshop:{name:'Owned workshop',rent:0,servers:32},ownedWarehouse:{name:'Owned warehouse',rent:0,servers:64},ownedFacility:{name:'Owned computing facility',rent:0,servers:128},legacy:{name:'Established home',rent:0,servers:4}};
export const OWNER_INTERNET=[{name:'Basic broadband',speed:25,daily:2,units:4,mult:1},{name:'Standard broadband',speed:100,daily:5,units:8,mult:1.8},{name:'Gigabit fiber',speed:1000,daily:15,units:32,mult:3},{name:'Advanced fiber',speed:10000,daily:50,units:128,mult:5},{name:'Commercial fiber',speed:100000,daily:200,units:768,mult:8}];
export const INTERNET=[{name:'DSL',monthly:30},{name:'Cable',monthly:60},{name:'Fiber',monthly:100},{name:'Dedicated',monthly:250}];
// M25 A: daily billing, with provisional conversion of existing rental tiers.
// The listing market replaces these baseline rates in Block C.
export const ECONOMIC_PROGRESSION=Object.freeze({dayMinutes:DAY,leaseDays:7,rentGraceDays:3,serviceGraceDays:1,startingAdvance:120,starterHousePrice:100000,starterDown:20000,starterAPR:.15,starterMortgageDays:120,garageMoveIn:40,garageDaily:10,firstHouseTargetHours:12,nonrenewalChance:.4,noticeDays:3,earningReference:Object.freeze([[1,800],[4,1800],[8,2800],[12,4000],[25,6500],[50,11000]])});
const GRACE=ECONOMIC_PROGRESSION.rentGraceDays*DAY;
const nextBill=now=>(Math.floor(now/DAY)+1)*DAY;
export const dailyRent=h=>Math.ceil(h.rent/30);
export const dailyInternet=p=>p.daily??Math.ceil(p.monthly/30);
// Count each elapsed boundary once, including consecutive unpaid days.
export function accrueDailyBill(now,due,arrears,rate){
  if(!Number.isSafeInteger(due)||now<due)return {due,arrears,days:0};
  const days=Math.floor((now-due)/DAY)+1;
  return {due:due+days*DAY,arrears:arrears+days*rate,days};
}
export const districtOf=n=>DISTRICTS[hashStr('district:'+n.ip)%DISTRICTS.length];
// A compact fictional district grid; no device coordinates or real Wi-Fi scanning.
// Network addresses and ownership stay unchanged. Positions are stable across saves.
export const TOOL_LETTER="Glad you found somewhere to work. That connection isn't going to get you very far. I've attached three binaries. Save them to Downloads and move them into /bin. You'll need administrator privileges. Check the Networking article in POS Wiki if you get stuck. LinkLab will help you find a better connection nearby. Keep scan and nmap handy for the jobs ahead.";
export const LOCATIONS=Object.freeze(Array.from({length:16},(_,i)=>Object.freeze({id:i,name:['First','Second','Third','Fourth'][Math.floor(i/4)]+' Street · '+['West','Central West','Central East','East'][i%4],x:i%4,y:Math.floor(i/4)})));
const wireless=n=>!!n&&!n.player&&!n.creditBureau&&n.type!=='hosting';
export function accessPointPosition(n){
 const rng=new RNG('wifi-location:'+n.ip),spot=LOCATIONS[rng.int(0,LOCATIONS.length-1)];
 return {district:DISTRICTS.indexOf(districtOf(n)),location:spot.id,x:spot.x+(rng.next()-.5)*.72,y:spot.y+(rng.next()-.5)*.72};
}
export function accessPointSignal(n,district,location){
 if(!wireless(n)||!LOCATIONS[location]||DISTRICTS[district]!==districtOf(n))return 0;
 const a=accessPointPosition(n),p=LOCATIONS[location],distance=Math.hypot(a.x-p.x,a.y-p.y);
 return distance>1.05?0:distance<=.36?4:distance<=.60?3:distance<=.83?2:1;
}
function defaultLocation(g,district){
 const candidates=Object.values(g.world.nets).filter(n=>wireless(n)&&n.sec<=2&&districtOf(n)===DISTRICTS[district]);
 if(candidates.some(n=>accessPointSignal(n,district,0)>0))return 0;
 return candidates.length?accessPointPosition(candidates.sort((a,b)=>a.ip.localeCompare(b.ip))[0]).location:0;
}
// LinkLab is a local Prestige OS compatibility/analysis simulation, not real wireless security.
const LINK_CAP=32;
export function wirelessReception(seed,id,base,minute){
 if(base<=0)return 0;
 const bucket=Math.floor(minute/10),roll=i=>new RNG('reception:'+seed+':'+id+':'+i).next();
 const q=.56*roll(bucket)+.29*roll(bucket-1)+.15*roll(bucket-2);
 if(base===1)return q<.32?0:q>.78?2:1;
 if(base===2)return q<.14?0:q<.35?1:q>.79?3:2;
 if(base===3)return q<.14?2:q>.78?4:3;
 return q<.18?3:4;
}
export const wirelessThroughput=bars=>[0,.12,.4,.75,1][bars]||0;
const METHOD_LABELS={configuration:'Configuration analysis',extend:'Collect more samples',compute:'Computational analysis',deep:'Deep analysis'};
const LINK_ENGINES={legacy:{label:'Legacy analyzer',version:'1.4'},standard:{label:'Standard analyzer',version:'2.1'}};
const linkClamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const RENTAL_HOST='rentals.prestige';
export function streetStart(){return {housing:'street',district:0,link:'offline',wifi:null,wiredTier:0,paidUntil:null,netUntil:null,graceUntil:null,firstConnected:false,mentor:null,revision:0,linkLab:{work:null,passes:[]}};}
// The owned machine never moves in world.nets. A borrowed interface is a
// derived attachment, not another persistent machine or a new filesystem.
function borrowedAddress(net){
  const used=new Set(net.machines.map(m=>m.lan));
  for(let i=100;i<=254;i++){const lan=net.lanBase+'.'+i;if(!used.has(lan))return lan;}
  return null;
}
export const livingMethods={
  initLiving(){this.s.living??={...streetStart(),housing:'legacy',link:'wired',wiredTier:this.p.hw.net,firstConnected:true};if(this.s.living.firstConnected)this.s.living.mentor=this.mentorActor()?.id||null;this.s.living.linkLab??={work:null,passes:[]};const l=this.s.living;if(l.housing==='garage'){if(l.rentalLimits)l.rentalLimits.speed=STARTER_WIRED;if(l.link==='shared')l.link='wired';}if(l.housing==='ownedHouse'&&l.netUntil==null&&l.link==='coffee'&&!l.utility?.suspended)l.link='wired';if(!Number.isInteger(l.location)||!LOCATIONS[l.location]){const n=this.world.nets[l.wifi||l.linkLab.work?.id];l.location=wireless(n)&&districtOf(n)===DISTRICTS[l.district]?accessPointPosition(n).location:defaultLocation(this,l.district);}},
  livingRestricted(){return this.s.living?.link==='coffee';},
  livingFullInternet(){return this.livingOnline()&&!this.livingRestricted()&&!this.s.living.utility?.suspended;},
  livingCoffee(){const l=this.s.living;if(this.s.busted||l.housing!=='street'&&!l.utility?.suspended&&!(l.owned&&l.netUntil==null))return {err:'Coffee shop access is available while homeless or disconnected.'};if(l.link==='coffee'){this.recoveryAdvance?.();return {ok:true};}this.livingDisconnect();l.link='coffee';l.revision++;if(l.cloud?.snapshots?.desktop&&l.cloud.restoredAt!==l.cloud.snapshots.desktop.at&&l.collapses)this.cloudRestore();this.recoveryAdvance?.();return {ok:true,message:'Coffee shop Wi-Fi connected. Rentals, personal banking and mail only.'};},
  garageListings(){const r=new RNG('garage-market:'+this.s.seed),sim=this.world.sim;return r.shuffle(Object.values(this.world.nets).filter(n=>n.type==='home'&&!n.player&&n.machines.some(m=>m.personId!=null&&sim.people[m.personId]?.accChk))).slice(0,8).map(n=>{const pos=accessPointPosition(n),owner=n.machines.find(m=>m.personId!=null&&sim.people[m.personId]?.accChk).personId;return {id:n.ip,owner,district:pos.district,location:pos.location,price:ECONOMIC_PROGRESSION.garageMoveIn,daily:ECONOMIC_PROGRESSION.garageDaily,speed:STARTER_WIRED};});},
  garageNeighbors(){const l=this.s.living,home=this.world.nets[l.garageId||l.owned?.network];if(!home)return [];
    // Fixed geography per rental; recompute only on a move, not on each UI refresh.
    if(!Array.isArray(l.garageNeighborIds)){const at=accessPointPosition(home);const nearby=Object.values(this.world.nets).filter(n=>n.type==='home'&&!n.player&&n!==home).map(n=>{const p=accessPointPosition(n),distance=Math.hypot(p.x-at.x,p.y-at.y)+(p.district===at.district?0:20+Math.abs(p.district-at.district));return {n,distance};}).sort((a,b)=>a.distance-b.distance||a.n.ip.localeCompare(b.n.ip)),selected=nearby.slice(0,8);if(selected.length&&!selected.some(x=>x.n.sec<=2)){const eligible=nearby.find(x=>x.n.sec<=2);if(eligible)selected[selected.length-1]=eligible;}l.garageNeighborIds=selected.map(x=>x.n.ip);}
    return l.garageNeighborIds.map((id,i)=>({n:this.world.nets[id],signal:Math.max(1,4-Math.floor(i/2))})).filter(x=>x.n?.type==='home'&&!x.n.player).map(({n,signal})=>({id:n.ip,name:n.name+' Wi-Fi',security:n.sec,baseSignal:signal,signal:wirelessReception(this.s.seed,n.ip,signal,this.s.clock.min)}));},
  livingGarage(id){const l=this.s.living,q=this.garageListings().find(x=>x.id===id);if(this.s.busted||l.owned||!this.livingOnline()||l.garageId===id||!this.livingCanMove('garage')||!q)return {err:'Connect and select an available garage.'};const owner=this.world.sim.people[q.owner],utility=this.utilityMoveCost(),cost=q.price+(l.rentArrears||0)+(l.netArrears||0)+utility;if(this.p.money<cost)return {err:'Insufficient checking funds.'};const advance=this.tx(this.p.accChk,owner.accChk,q.price,'Garage rental advance');if(!advance)return {err:'Rental unavailable.'};const old=cost-q.price-utility;if(old)this.spend(old,'Previous housing and internet arrears');this.utilityClose();this.livingDisconnect();Object.assign(l,{housing:'garage',rentalLimits:this.livingRentalLimits('garage'),propertyId:'garage:'+id,rentRate:q.daily,rentBase:q.daily,rentOwner:q.owner,garageId:id,garageOwner:q.owner,garageNeighborIds:null,district:q.district,location:q.location,paidUntil:nextBill(this.s.clock.min)+3*DAY,graceUntil:null,rentArrears:0,netArrears:0,netUntil:null,netGraceUntil:null,link:'wired',wiredTier:0,wifi:null});l.linkLab.work=null;l.revision++;this.p.hw.net=0;this.livingRefreshDevices();this.syncHomeFirewall();this.livingLeaseMove();this.utilityStart();this.livingInvite();
    const place=DISTRICTS[q.district]+' · '+LOCATIONS[q.location].name;
    const next=fmt(l.paidUntil);
    const offer=advance.id&&owner.email&&!this.s.rentReview&&!this.s.jobs?.done&&!this.s.investigations?.books?.income;
    if(offer)this.s.rentReview={id:'RENT-01',rental:true,person:q.owner,place,ref:advance.id,amount:advance.amount,daily:q.daily,minute:advance.t,until:l.paidUntil,fee:18};
    recordReceipt(this,'Prestige Rentals',place,q.price);
    this.mail('Rental office','Garage receipt · '+DISTRICTS[q.district],
      [place,'Received $'+q.price+' for four days of rent.','$'+q.daily+' per day after that. Next charge '+next.date+' at '+next.time+'.',
       '', 'The wired line is active. Electricity is metered separately. Click the clock to check billing dates.',...(offer?['','Your landlord needs a second copy of the rent calculation for the ledger. Review fee $18. See citydirectory.net/inquiries']:[])].join('\n'));
    this.livingToolMail();this.initCredit?.();return {ok:true,message:'Garage rented. Four days prepaid; included 56 kbps wired internet connected.'};},
  propertyListings(){
    const r=new RNG('property-market:'+this.s.seed),homes=this.garageListings(),kinds=['studio','apartment','apartment','house'];
    if(!homes.length)return [];
    return Array.from({length:Math.min(16,homes.length*2)},(_,i)=>{
      const home=homes[i%homes.length],kind=kinds[i%kinds.length],premium=kind==='apartment'&&i%4===2;
      const rate=kind==='studio'?15+r.int(0,20):kind==='apartment'?premium?175:75:575;
      return {id:'rental:'+i+':'+home.id,kind,owner:home.owner,network:home.id,district:home.district,location:home.location,name:premium?'Premium apartment':HOUSING[kind].name,daily:rate,servers:HOUSING[kind].servers,speed:kind==='studio'?25:kind==='apartment'?premium?100:50:100,power:kind==='studio'?1000:kind==='apartment'?premium?3000:2000:5000};
    });
  },
  livingRentalLimits(kind=this.s.living.housing,listing=null){
    const l=this.s.living;
    if(!l.m25Start)return null;
    if(kind==='garage')return {power:800,speed:STARTER_WIRED,servers:0,largeServers:false};
    if(kind===l.housing&&!listing&&l.rentalLimits)return l.rentalLimits;
    if(!HOUSING[kind]?.rent)return null;
    return {power:listing?.power??(kind==='studio'?1000:kind==='apartment'?2000:5000),speed:listing?.speed??(kind==='studio'?25:kind==='apartment'?50:100),servers:HOUSING[kind].servers,largeServers:kind==='house'};
  },
  livingEquipmentWatts(desktopWatts=null){
    const r=this.s.rig,desktop=desktopWatts??(r&&Object.keys(r.installed).length?this.rigCheck(r.installed).watts||0:0);
    return 40+desktop+(this.homeNet?.machines?.slice(2)||[]).reduce((sum,m)=>sum+(this.s.defense?.devices[m.lan]?.kind==='custom'?(this.rigCheck(this.rigExtra(m.lan)?.parts).watts||0):this.s.defense?.devices[m.lan]?.kind==='rack'?1000:this.s.defense?.devices[m.lan]?.kind==='workstation'?650:250),0);
  },
  livingCanMove(kind,listing=null){
    const cap=HOUSING[kind]?.servers;if(cap==null)return false;
    const servers=this.homeNet?.machines?.slice(2)||[],limits=this.livingRentalLimits(kind,listing);
    return servers.length<=cap&&!servers.some(m=>this.s.defense?.devices[m.lan]?.kind==='rack')&&(!limits||((limits.largeServers||!servers.some(m=>this.s.defense?.devices[m.lan]?.kind==='workstation'||this.s.defense?.devices[m.lan]?.kind==='rack'))&&this.livingEquipmentWatts()<=limits.power));
  },
  // Electricity is metered in simulated kWh, using provisioned hardware draw
  // and workload activity. No host hardware or real utility access.
  utilityProviders(){const local=Object.values(this.world.sim.orgs).filter(o=>o.kind==='utility'&&o.accOp).slice(0,3).map((o,i)=>({id:o.id,name:o.name,rate:[.35,.29,.42][i]}));return [...local,{id:'regional',name:'Regional Electric',rate:.45},{id:'cooperative',name:'Metro Power Cooperative',rate:.38}];},
  utilitySelect(id){const l=this.s.living,u=l.utility,q=this.utilityProviders().find(x=>x.id===id);if(!l.owned||!u||!q||!this.livingOnline()||u.suspended||u.arrears)return {err:'Ownership and a current utility account are required.'};this.utilityTick();if(u.arrears||u.suspended)return {err:'Settle the current utility account first.'};if(!this.spend(50,'Electricity provider connection fee'))return {err:'Insufficient funds.'};u.provider=q.id;u.rate=q.rate;l.revision++;return {ok:true,message:q.name+' selected.'};},
  utilityUpgrade(){const l=this.s.living,o=l.owned;if(!o||!this.livingOnline()||l.utility?.suspended)return {err:'Connected property ownership required.'};const max={ownedHouse:15000,ownedLarge:30000,ownedWorkshop:60000,ownedWarehouse:200000,ownedFacility:1000000}[o.kind],next=Math.min(max,o.power+Math.max(5000,Math.round(o.power/2))),cost=Math.ceil((next-o.power)*.8);if(!Number.isFinite(cost)||next<=o.power)return {err:'Electrical upgrade limit reached.'};if(!this.spend(cost,'Electrical infrastructure upgrade'))return {err:'Insufficient funds.'};o.power=next;l.revision++;return {ok:true,message:'Electrical capacity upgraded to '+next+' W.'};},
  internetProviders(){const local=Object.values(this.world.sim.orgs).filter(o=>o.kind==='tech'&&o.accOp).slice(0,2).map((o,i)=>({id:o.id,name:o.name,factor:i===0?1:1.2}));return [...local,{id:'regional',name:'Regional Broadband',factor:1},{id:'metro',name:'Metro Fiber',factor:.9}];},
  internetPlans(){return this.s.living.owned?OWNER_INTERNET:INTERNET;},
  internetPlan(tier=this.s.living.wiredTier,provider=this.s.living.isp){const q=this.internetPlans()[tier];if(!q)return null;if(!this.s.living.owned)return q;const isp=this.internetProviders().find(x=>x.id===provider)||this.internetProviders().at(-2);return {...q,provider:isp.id,daily:Math.max(1,Math.ceil(q.daily*isp.factor))};},
  internetPay(amount,desc,provider=this.s.living.isp){const o=this.world.sim.orgs[provider];return o?.accOp?this.tx(this.p.accChk,o.accOp,amount,desc):this.spend(amount,desc);},
  utilityRate(){const l=this.s.living;return l.utility?.rate??(l.owned ? .45 : .35);},
  utilityMoveCost(){const u=this.s.living.utility;return u?Math.max(0,u.arrears+Math.ceil(Math.max(0,u.carry))):0;},
  utilityClose(){const l=this.s.living,u=l.utility;if(!u)return true;const amount=this.utilityMoveCost();if(amount){u.arrears=amount;u.carry=0;if(!this.utilityPay().ok)return false;}l.utility=null;return true;},
  utilityStart(){
    const l=this.s.living;if(!l.m25Start||l.housing==='street'||l.housing==='legacy')return;
    const u=l.utility??={at:this.s.clock.min,due:nextBill(this.s.clock.min),carry:0,kwh:0,arrears:0,grace:null,suspended:false,rate:l.owned ? .45 : .35,provider:null};
    if(!u.provider||!['regional','cooperative'].includes(u.provider)&&!this.world.sim.orgs[u.provider]?.accOp)u.provider=Object.values(this.world.sim.orgs).find(o=>o.kind==='utility'&&o.accOp)?.id||null;
    return u;
  },
  utilityWatts(){
    const l=this.s.living;if(l.utility?.suspended||l.housing==='street')return 0;
    const r=this.s.rig,primary=this.homeNet.machines[1],running=lan=>!!this.s.compute?.devices[lan]?.run;
    let watts=20+(r?.active==='desktop'?(this.rigCheck(r.installed).watts||0)*(running(primary.lan)?1:.35):20);
    for(const m of this.homeNet.machines.slice(2))if(m.active!==false){
      const kind=this.s.defense.devices[m.lan]?.kind,rated=kind==='custom'?this.rigCheck(this.rigExtra(m.lan)?.parts).watts:kind==='rack'?1000:kind==='workstation'?650:250;
      watts+=rated*(running(m.lan)?1:.30);
    }
    return watts;
  },
  utilityProjected(){return this.utilityWatts()*24/1000*this.utilityRate();},
  utilityTick(){
    const l=this.s.living,u=l.utility,now=this.s.clock.min;if(!u||l.housing==='street'||!l.m25Start)return;
    const watts=this.utilityWatts(),rate=this.utilityRate();
    const meter=to=>{const delta=Math.max(0,to-u.at),kwh=watts*delta/60000;u.kwh+=kwh;u.carry+=kwh*rate;u.at=Math.max(u.at,to);};
    while(now>=u.due){meter(u.due);const bill=Math.floor(u.carry+1e-9);u.carry-=bill;u.arrears+=bill;u.lastKwh=u.kwh;u.kwh=0;u.due+=DAY;}
    meter(now);
    if(u.arrears>0&&!u.suspended){
      if(this.utilityPay().ok)return;
      if(u.grace==null){u.grace=now+DAY;this.mail('Electric utility','Payment overdue','Electricity will be disconnected in one day unless arrears are paid.');}
      else if(now>=u.grace){u.suspended=true;this.livingDisconnect();if(this.s.rig?.active==='desktop')this.rigUseLaptop(true);this.livingRefreshDevices();this.mail('Electric utility','Service disconnected','Use restricted coffee shop access to restore your electricity service. Workloads are stopped.');l.revision++;}
    }
  },
  utilityPay(){
    const l=this.s.living,u=l.utility;if(!u)return {err:'No electricity account.'};
    const amount=u.arrears,org=this.world.sim.orgs[u.provider],dst=org?.accOp||this.s.fin.extWorld;
    if(amount&&(this.p.money<amount||!this.tx(this.p.accChk,dst,amount,'Daily electricity bill')))return {err:'Insufficient checking funds for electricity.'};
    if(amount){recordReceipt(this,org?.name||'Electric utility','Electricity',amount);u.totalPaid=(u.totalPaid||0)+amount;if(this.s.compute?.totals)this.s.compute.totals.utility=(this.s.compute.totals.utility||0)+amount;}
    const suspended=u.suspended;u.arrears=0;u.grace=null;u.suspended=false;
    if(suspended){l.link=l.owned?(l.netUntil!=null||l.housing==='ownedHouse'?'wired':'coffee'):'wired';l.revision++;this.livingRefreshDevices();this.syncHomeFirewall();}
    return {ok:true,amount,message:suspended?'Electricity reconnected.':'Electricity account current.'};
  },
  billingAgenda(){
    const l=this.s.living,u=l.utility,rows=[];
    const add=(at,label,urgent=false)=>{if(Number.isFinite(at))rows.push({at,label,urgent});};
    if(l.housing!=='street'&&l.housing!=='legacy'){
      if(!l.owned){
        add(l.graceUntil,'Rent overdue · $'+l.rentArrears,true);
        add(l.paidUntil,'Daily rent · $'+this.livingRentRate());
        add(l.lease?.nextAt,l.lease?.decision?.action==='nonrenew'&&!l.lease.decision.moved?'Lease ends':'Lease review');
      }
      if(!u?.suspended){add(u?.grace,'Power cutoff · $'+u?.arrears,true);add(u?.due,'Electric meter reading');}
      add(l.netGraceUntil,'Internet overdue · $'+l.netArrears,true);
      if(l.link==='wired'||l.owned)add(l.netUntil,'Internet billing');
    }
    return rows.sort((a,b)=>a.at-b.at);
  },
  livingRentRate(){const l=this.s.living;return Number.isSafeInteger(l.rentRate)?l.rentRate:dailyRent(HOUSING[l.housing]);},
  livingLeaseMove(){
    const l=this.s.living;if(!l.m25Start)return;
    const now=this.s.clock.min,q=l.lease??={seq:0,nextAt:null,decision:null,history:[]};
    if(q.nextAt==null)q.nextAt=now+ECONOMIC_PROGRESSION.leaseDays*DAY;
    if(q.decision)q.decision.moved=true;
  },
  livingLeaseTick(){
    const l=this.s.living,q=l.lease,now=this.s.clock.min;if(!q||q.nextAt==null||l.housing==='street'||l.housing==='legacy')return;
    if(!q.decision&&now>=q.nextAt-ECONOMIC_PROGRESSION.noticeDays*DAY){
      const rng=new RNG('lease:'+this.s.seed+':'+q.seq),roll=rng.next();
      const action=q.seq===0?'renew':roll<ECONOMIC_PROGRESSION.nonrenewalChance?'nonrenew':roll<.5?'increase':roll<.55&&l.housing==='house'?'purchase':'renew';
      const rate=this.livingRentRate(),increase=action==='increase'?Math.max(1,Math.round(rate*(.02+rng.next()*.03))):0;
      q.decision={action,at:q.nextAt,property:l.propertyId,rate:Math.min(rate+increase,Math.ceil((l.rentBase||rate)*1.25)),moved:false};
      if(action==='nonrenew'){q.nextAt=Math.max(q.nextAt,now+ECONOMIC_PROGRESSION.noticeDays*DAY);q.decision.at=q.nextAt;this.mail('Rental office','Lease nonrenewal notice','The landlord will not renew your lease. Relocate before the lease expires in '+Math.ceil((q.nextAt-now)/DAY)+' days.');}
      else if(action==='purchase')this.mail('Rental office','Purchase opportunity','A starter house is available to purchase through Prestige Rentals. Your lease can still renew normally.');
      else if(action==='increase')this.mail('Rental office','Rent renewal notice','At renewal your daily rent will be $'+q.decision.rate+'.');
      l.revision++;
    }
    if(now<q.nextAt||!q.decision)return;
    const decision=q.decision;
    q.history.push({seq:q.seq,action:decision.action,at:q.nextAt,moved:decision.moved});if(q.history.length>32)q.history.shift();q.seq++;
    if(decision.action==='nonrenew'&&!decision.moved){this.livingEvict('Lease expired without renewal.');return;}
    if(decision.action==='increase'&&!decision.moved)l.rentRate=decision.rate;
    q.nextAt+=ECONOMIC_PROGRESSION.leaseDays*DAY;q.decision=null;l.revision++;
  },
  cloudSync(force=false){
    const l=this.s.living;if(!l?.m25Start||!this.livingFullInternet())return false;
    const now=this.s.clock.min,cloud=l.cloud??={snapshots:{},nextAt:0};
    if(!force&&now<cloud.nextAt)return false;cloud.nextAt=now+60;
    const device=this.s.rig?.active||'laptop',path='/home/'+this.p.user,node=getNode(this.homeNet.machines[1].fs,path);
    if(!node||node.t!=='d')return false;
    const raw=JSON.stringify(node),prev=cloud.snapshots[device];
    if(raw.length>512000){cloud.error='Home folder exceeds cloud allowance.';return false;}
    if(!prev||JSON.stringify(prev.node)!==raw)cloud.snapshots[device]={at:now,node:JSON.parse(raw)};
    cloud.error=null;return true;
  },
  cloudRestore(){
    const l=this.s.living;if(!this.livingOnline())return {err:'Connect to restore your cloud files.'};
    const snapshot=l.cloud?.snapshots?.desktop;if(!snapshot)return {err:'No desktop backup available.'};
    if(this.s.rig?.active!=='laptop')return {err:'Switch to the original laptop to restore desktop data.'};
    if(l.cloud.restoredAt===snapshot.at)return {ok:true,count:0,message:'Latest desktop backup already recovered.'};
    const path='/home/'+this.p.user,fs=this.homeNet.machines[1].fs,home=getNode(fs,path);
    if(!home||home.t!=='d')return {err:'Home folder unavailable.'};
    // Missing files restore in place; conflicting files go into a recovery
    // folder, preserving laptop edits rather than silently overwriting them.
    let count=0;const conflicts=dir(this.p.user,false);
    const merge=(dst,src,conf)=>{for(const [key,node] of Object.entries(src.c)){
      if(['__proto__','constructor','prototype'].includes(key))continue;
      if(!Object.hasOwn(dst.c,key)){dst.c[key]=clone(node);markModified(dst,this.s.clock.min);count++;}
      else if(dst.c[key].t==='d'&&node.t==='d'){const child=dir(this.p.user,false);merge(dst.c[key],node,child);if(Object.keys(child.c).length)conf.c[key]=child;}
      else if(JSON.stringify(dst.c[key])!==JSON.stringify(node)){conf.c[key]=clone(node);count++;}
    }};
    merge(home,snapshot.node,conflicts);
    if(Object.keys(conflicts.c).length){let i=1,name='Recovered desktop';while(Object.hasOwn(home.c,name))name='Recovered desktop '+(++i);put(fs,path+'/'+name,conflicts,this.s.clock.min);}
    l.cloud.restoredAt=snapshot.at;return {ok:true,count,message:count+' cloud entries recovered. Conflicts are in Recovered desktop.'};
  },
  livingLiquidate(){
    const r=this.s.rig;if(!r)return;
    // Do not synchronize after a disconnect: only previously successful cloud
    // snapshots survive. The original laptop's local disk is never liquidated.
    this.programs?.stopAll('Housing lost.');
    if(this.s.programSchedules)for(const row of this.s.programSchedules.rows)row.enabled=false;
    for(const m of this.homeNet.machines.slice(2))this.defenseRemoveServer?.(m.lan,false);
    this.rigUseLaptop(true);r.parts={};r.installed={};r.extra={};if(r.inactive)delete r.inactive.desktop;r.revision++;
    if(this.s.defense){const d=this.s.defense;d.backup=null;if(d.archive){d.archive.versions=[];d.archive.automatic=false;d.archive.legacyAdopted=true;}d.rules={};d.quarantine={};d.operation=null;d.policies={};d.firewall=true;d.isolated=false;this.syncHomeFirewall();}
    if(this.s.compute){const device=this.s.compute.devices[this.homeNet.machines[1].lan];if(device){device.run=null;device.repeat=false;}this.s.compute.revision++;}
    this.rigApply();
  },
  livingEvict(reason){
    const l=this.s.living;this.livingDisconnect();if(l.m25Start)this.livingLiquidate();Object.assign(l,{housing:'street',owned:null,utility:null,rentalLimits:null,propertyId:null,rentOwner:null,rentRate:null,rentBase:null,garageId:null,garageOwner:null,garageNeighborIds:null,paidUntil:null,graceUntil:null,netUntil:null,netGraceUntil:null});if(l.lease){l.lease.nextAt=null;l.lease.decision=null;}
    this.p.hw.net=0;this.livingRefreshDevices();l.revision++;
    if(l.m25Start){l.linkLab.work=null;l.rentArrears=0;l.netArrears=0;l.collapses=(l.collapses||0)+1;this.mail('Rental office','Evicted',reason+' Your possessions were liquidated to recover losses. Only your original laptop remains.');this.recoveryAdvance?.();}
    else this.mail('Rental office','Rental ended',reason+' Reconnect and rent again.');
  },
  livingResendTools(){const l=this.s.living;if(!l.toolInstallLesson||!l.firstConnected||this.s.busted||!this.livingOnline())return {err:'The benefactor is not available yet.'};if(this.livingToolsReady())return {err:'All three tools are installed.'};if(this.s.mail.some(m=>m.subject==='56k? Seriously?'&&m.attachments?.length===3))return {ok:true,message:'The original attachments are in Mail → Inbox.'};l.toolMailSent=false;this.livingToolMail();return {ok:true,message:'The original installers were resent.'};},
  livingStarterLine(){const l=this.s.living;return l?.housing==='garage'||l?.housing==='ownedHouse'&&l.netUntil==null;},
  livingWirelessAllowed(){const l=this.s.living;return l.housing==='garage'||l.housing==='ownedHouse'||l.housing==='street'&&!l.m25Start;},
  livingToolsReady(){return !this.s.living.toolInstallLesson||!this.s.living.m25Start||INTRO_TOOLS.every(name=>nativeInstalled(this.homeNet.machines[1].fs,name,this.p.user));},
  livingToolMail(){const l=this.s.living;if(!l.toolInstallLesson||this.livingToolsReady()||l.toolMailSent&&this.s.mail.some(m=>m.subject==='56k? Seriously?'&&m.attachments?.length===3))return false;
    this.mentorMail('56k? Seriously?',TOOL_LETTER,INTRO_TOOLS.map(nativeAttachment));l.toolMailSent=true;return true;
  },
  livingGuest(){const l=this.s.living;if(this.s.busted||l.utility?.suspended||!this.livingStarterLine()&&!(l.owned&&l.netUntil!=null))return {err:'No active personal wired service.'};if(l.link==='wired')return {ok:true};this.livingDisconnect();l.link='wired';l.revision++;this.livingInvite();this.livingRefreshDevices();this.syncHomeFirewall();return {ok:true,message:'Personal wired internet connected.'};},
  livingInvite(){const l=this.s.living;if(!l.firstConnected){l.firstConnected=true;l.mentor=this.mentorActor()?.id||null;this.s.underground.player.invited=true;
    // Installation mail arrives on move-in. The job lead follows independently.
    if(l.toolInstallLesson)l.jobLeadAt=this.s.clock.min+8;
    else this.livingJobLead();
  }},
  livingJobLead(){this.mentorMail('First steps','You have somewhere to work. Visit '+UNDERGROUND.host+' in your Browser, choose an alias and start with small jobs in Contracts. Nearby residential networks are visible in the wireless tray.');},
  livingOnline(){const l=this.s.living;return l?.link==='borrowed'?!!this.livingSignal(l.wifi)&&!!borrowedAddress(this.world.nets[l.wifi]):l?.link!=='offline';},
  livingAttachment(){
    if(!this.livingFullInternet())return null;
    const l=this.s.living,home=this.homeNet,m=home.machines[1];
    const net=l?.link==='borrowed'?this.world.nets[l.wifi]:home;
    const lan=l?.link==='borrowed'?borrowedAddress(net):m.lan;
    if(!lan)return null;
    return {net,lan,publicIp:net.ip,gateway:net.machines[0].lan,name:l?.link==='borrowed'?net.name+' Wi-Fi':l?.link==='shared'?'Rental shared Wi-Fi':'Personal wired network',link:l?.link||'wired'};
  },
  livingAttachmentInfo(){const a=this.livingAttachment();return a?{lan:a.lan,publicIp:a.publicIp,gateway:a.gateway,name:a.name,link:a.link}:null;},
  livingConnectionChanged(){this.connectionEpoch=(this.connectionEpoch||0)+1;},
  livingWired(){return !this.s.living||this.s.living.link==='wired'&&!this.s.living.utility?.suspended;},
  livingWorkReady(){return this.livingFullInternet()&&(this.s.living.housing==='legacy'||this.s.underground.player.joined);},
  livingDailyCost(){const l=this.s.living;return (this.livingRentRate?.()??dailyRent(HOUSING[l.housing]))+(l.netUntil!=null?dailyInternet(this.internetPlan?.()||INTERNET[l.wiredTier]):0)+(this.mortgage?.()?.payment||0)+Math.ceil(this.s.living.utility?this.utilityProjected():0);},
  livingMonthlyCost(){return this.livingDailyCost()*30;},
  livingBills(){const l=this.s.living,rate=this.livingDailyCost(),arrears=(l.rentArrears||0)+(l.netArrears||0)+(this.mortgageView?.()?.arrears||0)+(l.utility?.arrears||0);return {rate,arrears,runway:rate?Math.max(0,this.p.money-arrears)/rate:null,rentDue:l.paidUntil,netDue:l.netUntil};},
  livingStatus(){const l=this.s.living;return HOUSING[l.housing].name+' · '+(l.link==='wired'?(this.livingStarterLine()?'56 kbps wired':l.rentalLimits?l.rentalLimits.speed+' Mbps included':this.internetPlan()?.name||'Wired'):l.link==='shared'?'Shared Wi-Fi':l.link==='borrowed'?'Borrowed Wi-Fi':l.link==='coffee'?'Coffee shop Wi-Fi (restricted)':'Offline');},
  livingBaseSignal(id){const l=this.s.living;if(l.housing==='garage'||l.housing==='ownedHouse'&&l.owned?.network){
    if(!Array.isArray(l.garageNeighborIds))this.garageNeighbors();
    const i=l.garageNeighborIds?.indexOf(id)??-1;return i>=0&&this.world.nets[id]?Math.max(1,4-Math.floor(i/2)):0;
  }return accessPointSignal(this.world.nets[id],l.district,l.location);},
  livingSignal(id){const base=this.livingBaseSignal(id);return ['garage','ownedHouse'].includes(this.s.living.housing)?wirelessReception(this.s.seed,id,base,this.s.clock.min):base;},
  livingWirelessFactor(){return this.s.living.link==='borrowed'&&['garage','ownedHouse'].includes(this.s.living.housing)?wirelessThroughput(this.livingSignal(this.s.living.wifi)):1;},
  livingAccessPoints(){const l=this.s.living;if(l.housing==='garage'||l.housing==='ownedHouse'&&l.owned?.network)return this.garageNeighbors();if(l.housing==='street'&&l.m25Start)return [];return Object.values(this.world.nets).map(n=>({n,signal:accessPointSignal(n,l.district,l.location)})).filter(a=>a.signal>0).sort((a,b)=>a.n.sec-b.n.sec||b.signal-a.signal||a.n.ip.localeCompare(b.n.ip)).map(({n,signal})=>({id:n.ip,name:n.name+' Wi-Fi',security:n.sec,signal}));},
  livingMove(i,location=null){
    const l=this.s.living;
    if(this.s.busted||l.housing!=='street'||!Number.isInteger(i)||!DISTRICTS[i])return {err:'Neighborhood movement is available while roaming.'};
    const next=location===null?defaultLocation(this,i):location;
    if(!Number.isInteger(next)||!LOCATIONS[next])return {err:'Unknown street location.'};
    if(i===l.district&&next===l.location)return {ok:true,message:'Already at this location.'};
    if(l.link==='coffee')this.livingDisconnect();
    const connected=l.link==='borrowed',keep=connected&&accessPointSignal(this.world.nets[l.wifi],i,next)>0;
    if(connected&&!keep)this.livingDisconnect();
    l.linkLab.work=null;l.district=i;l.location=next;l.revision++;
    return {ok:true,message:'Moved to '+DISTRICTS[i]+' · '+LOCATIONS[next].name+(connected?(keep?' · Wi-Fi retained.':' · Previous Wi-Fi out of range.'):'')};
  },
  livingMoveLocation(location){return this.livingMove(this.s.living.district,location);},
  linkTarget(id){
    const l=this.s.living,n=this.world.nets[id];
    return !this.s.busted&&this.livingWirelessAllowed()&&n&&wireless(n)&&n.sec<=2&&this.livingBaseSignal(id)>0?n:null;
  },
  linkUnavailableReason(id){
    const n=this.world.nets[id];
    if(this.s.busted)return 'This profile has ended.';
    if(this.s.living.housing==='street'&&this.s.living.m25Start)return 'Rent a garage to access local residential networks.';
    if(!this.livingWirelessAllowed())return 'Your housing includes a network connection.';
    if(!n||!wireless(n))return 'This network is no longer available.';
    if(!this.livingBaseSignal(id))return 'Network out of signal range. Try another street location.';
    if(!this.livingSignal(id))return 'Signal temporarily lost. Reconnect when reception returns.';
    if(n.sec>2)return 'Advanced network security is unsupported by LinkLab.';
    return 'This network is unavailable.';
  },
  linkKnown(id){return this.s.living.linkLab.passes.includes(id)&&!!this.linkTarget(id);},
  linkReport(id){
    const n=this.linkTarget(id);if(!n)return null;
    const signal=this.livingSignal(id),engine=n.sec===1?'legacy':'standard';
    const revision=engine==='legacy'?'GL-1.4':'GL-2.1';
    const prng=new RNG('link-profile:'+this.s.seed+':'+id);
    const exposure=n.sec===1?prng.int(58,96):prng.int(18,83);
    const resistance=n.sec===1?prng.int(28,58):prng.int(50,92);
    const work=this.s.living.linkLab.work,quality=work?.id===id?(work.sample??Math.min(100,35+15*this.livingBaseSignal(id))):0;
    const cpu=Math.max(.2,this.cpuMult()),gpu=Math.max(.2,this.gpuMult());
    const methods=[
      {id:'configuration',label:METHOD_LABELS.configuration,estimate:linkClamp(Math.ceil((5+n.sec*2)/cpu),4,28),detail:'Fast; exposed settings and enough sample quality.'},
      {id:'extend',label:METHOD_LABELS.extend,estimate:6+(4-signal)*2,detail:'Adds sample quality when reception is available.'},
      {id:'compute',label:METHOD_LABELS.compute,estimate:linkClamp(Math.ceil((8+resistance/6)/gpu),8,45),detail:'Works best with good samples and lower resistance.'},
      {id:'deep',label:METHOD_LABELS.deep,estimate:linkClamp(Math.ceil((18+resistance/4)/gpu),15,70),detail:'More processing; tolerates higher resistance and needs a strong sample.'}
    ];
    return {revision,signal,engine,engines:Object.entries(LINK_ENGINES).map(([id,s])=>({id,label:s.label,version:s.version})),estimated:linkClamp(Math.ceil((8+n.sec*4)/cpu),4,60),quality,exposure,resistance,methods,diagnostic:work?.diagnostic||null};
  },
  linkStart(id){
    if(this.s.living.utility?.suspended)return {err:'Restore electricity or use essential coffee shop access.'};
    if(!this.livingToolsReady())return {err:'Install the three Prestige utilities from the benefactor’s Mail attachments in /bin first.'};
    if(!this.linkTarget(id)||!this.livingSignal(id))return {err:this.linkUnavailableReason(id)};
    if(this.linkKnown(id))return {ok:true,message:'Saved link pass available. Connect from the tray.'};
    const l=this.s.living,lab=l.linkLab;
    if(lab.work)return {err:'LinkLab already has a session. Cancel it before selecting another network.'};
    const n=this.world.nets[id],signal=this.livingSignal(id);
    const duration=6+n.sec*3+(4-signal)*3;
    lab.work={id,stage:'survey',start:this.s.clock.min,due:this.s.clock.min+duration,startSignal:signal,sample:0,diagnostic:null};
    l.revision++;return {ok:true,message:'LinkLab: analysis started.'};
  },
  linkCancel(){
    const l=this.s.living;if(!l.linkLab.work)return {err:'No active LinkLab session.'};
    l.linkLab.work=null;l.revision++;return {ok:true,message:'LinkLab session cancelled.'};
  },
  linkStatus(){
    const w=this.s.living.linkLab.work;
    if(!w)return null;
    const percent=w.due==null?100:linkClamp(Math.floor((this.s.clock.min-w.start)/Math.max(1,w.due-w.start)*100),0,100);
    const report=['match','ready','decode','extend'].includes(w.stage)?this.linkReport(w.id):null;
    return {id:w.id,stage:w.stage==='match'?'ready':w.stage,percent,report};
  },
  linkSelect(id,profile){
    const l=this.s.living,w=l.linkLab.work;
    if(!this.livingToolsReady())return {err:'Required utilities are missing from /bin.'};
    if(!this.linkTarget(id)||!w||w.id!==id||!['ready','match'].includes(w.stage))return {err:'Finish the LinkLab analysis first.'};
    const q=this.linkReport(id);
    // Compatibility for old non-M25 roaming fixtures; current games require
    // a deliberate approach and no automatic successful solution.
    if(!l.m25Start&&['auto','legacy','standard'].includes(profile)){
      if(profile!=='auto'&&profile!==q.engine)return {err:'Incompatible analyzer.'};
      Object.assign(w,{stage:'decode',profile:'compat',start:this.s.clock.min,due:this.s.clock.min+q.estimated});l.revision++;return {ok:true,message:'Legacy LinkLab processing started.'};
    }
    const method=q.methods.find(x=>x.id===profile);
    if(!method)return {err:'Choose configuration, extend, compute or deep.'};
    if(profile==='extend'&&!q.signal)return {err:'Wait for signal before collecting more samples.'};
    if(profile==='extend'&&q.quality>=100)return {err:'Sample quality is already complete.'};
    Object.assign(w,{stage:profile==='extend'?'extend':'decode',profile,startSignal:q.signal,start:this.s.clock.min,due:this.s.clock.min+method.estimate,diagnostic:null});
    l.revision++;return {ok:true,message:'LinkLab: '+method.label+' started.'};
  },
  linkTick(){
    const l=this.s.living,lab=l.linkLab,w=lab.work;
    if(!w)return;
    if(!this.linkTarget(w.id)||!this.livingToolsReady()){lab.work=null;l.revision++;return;}
    if(w.due==null||this.s.clock.min<w.due)return;
    const q=this.linkReport(w.id);
    if(w.stage==='survey'){
      w.sample=linkClamp(34+10*(w.startSignal??this.livingBaseSignal(w.id))+5*q.signal,25,94);
      w.stage='ready';w.due=null;w.diagnostic=q.signal?'Sample collected. Choose an approach.':'Weak reception: sample incomplete. Collect more when the signal returns.';
    }else if(w.stage==='extend'){
      w.sample=linkClamp((w.sample||0)+Math.max(8,10+3*((w.startSignal||0)+q.signal)),0,100);
      w.stage='ready';w.due=null;w.diagnostic='Sample collection complete.';
    }else if(w.stage==='decode'){
      const quality=q.quality,profile=w.profile;
      const success=profile==='compat'||
        profile==='configuration'&&q.exposure>=60&&quality>=50||
        profile==='compute'&&quality>=Math.max(55,q.resistance)||
        profile==='deep'&&quality>=Math.max(68,q.resistance-14);
      if(success){
        lab.passes=lab.passes.filter(id=>id!==w.id&&this.world.nets[id]);
        lab.passes.push(w.id);if(lab.passes.length>LINK_CAP)lab.passes.shift();lab.work=null;
      }else{
        w.stage='ready';w.due=null;
        w.diagnostic=profile==='configuration'&&q.exposure<60?'Configuration analysis found insufficient exposure. Choose a different approach.':'Analysis incomplete: improve the sample or choose a heavier method.';
      }
    }
    l.revision++;
  },
  livingConnect(id){
    const l=this.s.living;
    if(!this.livingToolsReady())return {err:'Required utilities are missing from /bin.'};
    if(!this.linkTarget(id)||!this.livingSignal(id))return {err:this.linkUnavailableReason(id)};
    if(!this.linkKnown(id))return {err:'Resolve its link pass using LinkLab first.'};
    if(!borrowedAddress(this.world.nets[id]))return {err:'No LAN address available.'};
    if(l.wifi===id&&l.link==='borrowed')return {ok:true,message:'Already connected to this LAN.'};
    if(l.link!=='offline')this.livingDisconnect();
    this.livingConnectionChanged();
    l.link='borrowed';l.wifi=id;l.revision++;
    if(!l.firstConnected){
      l.firstConnected=true;l.mentor=this.mentorActor()?.id||null;
      this.s.underground.player.invited=true;
      this.mentorMail('First steps','Not bad. You found a way onto the net. Visit '+UNDERGROUND.host+' in your Browser and choose an alias. Start with small jobs in Contracts and save for a studio.');
    }return {ok:true,message:'Connected to '+this.livingAttachment().name+' · LAN '+this.livingAttachment().lan};
  },
  livingDisconnect(){
    const l=this.s.living;if(!l)return;
    for(const sh of this.shells||[]){sh.disconnectAll();sh.onPromptChange?.();}
    this.livingConnectionChanged();l.link='offline';l.wifi=null;l.revision++;
    if(this.s.compute)for(const [lan,d] of Object.entries(this.s.compute.devices))if(d.run)this.computeStop(lan,true);
    if(this.s.defense){this.syncHomeFirewall();this.defenseRecheck();}
  },
  livingRent(kind,listingId=null){
    const l=this.s.living,h=HOUSING[kind];
    if(this.s.busted||l.owned||kind==='garage'||l.housing==='street'&&l.m25Start||!Object.hasOwn(HOUSING,kind)||!h.rent||!this.livingOnline()||!l.m25Start&&!this.livingCanMove(kind))return {err:'Connect and choose a rental with sufficient equipment capacity.'};
    const listing=l.m25Start?this.propertyListings().find(q=>q.kind===kind&&(!listingId||q.id===listingId)&&q.id!==l.propertyId):null;
    if(l.m25Start&&!listing||!l.m25Start&&l.housing===kind||listing&&!this.livingCanMove(kind,listing))return {err:'Choose another available rental.'};
    const rate=listing?.daily??dailyRent(h),old=(l.rentArrears||0)+(l.netArrears||0),prepaid=4*rate,cost=prepaid+old+this.utilityMoveCost();
    if(this.p.money<cost)return {err:'Insufficient checking funds for move-in and outstanding bills.'};
    const dst=this.world.sim.people[listing?.owner]?.accChk;
    if(!(dst?this.tx(this.p.accChk,dst,prepaid,'Four-day move-in rent: '+h.name):this.spend(prepaid,'Four-day move-in rent: '+h.name)))return {err:'Rental unavailable.'};
    if(old)this.spend(old,'Previous housing and internet arrears');this.utilityClose();
    this.livingDisconnect();l.linkLab.work=null;Object.assign(l,{housing:kind,rentalLimits:listing?this.livingRentalLimits(kind,listing):null,propertyId:listing?.id||null,rentOwner:listing?.owner||null,rentRate:rate,rentBase:rate,garageId:null,garageOwner:null,garageNeighborIds:null,paidUntil:nextBill(this.s.clock.min)+3*DAY,graceUntil:null,rentArrears:0,netArrears:0,netGraceUntil:null,link:'shared',netUntil:null});
    if(listing){l.district=listing.district;l.location=listing.location;l.link='wired';l.wiredTier=listing.speed>=100?1:0;}this.p.hw.net=l.link==='wired'?l.wiredTier:0;l.revision++;this.livingRefreshDevices();this.syncHomeFirewall();this.livingLeaseMove();this.utilityStart();recordReceipt(this,'Prestige Rentals',listing?.name||h.name,prepaid);return {ok:true,message:'Moved into '+(listing?.name||h.name)+'. Four days of rent prepaid; listed connectivity included.'};
  },
  livingSubscribe(tier,provider=this.s.living.isp){
    const l=this.s.living,p=this.internetPlan(tier,provider);if(l.utility?.suspended)return {err:'Restore electricity before activating internet.'};if(l.m25Start&&l.rentalLimits)return {err:'Your rental includes its listed connection. Provider choice requires ownership.'};if(this.s.busted||!Number.isInteger(tier)||!p||['street','garage'].includes(l.housing)||!this.livingOnline())return {err:'A home and internet connection are required.'};
    if(l.owned&&tier===4&&!['ownedWarehouse','ownedFacility'].includes(l.housing))return {err:'Commercial fiber requires a warehouse or computing facility.'};
    if(l.link==='wired'&&!this.livingStarterLine()&&l.wiredTier===tier&&(!l.owned||l.isp===p.provider))return {err:'Already subscribed.'};
    const cost=dailyInternet(p)+(l.netArrears||0);if(this.p.money<cost||!this.internetPay(cost,'Internet: '+p.name,p.provider))return {err:'Insufficient checking funds.'};
    // Do not let a downgrade retain workloads above its bandwidth.
    if(this.s.compute)for(const [lan,d] of Object.entries(this.s.compute.devices))if(d.run)this.computeStop(lan,true);
    this.livingDisconnect();
    l.link='wired';l.wiredTier=tier;l.isp=p.provider||null;l.netUntil=nextBill(this.s.clock.min);l.netArrears=0;l.netGraceUntil=null;this.p.hw.net=Math.min(3,tier);l.revision++;this.livingRefreshDevices();this.syncHomeFirewall();return {ok:true,message:p.name+' activated.'};
  },
  livingRefreshDevices(){
    const l=this.s.living,cap=HOUSING[l.housing].servers;
    if(this.s.compute)for(const [i,m] of this.homeNet.machines.slice(2).entries()){const wasPowered=m.active!==false;m.active=this.livingWired()&&!m.manualOff&&!l.utility?.suspended&&i<cap;if(wasPowered!==m.active)this.log?.(m,'[system] Device '+(m.active?'powered on':'powered off')+' · property infrastructure');if(!m.active&&this.s.compute.devices[m.lan]?.run)this.computeStop(m.lan,true);}
    if(l.housing==='street'&&this.s.rig)this.rigUseLaptop(true);
  },
  livingTick(){
    const l=this.s.living,now=this.s.clock.min;if(!l||this.s.busted)return;
    if(l.jobLeadAt!=null&&now>=l.jobLeadAt&&this.livingFullInternet()){
      delete l.jobLeadAt;
      if(!this.s.underground.player.joined)this.livingJobLead();
    }
    this.linkTick();
    if(l.link==='borrowed'&&!this.livingOnline()){const id=l.wifi,name=this.world.nets[id]?.name||'Wi-Fi';this.livingDisconnect();if(!l.utility?.suspended&&(this.livingStarterLine()||l.owned&&l.netUntil!=null))this.livingGuest();if(l.housing==='garage'&&this.livingBaseSignal(id)>0)this.onMessage?.('\nWireless signal lost: '+name+'. Saved pass retained; reconnect when reception returns.','warn');else this.mail('Prestige OS Network','Connection unavailable','The borrowed access point is gone. Choose another nearby network.');}
    this.utilityTick?.();
    this.livingLeaseTick?.();
    this.mortgageTick?.();
    this.creditTick?.();
    if(l.paidUntil!=null){
      const h=HOUSING[l.housing],b=accrueDailyBill(now,l.paidUntil,l.rentArrears||0,this.livingRentRate?.()??dailyRent(h));
      if(b.days){l.paidUntil=b.due;l.rentArrears=b.arrears;l.revision++;}
      if(l.rentArrears>0){
        if(this.p.money>=l.rentArrears&&(l.rentOwner!=null&&this.world.sim.people[l.rentOwner]?.accChk?this.tx(this.p.accChk,this.world.sim.people[l.rentOwner].accChk,l.rentArrears,'Daily rent: '+h.name):this.spend(l.rentArrears,'Daily rent: '+h.name))){recordReceipt(this,'Rental office',h.name,l.rentArrears);l.rentArrears=0;l.graceUntil=null;l.revision++;}
        else if(l.graceUntil==null){l.graceUntil=now+GRACE;l.revision++;this.mail('Rental office','Rent overdue','Three days to cover outstanding rent.');}
        else if(now>=l.graceUntil)this.livingEvict('Rent remained unpaid beyond the grace period.');
      }
    }
    if((l.link==='wired'||l.owned)&&l.netUntil!=null){
      const p=this.internetPlan?.()||INTERNET[l.wiredTier],b=accrueDailyBill(now,l.netUntil,l.netArrears||0,dailyInternet(p));
      if(b.days){l.netUntil=b.due;l.netArrears=b.arrears;l.revision++;}
      if(l.netArrears>0){
        if(this.p.money>=l.netArrears&&(this.internetPay?.(l.netArrears,'Daily internet: '+p.name)||!this.internetPay&&this.spend(l.netArrears,'Daily internet: '+p.name))){l.netArrears=0;l.netGraceUntil=null;l.revision++;}
        else if(l.netGraceUntil==null){l.netGraceUntil=now+ECONOMIC_PROGRESSION.serviceGraceDays*DAY;l.revision++;this.mail('Prestige OS Network','Internet overdue','One day to cover outstanding internet charges.');}
        else if(now>=l.netGraceUntil){this.livingDisconnect();l.link=l.housing==='ownedHouse'?'wired':l.owned?'coffee':'shared';l.netUntil=null;l.netGraceUntil=null;this.p.hw.net=0;this.livingRefreshDevices();this.syncHomeFirewall();l.revision++;this.mail('Prestige OS Network','Subscription suspended',l.housing==='ownedHouse'?'Included 56 kbps service remains available. Pay arrears to resubscribe.':l.owned?'Restricted coffee shop access remains available. Pay arrears to resubscribe.':'Shared Wi-Fi remains available. Pay the outstanding balance to resubscribe.');}
      }
    }
    this.cloudSync?.();
  }
};
// Fictional difficulty labels describe the existing LinkLab rules, not real protocols.
export const linkDifficulty=security=>security===1?'Basic · easy':security===2?'Standard · moderate':'Advanced · unavailable';
