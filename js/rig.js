// Component inventory and assembly, fictional commerce only.
import * as D from './data.js';
import { RNG } from './rng.js';
import { DAY } from './clock.js';
import { clone, getNode, put, dir, stampTree } from './fs.js';
import { baseFS,INTRO_TOOLS } from './netgen.js';
import {deviceCredentials,registerDeviceCredentials,validGamePassword} from './credentials.js';
export const RIG={floor:2000,full:10000,inventoryCap:60,wear:8};
export const SLOTS=['board','cpu','ram','gpu','psu','storage','case'];
const catalog={};
const add=(id,slot,name,price,watts,extra={})=>catalog[id]={id,slot,name,price,watts,...extra};
for(const [i,g] of ['DDR3','DDR4','DDR5'].entries())add('board'+i,'board',g+' motherboard',80+i*50,30+i*10,{ram:g});
for(const [i,x] of D.HARDWARE.cpu.tiers.entries())add('cpu'+i,'cpu',x.name,x.price||160,[35,65,125,250][i],{tier:i});
for(const [i,x] of D.HARDWARE.gpu.tiers.entries())add('gpu'+i,'gpu',x.name,x.price||45,[0,75,350,800][i],{tier:i});
for(const [i,x] of D.HARDWARE.ram.tiers.entries())for(const g of ['DDR3','DDR4','DDR5'])add('ram'+i+g,'ram',x.name+' '+g,x.price||45,[4,5,8,12,20][i],{tier:i,ram:g});
for(const [i,w] of [200,350,500,650,850,1000,1500].entries())add('psu'+i,'psu',w+' W PSU',50+i*35,0,{supply:w});
add('storage0','storage','Hard drive',45,10);add('storage1','storage','SSD',120,5);add('case0','case','Desktop case',40,0);
export const PARTS=catalog;
const condition=n=>Math.max(RIG.floor,Math.min(RIG.full,Math.round(Number.isFinite(n)?n:RIG.floor)));
export const rigMethods={
  initRig(){
    if(this.s.rig){for(const p of Object.values(this.s.rig.parts))p.condition=condition(p.condition);this.s.rig.laptop=condition(this.s.rig.laptop);return;}
    const r=this.s.rig={parts:{},installed:{},active:'laptop',laptop:5500,seq:1,day:-1,sold:[],revision:0,lastWear:Math.floor(this.s.clock.min/DAY)};
    if(this.s.living.housing==='legacy'){
      const h=this.p.hw,ram='DDR4',ids=['board1','cpu'+h.cpu,'ram'+h.ram+ram,'gpu'+h.gpu,'psu6','storage1','case0'];
      for(const id of ids){const p=this.rigAdd(id,RIG.full);r.installed[PARTS[id].slot]=p.id;}r.active='desktop';
    }
    this.rigApply();
  },
  // The inactive device is stored separately; the active workstation occupies
  // the established primary LAN slot until Block F generalizes device routing.
  rigSwitchDevice(target,rootPassword=null){
    const r=this.s.rig;if(!this.s.living.m25Start||r.active===target)return;
    const net=this.homeNet,current=net.machines[1],old=r.active;
    this.cloudSync?.(true);
    this.programs?.stopAll('Workstation switched.');
    for(const sh of this.shells||[])sh.disconnectAll();
    const saved=r.inactive??={};
    saved[old]=current;
    let next=saved[target];delete saved[target];
    if(!next){
      next={...current,host:target==='laptop'?'old-laptop':this.p.user+'-desktop',deviceId:target,services:[],pw:deviceCredentials(this,target,rootPassword)};
      delete next.backupIdentity; // a newly assembled disk is not the previous workstation
      next.fs=stampTree(baseFS(next),this.clock.min);
      if(this.s.living.toolInstallLesson)for(const name of INTRO_TOOLS)delete next.fs.c.bin.c[name];
      const path='/home/'+this.p.user,home=getNode(current.fs,path);
      if(home)put(next.fs,path,clone(home),this.clock.min);
    }
    this.log?.(current,'[system] Workstation deactivated');
    current.deviceId=old;next.deviceId=target;net.machines[1]=next;registerDeviceCredentials(this,next);
    this.log?.(next,'[system] Workstation activated');
    for(const sh of this.shells||[]){sh.sessions=[{net,m:next,user:this.p.user,kind:'shell',cwd:'/home/'+this.p.user,local:true}];sh.onPromptChange?.();}
    const d=this.s.defense;if(d){if(d.policies)delete d.policies[current.lan];for(const [port,addr] of Object.entries(d.rules))if(addr===current.lan)delete d.rules[port];for(const [key,q] of Object.entries(d.quarantine))if(q.lan===current.lan)delete d.quarantine[key];this.syncHomeFirewall();this.defenseRecheck?.();}
    this.livingConnectionChanged?.();
    if(this.s.programSchedules)for(const row of this.s.programSchedules.rows)row.enabled=false;
  },
  rigAssigned(id){const r=this.s.rig;return Object.values(r.installed).includes(id)||Object.values(r.extra||{}).some(x=>Object.values(x.parts).includes(id));},
  rigExtra(lan){return this.s.rig.extra?.[lan]||null;},
  rigExtraFactor(lan){const x=this.rigExtra(lan);return x?Math.min(...Object.values(x.parts).map(id=>condition(this.rigPart(id)?.condition)/RIG.full)):1;},
  rigExtraBuild(selection){
    const q=this.rigCheck(selection),r=this.s.rig,l=this.s.living;
    if(!l.m25Start||this.s.busted||!this.livingWired()||!q.ok||Object.keys(selection).length!==SLOTS.length)return {err:'A compatible component set and wired workspace are required.'};
    if(Object.values(selection).some(id=>this.rigAssigned(id)))return {err:'Choose loose components, not parts assigned to another computer.'};
    const limits=this.livingRentalLimits()||l.owned;
    if(!limits||!this.infrastructureCanAdd('custom',q.watts))return {err:'No available device space or power capacity.'};
    const m=this.infrastructureMachine('custom');r.extra??={};r.extra[m.lan]={parts:Object.fromEntries(SLOTS.map(slot=>[slot,selection[slot]]))};
    this.computeReconcile();this.s.compute.devices[m.lan].condition=Math.round(this.rigExtraFactor(m.lan)*RIG.full);
    r.revision++;return {ok:true,lan:m.lan,message:'Additional desktop assembled. Connect through the private network.'};
  },
  rigExtraWear(lan,amount){const x=this.rigExtra(lan);if(!x)return;for(const id of Object.values(x.parts)){const p=this.rigPart(id);if(p)p.condition=condition(p.condition-amount);}this.s.compute.devices[lan].condition=Math.round(this.rigExtraFactor(lan)*RIG.full);this.s.rig.revision++;},
  rigExtraService(lan){const x=this.rigExtra(lan),d=this.s.compute.devices[lan];if(!x||d?.run)return {err:'Stop the workload first.'};const cost=this.rigExtraServiceQuote(lan);if(!cost||!this.spend(cost,'Desktop component servicing'))return {err:'No service needed or insufficient funds.'};for(const id of Object.values(x.parts))this.rigPart(id).condition=RIG.full;d.condition=RIG.full;this.s.rig.revision++;return {ok:true,cost};},
  rigExtraServiceQuote(lan){return Object.values(this.rigExtra(lan)?.parts||{}).reduce((sum,id)=>{const p=this.rigPart(id);return sum+Math.ceil(PARTS[p.model].price*.30*(1-p.condition/RIG.full));},0);},
  rigExtraRemove(lan,sell=true){const x=this.rigExtra(lan);if(!x)return {err:'Select an additional desktop.'};if(sell&&!this.livingFullInternet())return {err:'Connect before disassembling.'};const result=this.infrastructureRemove(lan);if(!result.ok)return result;delete this.s.rig.extra[lan];this.s.rig.revision++;return {ok:true,message:'Desktop removed; components returned to inventory.'};},
  rigAdd(model,c){const r=this.s.rig,id='part'+r.seq++,p={id,model,condition:condition(c)};r.parts[id]=p;return p;},
  rigPart(id){return Object.hasOwn(this.s.rig.parts,id)?this.s.rig.parts[id]:null;},
  rigInstalled(slot){return this.rigPart(this.s.rig.installed[slot]);},
  rigCheck(selection){
    if(!selection||typeof selection!=='object')return {ok:false,errors:['Select all components.']};
    const errors=[],models={};let watts=20;
    for(const slot of SLOTS){const p=this.rigPart(selection[slot]),m=p&&PARTS[p.model];if(!m||m.slot!==slot){errors.push('Missing '+slot);continue;}models[slot]=m;watts+=m.watts;}
    if(models.board&&models.ram&&models.board.ram!==models.ram.ram)errors.push('RAM generation must match motherboard.');
    const supply=models.psu?.supply||0;if(supply<watts)errors.push('Power supply must cover '+watts+' W.');
    return {ok:errors.length===0,errors,watts,supply};
  },
  rigBusy(){return !!this.s.compute?.devices[this.homeNet.machines[1].lan]?.run;},
  rigAssemble(selection,rootPassword=null){
    if(rootPassword!==null&&!validGamePassword(rootPassword))return {err:'Choose a fictional password of 4–48 non-space characters.'};
    if(this.s.busted||this.s.living.utility?.suspended||this.s.living.housing==='street'||!this.livingWired()&&!(this.s.living.housing==='garage'&&this.livingFullInternet()))return {err:'Rent a workspace with an unrestricted connection first.'};
    if(this.rigBusy())return {err:'Stop the primary workload before changing parts.'};
    const q=this.rigCheck(selection);if(!q.ok)return {err:q.errors.join(' ')};
    if(Object.values(this.s.rig.extra||{}).some(x=>Object.values(x.parts).some(id=>Object.values(selection).includes(id))))return {err:'Components are assigned to another computer.'};
    const limits=this.livingRentalLimits?.()||this.s.living.owned;if(limits&&this.livingEquipmentWatts(q.watts)>limits.power)return {err:'This rental cannot supply the equipment power required.'};
    const r=this.s.rig;this.rigSwitchDevice('desktop',rootPassword);r.installed=Object.fromEntries(SLOTS.map(s=>[s,selection[s]]));r.active='desktop';r.revision++;this.rigApply();return {ok:true,message:'Desktop assembled. Previous components remain in inventory.'};
  },
  rigUseLaptop(force=false){if(this.rigBusy()&&!force)return {err:'Stop the primary workload first.'};this.rigSwitchDevice('laptop');this.s.rig.active='laptop';this.s.rig.revision++;this.rigApply();return {ok:true};},
  rigDisassemble(){if(this.s.rig.active!=='laptop')return {err:'Switch to laptop first.'};this.s.rig.installed={};if(this.s.rig.inactive)delete this.s.rig.inactive.desktop;this.s.rig.revision++;return {ok:true,message:'Desktop parts returned to loose inventory.'};},
  rigApply(){const r=this.s.rig;for(const s of ['cpu','gpu','ram'])this.p.hw[s]=r.active==='desktop'?(PARTS[this.rigInstalled(s)?.model]?.tier||0):0;this.homeNet.machines[1].host=r.active==='desktop'?this.p.user+'-desktop':'old-laptop';if(this.s.compute?.devices[this.homeNet.machines[1].lan])this.s.compute.devices[this.homeNet.machines[1].lan].condition=Math.round(this.rigFactor()*RIG.full);},
  rigFactor(slot){
    const r=this.s.rig;if(!r)return 1;if(r.active==='laptop')return condition(r.laptop)/RIG.full;
    const slots=slot?[slot,'board','psu','storage']:SLOTS;
    return Math.min(...slots.map(s=>condition(this.rigInstalled(s)?.condition)/RIG.full));
  },
  rigWear(amount){const r=this.s.rig;if(!r)return;if(r.active==='laptop')r.laptop=condition(r.laptop-amount);else for(const id of Object.values(r.installed)){const p=this.rigPart(id);if(p)p.condition=condition(p.condition-amount);}r.revision++;this.rigApply();},
  rigTick(){const r=this.s.rig,day=Math.floor(this.s.clock.min/DAY);if(day>r.lastWear){const wear=Math.min(3,day-r.lastWear)*RIG.wear;this.rigWear(wear);for(const lan of Object.keys(r.extra||{}))if(this.homeDevice(lan)?.active)this.rigExtraWear(lan,wear);r.lastWear=day;}},
  rigServiceQuote(){const r=this.s.rig;if(r.active==='laptop')return Math.ceil(160*.30*(1-r.laptop/RIG.full));return Object.values(r.installed).reduce((sum,id)=>{const p=this.rigPart(id);return sum+Math.ceil(PARTS[p.model].price*.30*(1-p.condition/RIG.full));},0);},
  rigService(){
    if(this.rigBusy())return {err:'Stop the primary workload first.'};const cost=this.rigServiceQuote();
    if(!cost||this.p.money<cost||!this.spend(cost,'Workstation component servicing'))return {err:'No service needed or insufficient funds.'};
    const r=this.s.rig;if(r.active==='laptop')r.laptop=RIG.full;else for(const id of Object.values(r.installed))this.rigPart(id).condition=RIG.full;
    r.revision++;this.rigApply();return {ok:true,cost};
  },
  rigListings(used){
    const r=this.s.rig,day=Math.floor(this.s.clock.min/DAY);
    const sold=r.day===day?r.sold:[];
    if(!used)return Object.values(PARTS).map(m=>({id:m.id,model:m.id,condition:RIG.full,price:m.price}));
    const rng=new RNG('rebyte:'+this.s.seed+':'+day),people=this.world.sim.order.filter(id=>this.world.sim.people[id]?.accChk),models=rng.shuffle(Object.values(PARTS)),out=[];
    // Always offer a selection of every category; additional listings vary.
    // A guaranteed compatible low-end set, plus rotating higher-tier bargains.
    const budget=['board0','cpu0','ram0DDR3','gpu0','psu0','storage0','case0'].map(id=>PARTS[id]);
    const picks=[...budget,...SLOTS.flatMap(s=>models.filter(m=>m.slot===s).slice(0,3)),...models.slice(0,10)];
    for(const [i,m] of picks.entries()){const id='used'+day+'-'+i;const c=(i<budget.length?rng.int(65,90):rng.int(20,98))*100,seller=rng.pick(people);if(!seller||sold.includes(id))continue;out.push({id,model:m.id,condition:c,price:Math.max(1,Math.ceil(m.price*(.15+.55*c/RIG.full))),seller});}
    return out;
  },
  rigBuy(used,id){
    if(this.s.busted||!this.livingFullInternet())return {err:'Connect first.'};
    if(Object.values(this.s.rig.parts).filter(p=>!this.rigAssigned(p.id)).length>=RIG.inventoryCap)return {err:'Inventory full. Resell unused parts.'};
    const listing=this.rigListings(used).find(x=>x.id===id);if(!listing||this.p.money<listing.price)return {err:'Unavailable or insufficient funds.'};
    const p=listing.seller&&this.world.sim.people[listing.seller],retailer=Object.values(this.world.sim.orgs).find(o=>o.kind==='tech'&&o.accOp),dst=used?p?.accChk:retailer?.accOp||this.s.fin.extWorld;
    if(!dst||!this.tx(this.p.accChk,dst,listing.price,'Hardware: '+PARTS[listing.model].name))return {err:'Seller unavailable.'};
    this.rigAdd(listing.model,listing.condition);if(used){const r=this.s.rig,day=Math.floor(this.s.clock.min/DAY);if(r.day!==day){r.day=day;r.sold=[];}r.sold.push(id);}this.s.rig.revision++;return {ok:true,message:'Component added to Hardware inventory.'};
  },
  rigResale(id){const p=this.rigPart(id);return p?Math.max(0,Math.floor(PARTS[p.model].price*.45*p.condition/RIG.full)):0;},
  rigSell(id){
    const r=this.s.rig,p=this.rigPart(id);if(this.s.busted||!this.livingFullInternet()||!p||this.rigAssigned(id))return {err:'Only uninstalled components may be sold while online.'};
    const amount=this.rigResale(id);if(amount&&!this.earn(amount,'ReByte refurbished component buyback'))return {err:'Buyback unavailable.'};
    delete r.parts[id];r.revision++;return {ok:true,message:'Sold for $'+amount+'.'};
  }
};