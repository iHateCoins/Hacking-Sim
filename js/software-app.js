import { el } from './wm.js';
export function makeSoftwareApp(os,glyph){
 const btn=(label,fn)=>{const b=el('button','btn',label);b.onclick=fn;return b;};
 const card=(title,desc)=>{const c=el('div','card');c.append(el('div','card-title',title),el('div','desc',desc));return c;};
 return {
  id:'software',title:'Software Center',glyph,size:[660,550],
  mount(body){
   body.classList.add('app');this.list=el('div','list cards');this.foot=el('div','foot dim');
   const bar=el('div','toolbar');
   bar.append(btn('Installed',()=>{this.available=false;this.refresh();}),btn('Available',()=>{this.available=true;this.refresh();}));
   body.append(bar,this.list,this.foot);
  },
  refresh(){
   const g=os.g;if(!g)return;
   this.list.textContent='';
   if(this.available){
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
     const state=p.active?'Running':p.kind==='licensed'?'Licensed':'Installed';
     const c=card(p.name+' | '+state,p.purpose);
     if(p.app&&p.app!=='software')c.append(btn('Open',()=>p.app==='terminal'?os.openTerminal():os.openApp(p.app)));
     this.list.append(c);
    }
   }
  }
 };
}
