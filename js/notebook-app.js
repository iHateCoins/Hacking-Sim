// Manual, local notes. No automatic private-data discovery or hidden progress bar.
import {el} from './wm.js';
import {notebook,createNote,editNote,deleteNote,noteReport} from './notebook.js';
import {submitIndependentReport,discoveredReports} from './investigations.js';
import {fmt} from './clock.js';
const button=(text,fn)=>{const b=el('button','btn',text);b.type='button';b.onclick=fn;return b;};
export function makeNotebook(os,glyph){
 return {id:'notebook',title:'Investigator’s Notebook',glyph,size:[690,570],resourceKind:'notebook',
  mount(body){
   body.classList.add('app');this.selected=null;this.dirty=false;this.profile=os.g;
   this.bar=el('div','toolbar');this.list=el('div','list cards');this.foot=el('div','foot dim');
   body.append(this.bar,this.list,this.foot);
   this.bar.append(button('New investigation',()=>{if(!this.commit())return;const r=createNote(os.g,'Untitled investigation');if(!r.ok){this.foot.textContent=r.err;return;}this.selected=r.item.id;os.g.save();this.render();}),button('My investigations',()=>{if(this.commit()){this.selected=null;this.render();}}));
  },
  refresh(){if(this.profile!==os.g){this.profile=os.g;this.selected=null;this.dirty=false;this.rendered=false;}if(!this.dirty&&!this.rendered)this.render();},
  onOpen(){if(!this.dirty)this.render();},
  canClose(){return this.commit();},
  commit(){
   if(!this.dirty)return true;
   const fields=Object.fromEntries(Object.entries(this.fields||{}).map(([key,input])=>[key,input.value]));
   if(!fields.title?.trim()){this.foot.textContent='A title is required.';return false;}
   const r=editNote(os.g,this.selected,fields);
   if(!r.ok){this.foot.textContent=r.err;return false;}
   this.dirty=false;os.g.save();return true;
  },
  render(){
   if(!os.g||!this.list)return;
   this.rendered=true;this.list.textContent='';this.fields={};this.dirty=false;
   const g=os.g,n=notebook(g).cases.find(x=>x.id===this.selected);
   if(!n){
    this.selected=null;this.list.append(el('div','dim','Your own notes, records and hypotheses. No private information is discovered automatically.'));
    for(const item of notebook(g).cases){
     const card=el('div','card');card.append(el('div','card-title',item.title),el('div','dim',fmt(item.updated).date),button('Open',()=>{this.selected=item.id;this.render();}));this.list.append(card);
    }
    const leads=el('div','card');leads.append(el('div','card-title','Visited public reports'));
    const seen=discoveredReports(g);
    if(!seen.length)leads.append(el('div','dim','No public reports visited yet. Read The Dispatch.'));
    for(const item of seen){leads.append(el('div','desc',item.id+' · '+item.text),button('Start notes for '+item.id,()=>{const r=createNote(g,item.id+' — investigation');if(!r.ok){this.foot.textContent=r.err;return;}editNote(g,r.item.id,{event:item.id,notes:item.text});this.selected=r.item.id;g.save();this.render();}));}
    this.list.append(leads);return;
   }
   const card=el('div','card');
   const field=(key,label,max,tag='input')=>{const wrap=el('label','mail-field',label),input=el(tag,'field');input.value=n[key];input.maxLength=max;input.setAttribute('aria-label',label);input.oninput=()=>{this.dirty=true;};if(tag==='textarea')input.rows=key==='notes'?6:3;wrap.append(input);card.append(wrap);this.fields[key]=input;};
   field('title','Investigation title',80);field('event','Public event reference',40);field('recipient','Intended client email',160);
   field('records','Evidence: one local file path or visited event reference per line',1500,'textarea');
   field('notes','My notes and hypotheses (not sent)',4000,'textarea');field('conclusion','Conclusion',80);
   card.append(el('div','dim','Report conclusions include documented response, cash recovery, capital received, missed payment recorded, or inconclusive. Your notes remain private. An inconclusive settlement pays less and closes the event.'));
   const actions=el('div','actions');
   actions.append(button('Save notes',()=>{if(this.commit())this.foot.textContent='Saved.';}),button('Offer findings',()=>{
    if(!this.commit())return;const current=notebook(g).cases.find(x=>x.id===this.selected);if(!current)return;
    if(current.conclusion.toLowerCase()==='inconclusive'&&!confirm('Offer limited findings? A successful partial settlement closes this event.'))return;
    const r=submitIndependentReport(g,noteReport(current));this.foot.textContent=r.err||r.message;g.save();
   }),button('Delete',()=>{if(confirm('Delete this notebook entry?')&&deleteNote(g,n.id)){g.save();this.selected=null;this.render();}}));
   card.append(actions);this.list.append(card);
  }
 };
}
