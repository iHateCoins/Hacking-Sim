import { el } from './wm.js';
import { serviceHealth } from './software-state.js';
import { SERVICES } from './data.js';
export function makeSoftwareApp(os,glyph){
 const btn=(label,fn)=>{const b=el('button','btn',label);b.onclick=fn;return b;};
 const card=(title,desc)=>{const c=el('div','card');c.append(el('div','card-title',title),el('div','desc',desc));return c;};
 return {
  id:'software',title:'Software Center',glyph,size:[660,550],
  mount(body){
   body.classList.add('app');this.list=el('div','list cards');this.foot=el('div','foot dim');
   const bar=el('div','toolbar');
   bar.append(btn('Installed',()=>{this.view='installed';this.refresh();}),btn('Available',()=>{this.view='available';this.refresh();}),btn('Services',()=>{this.view='services';this.refresh();}),btn('Versions',()=>{this.view='versions';this.refresh();}));
   body.append(bar,this.list,this.foot);
  },
  refresh(){
   const g=os.g;if(!g)return;
   this.list.textContent='';
   if(this.view==='services'){
    this.list.append(el('div','section','Owned virtual services'));
    const apply=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Updated';if(r.ok){g.save();os.refresh();}else this.refresh();};
    for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
     this.list.append(el('div','section',m.host));
     for(const [name] of Object.entries(SERVICES)){
      const svc=m.services.find(s=>s.name===name),health=svc?serviceHealth(m,svc):null;
      const c=card(name+' | '+(health?.state||'Not running'),svc?'Version '+svc.ver+' · '+health.reason:'Available virtual service');
      c.append(btn(svc?'Stop':'Install & start',()=>apply(()=>g.defenseService(m.lan,name,!svc))));
      if(svc&&health.state==='Unavailable')c.append(btn('Repair',()=>apply(()=>g.defenseRepairService(m.lan,name))));
      this.list.append(c);
     }
    }
   }else if(this.view==='versions'){
    this.list.append(el('div','section','GreyOS release catalogue (read-only)'));
    for(const p of g.softwareVersions())this.list.append(card(p.library,p.versions.join(' · ')));
   }else if(this.view==='available'){
    this.list.append(el('div','section','Software catalog | balance $'+g.p.money.toLocaleString()));
    for(const p of g.softwareCatalog()){
     const c=card(p.name+' | $'+p.price,p.desc);
     const buy=btn(p.installed?'Installed':'Buy',()=>{
      const r=g.buySoftware(p.id);this.foot.textContent=r.err||r.message;
      if(r.ok){g.save();os.refresh();}else this.refresh();
     });
     buy.disabled=p.installed||g.p.money<p.price||!g.livingWorkReady()||g.s.busted;
     c.append(buy);this.list.append(c);
    }
   }else{
    this.list.append(el('div','section','Installed on '+g.homeNet.machines[1].host));
    for(const p of g.softwareInventory()){
     const state=p.state||(p.active?'Running':p.kind==='licensed'?'Licensed':'Installed');
     const c=card(p.name+' | '+state,p.purpose);
     if(p.app&&p.app!=='software')c.append(btn('Open',()=>p.app==='terminal'?os.openTerminal():os.openApp(p.app)));
     this.list.append(c);
    }
   }
  }
 };
}
