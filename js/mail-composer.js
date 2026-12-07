// Shared compose view for native Mail and the simulated browser. No world
// lookups for hidden event eligibility; choices are generic intent schema fields.
import {MAIL_INTENTS,attachmentPaths,composeBody} from './structured-mail.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opts=(values,selected)=>values.map(v=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(v)+'</option>').join('');
export function composeMarkup(g,d={}){
 const intent=Object.hasOwn(MAIL_INTENTS,d.intent)?d.intent:'general';
 const purposes=Object.entries(MAIL_INTENTS).map(([id,s])=>'<option value="'+esc(id)+'"'+(id===intent?' selected':'')+'>'+esc(s.label)+'</option>').join('');
 const fields=new Map();
 for(const [id,s] of Object.entries(MAIL_INTENTS))for(const f of s.fields){
  if(!fields.has(f.key))fields.set(f.key,{...f,intents:[]});
  fields.get(f.key).intents.push(id);
 }
 const controls=[...fields.values()].map(f=>{
  const value=d[f.key]||'',label=esc(f.label),name=esc(f.key),show=f.intents.includes(intent);
  const attrs=' name="'+name+'" aria-label="'+label+'"';
  const control=f.kind==='select'?'<select'+attrs+'><option value="">Select...</option>'+opts(f.options,value)+'</select>':f.kind==='textarea'?'<textarea'+attrs+' rows="3" maxlength="2048">'+esc(value)+'</textarea>':'<input'+attrs+' maxlength="'+(f.key==='subj'?80:160)+'" value="'+esc(value)+'" autocomplete="off">';
  return '<label class="mail-field" data-mail-intents="'+f.intents.join(' ')+'"'+(show?'':' style="display:none"')+'>'+label+control+'</label>';
 }).join('');
 const paths=attachmentPaths(g);
 return '<label class="mail-field">To<input name="to" aria-label="To" maxlength="160" autocomplete="off" value="'+esc(d.to||'')+'"></label>'+
 '<label class="mail-field">Subject type<select name="intent" aria-label="Subject type">'+purposes+'</select></label>'+controls+
 '<label class="mail-field"><span data-mail-body-label>'+(intent==='general'?'Message':'Additional comments (optional)')+'</span><textarea name="body" aria-label="Message" rows="5" maxlength="2000">'+esc(d.body||'')+'</textarea></label>'+
 '<div data-mail-attachments'+(MAIL_INTENTS[intent].attachments?'':' style="display:none"')+'><label class="mail-field">Attach a virtual file<select aria-label="Attach a virtual file" data-mail-picker><option value="">Choose a local file...</option>'+opts(paths,'')+'</select></label>'+
 '<label class="mail-field">Attachment paths (one per line)<textarea name="attachments" aria-label="Attachment paths" rows="3" maxlength="2048">'+esc(d.attachments||'')+'</textarea></label><p class="dim">Up to six local files. A copy is sent, not a link to the original.</p></div>'+
 '<div data-mail-preview class="msg" style="white-space:pre-wrap;display:none"></div><p data-mail-guidance class="dim"'+(intent==='general'?' style="display:none"':'')+'>Structured requests are evaluated by the recipient after 1–2 game hours, or at the next business opening. Use exact event references and attach supporting records. Comments do not determine the outcome.</p>';
}
export function syncCompose(form){
 const intent=form.querySelector('[name=intent]')?.value||'general',spec=MAIL_INTENTS[intent]||MAIL_INTENTS.general;
 for(const group of form.querySelectorAll('[data-mail-intents]')){
  const visible=group.dataset.mailIntents.split(' ').includes(intent);
  group.style.display=visible?'':'none';
  for(const input of group.querySelectorAll('input,select,textarea'))input.disabled=!visible;
 }
 const mode=form.querySelector('[name=mode]')?.value,conclusion=form.querySelector('[name=conclusion]');
 if(intent==='contract.submit'&&conclusion&&mode!=='final findings'){conclusion.disabled=true;conclusion.closest('[data-mail-intents]').style.display='none';}
 const group=form.querySelector('[data-mail-attachments]');
 if(group){group.style.display=spec.attachments?'':'none';for(const input of group.querySelectorAll('input,select,textarea'))input.disabled=!spec.attachments;}
 const label=form.querySelector('[data-mail-body-label]');if(label)label.textContent=intent==='general'?'Message':'Additional comments (optional)';
 const preview=form.querySelector('[data-mail-preview]');if(preview){preview.style.display=intent==='general'?'none':'';const data=composeValues(form);preview.textContent='Message preview: '+composeBody(intent,{...data,event:data.event||'[event]',contract:data.contract||'[contract]',conclusion:data.conclusion||'[conclusion]',mode:data.mode||'[submission type]'},data.body||'');}
 const guidance=form.querySelector('[data-mail-guidance]');if(guidance)guidance.style.display=intent==='general'?'none':'';
}
export function composeChange(form,target){
 if(target.matches('[data-mail-picker]')&&target.value){
  const area=form.querySelector('[name=attachments]'),rows=area.value.split(/\r?\n/).filter(Boolean);
  if(!rows.includes(target.value)&&rows.length<6){rows.push(target.value);area.value=rows.join('\n');}
  target.value='';
 }
 syncCompose(form);
}
export function composeValues(form){
 return Object.fromEntries([...form.querySelectorAll('input,select,textarea')].filter(e=>e.name&&!e.disabled).map(e=>[e.name,e.value]));
}
