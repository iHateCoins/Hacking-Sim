import { el } from './wm.js';
import { serviceHealth,stagedService,serviceMode } from './software-state.js';
import { downloadRelease,localReleases } from './software-repository.js';
import { SERVICES } from './data.js';
export function makeSoftwareApp(os,glyph){
 const btn=(label,fn)=>{const b=el('button','btn',label);b.onclick=fn;return b;};
 const card=(title,desc)=>{const c=el('div','card');c.append(el('div','card-title',title),el('div','desc',desc));return c;};
 return {
  id:'software',title:'Software Center',glyph,size:[660,550],
  mount(body){
   body.classList.add('app');this.list=el('div','list cards');this.foot=el('div','foot dim');
   const bar=el('div','toolbar');
   bar.append(btn('Installed',()=>{this.view='installed';this.refresh();}),btn('Available',()=>{this.view='available';this.refresh();}),btn('Services',()=>{this.view='services';this.refresh();}),btn('Versions',()=>{this.view='versions';this.refresh();}),btn('Downloads',()=>{this.view='downloads';this.refresh();}));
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
      const svc=m.services.find(s=>s.name===name),staged=svc?null:stagedService(m,name),health=svc?serviceHealth(m,svc):null;
      const c=card(name+' | '+(health?.state||(staged?'Installed · stopped':'Not installed')),svc?'Version '+svc.ver+' · '+health.reason:staged?'Version '+staged.ver:'Available virtual service');
      c.append(btn(svc?'Stop':staged?'Start':'Install & start',()=>apply(()=>g.defenseService(m.lan,name,!svc))));
      if(staged)c.append(btn('Remove package',()=>apply(()=>g.defenseRemoveArchive(m.lan,name))));
      if(svc||staged){const mode=serviceMode(m,name);c.append(btn(mode==='maintenance'?'Resume normal operation':'Maintenance mode',()=>apply(()=>g.defenseConfigureService(m.lan,name,mode==='maintenance'?'ready':'maintenance'))));}
      if(svc&&health.state==='Unavailable')c.append(btn('Repair',()=>apply(()=>g.defenseRepairService(m.lan,name))));
      this.list.append(c);
     }
    }
   }else if(this.view==='versions'){
    this.list.append(el('div','section','Official GreyOS release catalogue'));
    for(const p of g.softwareVersions()){
     const c=card(p.library,'Choose a version to save to virtual Downloads.');
     const select=el('select','field');
     for(const v of p.versions.slice().reverse()){const opt=el('option','',v);opt.value=v;select.append(opt);}
     c.append(select,btn('Download',()=>{const r=downloadRelease(g,p.name,select.value);this.foot.textContent=r.err||r.message;if(r.ok)g.save();}));
     this.list.append(c);
    }
   }else if(this.view==='downloads'){
    this.list.append(el('div','section','Validated packages in ~/Downloads'));
    const releases=localReleases(g);
    if(!releases.length)this.list.append(el('div','desc','No valid downloaded packages. Visit Versions or the official repository.'));
    for(const r of releases){
     const c=card(r.filename,r.library+' · '+r.version+' · inert archive');
     const select=el('select','field');
     for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){const opt=el('option','',m.host);opt.value=m.lan;select.append(opt);}
     c.append(select,btn('Install (stopped)',()=>{const result=g.defenseInstallArchive(select.value,r.path);this.foot.textContent=result.err||result.message;if(result.ok){g.save();os.refresh();}}));
     this.list.append(c);
    }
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
