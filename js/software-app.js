import {releaseFilter,installDepotFilter} from './commands.js';
import { el } from './wm.js';
import { serviceHealth,stagedService,serviceMode } from './software-state.js';
import { downloadRelease,localReleases } from './software-repository.js';
import { SERVICES } from './data.js';
import {listExecutables} from './program-package.js';
import {communityReleases,publishPlayerUtility,downloadUtility,downloadUtilitySource,sourceExamples,downloadExampleSource} from './software-public.js';
export function makeSoftwareApp(os,glyph){
 const btn=(label,fn)=>{const b=el('button','btn',label);b.onclick=fn;return b;};
 const card=(title,desc)=>{const c=el('div','card');c.append(el('div','card-title',title),el('div','desc',desc));return c;};
 return {
  id:'software',title:'Software Center',glyph,size:[660,550],
  mount(body){
   body.classList.add('app');this.list=el('div','list cards');this.foot=el('div','foot dim');
   const bar=el('div','toolbar');
   bar.append(btn('Installed',()=>{this.view='installed';this.refresh();}),btn('Available',()=>{this.view='available';this.refresh();}),btn('Services',()=>{this.view='services';this.refresh();}),btn('Versions',()=>{this.view='versions';this.refresh();}),btn('Downloads',()=>{this.view='downloads';this.refresh();}),btn('Community',()=>{this.view='community';this.refresh();}),btn('Source examples',()=>{this.view='sources';this.refresh();}));
   body.append(bar,this.list,this.foot);
  },
  refresh(){
   const g=os.g;if(!g)return;
   if(this.communityGame!==g){this.communityGame=g;this.communityKey=null;this.communityDraft={path:'',description:'',open:false};}
   const files=this.view==='community'?listExecutables(g):[];
   const key=this.view==='community'?JSON.stringify([files,(g.s.softwarePublic||[]).map(x=>[x.id,x.revision]),g.p.user]):null;
   if(key!==null&&key===this.communityKey)return;
   this.communityKey=key;this.list.textContent='';
   if(this.view==='sources'){
    this.list.append(el('div','section','Working open-source utilities'));
    for(const e of sourceExamples()){const c=card(e.title,e.description+' · edit and rebuild in MAD Studio');c.append(btn('Save Method source',()=>{const r=downloadExampleSource(g,e.id);this.foot.textContent=r.err||r.message;if(r.ok){g.save();os.refresh();}}));this.list.append(c);}
   }else if(this.view==='community'){
    this.list.append(el('div','section','Free community utilities · civilian account '+g.p.user));
    const selected=el('select','field');selected.setAttribute('aria-label','Executable to publish');
    for(const f of files){const o=el('option','',f.name);o.value=f.path;selected.append(o);}
    if(files.some(f=>f.path===this.communityDraft.path))selected.value=this.communityDraft.path;
    selected.onchange=()=>{this.communityDraft.path=selected.value;};
    const desc=el('input','field');desc.maxLength=240;desc.placeholder='Release description';desc.setAttribute('aria-label','Release description');desc.value=this.communityDraft.description;desc.oninput=()=>{this.communityDraft.description=desc.value;};
    const open=el('input');open.type='checkbox';open.checked=this.communityDraft.open;open.onchange=()=>{this.communityDraft.open=open.checked;};const label=el('label','desc','Include editable Method source (compiled code remains inspectable) ');label.append(open);
    const publish=btn('Publish free release',()=>{if(!selected.value)return;if(!window.confirm('Publish this executable'+(open.checked?' and its editable source':'')+' to the civilian community repository?'))return;const r=publishPlayerUtility(g,selected.value,desc.value,open.checked);this.foot.textContent=r.err||r.message;if(r.ok){this.communityDraft={path:selected.value,description:'',open:false};g.save();this.refresh();}});
    this.list.append(card('Publish application','Rebuild to publish a newer revision. Compatible text utilities appear under Terminal filters.'),selected,desc,label,publish);
    for(const e of communityReleases(g)){
     const c=card(e.title+' · revision '+(e.revision||1),e.author+' · '+(e.source?'Open source':'Executable only')+(e.description?' · '+e.description:''));
     const filter=releaseFilter(g,e);
     if(filter){
      c.append(el('div','desc','Terminal filter · '+e.id+(filter.defaults?' · '+filter.defaults:'')));
      if(filter.problem)c.append(el('div','warn',filter.problem));
      else{
       const name=el('input','field');name.value=filter.suggested;name.maxLength=32;name.setAttribute('aria-label','Command name for '+e.title);
       c.append(name,btn('Install filter',()=>{
        const r=installDepotFilter(g,name.value,e.id);
        this.foot.textContent=r.err||r.message;
        if(r.ok){g.save();this.refresh();}
       }));
      }
     }
     c.append(btn('Download utility',()=>{const r=downloadUtility(g,e.id);this.foot.textContent=r.err||r.message;if(r.ok)g.save();}));
     if(e.source)c.append(btn('Download source',()=>{const r=downloadUtilitySource(g,e.id);this.foot.textContent=r.err||r.message;if(r.ok)g.save();}));
     this.list.append(c);
    }
   }else if(this.view==='services'){
    this.list.append(el('div','section','Installed services'));
    const apply=(fn)=>{const r=fn();this.foot.textContent=r.err||r.message||'Updated';if(r.ok){g.save();os.refresh();}else this.refresh();};
    for(const m of g.homeNet.machines.filter(x=>!x.isRouter)){
     this.list.append(el('div','section',m.host));
     for(const [name] of Object.entries(SERVICES)){
      const svc=m.services.find(s=>s.name===name),staged=svc?null:stagedService(m,name),health=svc?serviceHealth(m,svc):null;
      const c=card(name+' | '+(health?.state||(staged?'Installed · stopped':'Not installed')),svc?'Version '+svc.ver+' · '+health.reason:staged?'Version '+staged.ver:'Available service');
      c.append(btn(svc?'Stop':staged?'Start':'Install & start',()=>apply(()=>g.defenseService(m.lan,name,!svc))));
      if(staged)c.append(btn('Remove package',()=>apply(()=>g.defenseRemoveArchive(m.lan,name))));
      if(svc||staged){const mode=serviceMode(m,name);c.append(btn(mode==='maintenance'?'Resume normal operation':'Maintenance mode',()=>apply(()=>g.defenseConfigureService(m.lan,name,mode==='maintenance'?'ready':'maintenance'))));}
      if(svc&&health.state==='Unavailable')c.append(btn('Repair',()=>apply(()=>g.defenseRepairService(m.lan,name))));
      this.list.append(c);
     }
    }
   }else if(this.view==='versions'){
    this.list.append(el('div','section','Official Prestige OS release catalogue'));
    for(const p of g.softwareVersions()){
     const c=card(p.library,'Choose a version to save to Downloads.');
     for(const n of p.notes||[])c.append(el('div','desc','Day '+Math.floor(n.minute/1440)+' · '+n.kind+' '+n.version+' — '+n.text));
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
