// Presentation-only assistance for fictional Prestige OS commands. Never executes commands.
export const TOUCH_MODES=['auto','on','off'];
export function touchEnabled(mode,coarse){return mode==='on'||mode==='auto'&&coarse;}
export function commandArgument(value){
  const s=String(value);
  if(!s||/[\r\n]/.test(s))return null;
  if(!/[\s"']/.test(s))return s;
  if(!s.includes('"'))return '"'+s+'"';
  if(!s.includes("'"))return "'"+s+"'";
  return null;
}
export class GreyClipboard{
  constructor(){this.items=[];this.revision=0;}
  add(value,insert=value){
    if(typeof value!=='string'||!value||value.length>512||typeof insert!=='string'||/[\r\n]/.test(insert))return false;
    this.items=this.items.filter(x=>x.value!==value||x.insert!==insert);
    this.items.unshift({value,insert});this.items.length=Math.min(32,this.items.length);this.revision++;return true;
  }
  remove(item){this.items=this.items.filter(x=>x!==item);this.revision++;}
  clear(){this.items=[];this.revision++;}
}
const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
function button(text,fn,title=text){
  const b=el('button','touch-chip',text);b.type='button';b.title=title;
  b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();fn();});return b;
}
export class TouchAssistant{
  constructor({wrap,term,clipboard,enabled,context,allowed,confirmReplace=()=>window.confirm('Replace the current draft command?')}){
    Object.assign(this,{wrap,term,clipboard,enabled,context,allowed,confirmReplace});
    this.bar=el('div','touch-tools');this.bar.setAttribute('aria-label','Touch command suggestions');
    this.panel=el('div','touch-clipboard');this.panel.setAttribute('aria-label','Prestige OS clipboard');this.panel.hidden=true;
    this.feedback=el('span','touch-feedback');this.feedback.setAttribute('role','status');
    this.controls=el('div','touch-suggestions');this.bar.append(this.controls,this.feedback);
    wrap.insertBefore(this.bar,wrap.querySelector('.keys'));wrap.insertBefore(this.panel,wrap.querySelector('.keys'));
    this.open=false;this.lastKey='';this.lastClip=-1;
    term.onOutput=(line,actions)=>this.decorate(line,actions);
  }
  prepare(command,valid=()=>true){
    if(!this.enabled()||this.term.busy||!valid()||!this.allowed(command))return this.message('Unavailable in this session.');
    if(this.term.input.value.trim()&&this.term.input.value!==command&&!this.confirmReplace())return;
    this.term.input.value=command;this.term.input.setSelectionRange(command.length,command.length);this.term.focus();this.message('Ready — press Enter to run.');
  }
  insert(item){
    if(!this.enabled()||this.term.busy)return this.message('Wait for the current command.');
    const input=this.term.input,start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
    const left=input.value.slice(0,start),right=input.value.slice(end);
    const prefix=left&&!/\s$/.test(left)?' ':'',suffix=right&&!/^\s/.test(right)?' ':'';
    input.value=left+prefix+item.insert+suffix+right;const pos=left.length+prefix.length+item.insert.length+suffix.length;
    this.term.focus();input.setSelectionRange(pos,pos);this.message('Inserted into draft.');
  }
  message(text){this.feedback.textContent=text;}
  decorate(line,actions){
    if(!this.enabled()||!Array.isArray(actions)||!actions.length)return;
    const group=el('span','touch-actions');
    for(const a of actions){
      if(!a||typeof a!=='object')continue;
      const valid=typeof a.valid==='function'?a.valid:()=>true;
      if(a.command)group.append(button(a.label||'Use',()=>this.prepare(a.command,valid),'Prepare '+a.command));
      if(a.copy)group.append(button(a.command?'Clip':(a.label||'Clip'),()=>{
        if(!this.enabled()||this.term.busy||!valid())return this.message('Unavailable in this session.');
        if(this.clipboard.add(a.copy,a.insert??a.copy)){this.message('Saved to Prestige OS clipboard.');this.refresh();}
      },'Save '+a.copy+' to Prestige OS clipboard'));
    }
    if(group.childElementCount)line.append(group);
  }
  refresh(){
    const enabled=this.enabled();this.wrap.classList.toggle('touch-assisted',enabled);
    this.bar.hidden=!enabled;this.panel.hidden=!enabled||!this.open;
    if(!enabled)return;
    const suggestions=this.context().filter(c=>this.allowed(c.command));
    const key=JSON.stringify(suggestions)+'|'+this.clipboard.revision+'|'+this.open+'|'+this.term.busy;
    if(key!==this.lastKey){
      this.lastKey=key;this.controls.replaceChildren();
      for(const a of suggestions)this.controls.append(button(a.label,()=>this.prepare(a.command),'Prepare '+a.command));
      this.controls.append(button('Clipboard'+(this.clipboard.items.length?' ('+this.clipboard.items.length+')':''),()=>{
        this.open=!this.open;this.refresh();
      }));
    }
    if(this.open&&this.lastClip!==this.clipboard.revision){
      this.lastClip=this.clipboard.revision;this.panel.replaceChildren();
      const top=el('div','touch-clip-row');top.append(el('strong','','Prestige OS clipboard'),button('Clear',()=>{this.clipboard.clear();this.refresh();}),button('Close',()=>{this.open=false;this.refresh();}));this.panel.append(top);
      if(!this.clipboard.items.length)this.panel.append(el('div','dim','Tap Clip beside a result to save it here.'));
      for(const item of this.clipboard.items){
        const row=el('div','touch-clip-row');row.append(el('span','touch-value',item.value),button('Insert',()=>this.insert(item)),button('Remove',()=>{this.clipboard.remove(item);this.refresh();}));this.panel.append(row);
      }
    }
  }
}
export function touchSuggestions(session,online){
  if(!session)return [];
  if(session.kind==='file')return ['ls','cd ','cat ','get ','exit'].map(command=>({label:command.trim(),command}));
  if(!session.local)return ['ls','cd ','cat ','explorer','exit'].map(command=>({label:command.trim(),command}));
  return (online?['ifconfig','arp','jobs','ls']:['ls','help','linklab list']).map(command=>({label:command.trim(),command}));
}
