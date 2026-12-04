// V10: synthetic simulation snapshots only. No real account access or model calls.
const hash=s=>{let h=2166136261;for(const c of String(s)){h=Math.imul(h^c.codePointAt(0),16777619);}h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return (h^(h>>>16))>>>0;};
const pick=(a,key)=>a[hash(key)%a.length];
const catalog={
 bank:{fields:['account','password'],names:['bank_notes','personal','accounts','reminder','money','login_notes','reference','important'],labels:['Bank details','Online banking','Bank reference','Money stuff','For later'],keys:['Account','Account number'],values:['Password','PW']},
 work:{fields:['username','password'],names:['work_notes','desk_notes','reference','login','reminder','office','work','setup'],labels:['Work login','Office account','Work reference','Desk notes','For tomorrow'],keys:['Username','User'],values:['Password','PW']},
 personal:{fields:['username','password'],names:['personal','accounts','notes','login','reminder','reference','misc','important'],labels:['Personal login','Account notes','My login','Reference','For later'],keys:['Username','User'],values:['Password','PW']}
};
// All facts are snapshots; never reinterpret or normalize their values.
export const documentFacts=Object.freeze({account:'SIM-80429163',username:'sim-resident',password:'SimOnly-42',item:'Used keyboard',total:'$24.50',shift:'Tuesday 09:00–17:00',location:'North workshop',name:'Daniel',phone:'SIM-555-0142'});
catalog.receipt={fields:['item','total'],names:['receipt','shopping','expenses','purchase','records','budget','orders','misc'],labels:['Purchase record','Shopping notes','Expenses','Receipt','For my budget'],keys:['Item','Purchase'],values:['Total','Paid']};
catalog.schedule={fields:['shift','location'],names:['schedule','work_week','calendar','week','notes','shift','planner','reminder'],labels:['Work schedule','This week','Shift note','Calendar','Work reminder'],keys:['Shift','Time'],values:['Location','Site']};
catalog.contact={fields:['name','phone'],names:['contacts','phone','directory','notes','address_book','reference','personal','people'],labels:['Contact notes','Phone book','Contact','For later','People'],keys:['Name','Contact'],values:['Phone','Number']};
export const documentTypes=Object.freeze(Object.keys(catalog));
const styles={
 organized:['Keep this with my records.','Reference copy.','For my own reference.','File with the other notes.','Reference information below.','Keep a copy here.','Personal record.','For easy reference.'],
 casual:['Leaving this here for now.','Need to tidy these notes.','Just a note to myself.','Keeping this handy.','Anyway, here it is.','Leaving a copy here.','Might need this later.','A quick note.'],
 forgetful:['So I don’t forget.','I should remember this.','Putting it here for later.','Need to keep track of this.','Better write it down.','Hope I remember where this is.','Leaving myself a reminder.','Note for future me.']
};
export function renderDocument({seed,id,type,facts,style='casual',store=true}){
 if(!store)return null;
 const spec=catalog[type];if(!spec||!Object.hasOwn(catalog,type))throw Error('Unknown document type');
 if(seed==null||id==null)throw Error('Seed and document ID required');
 const [a,b]=spec.fields.map(k=>{const v=facts?.[k];if(typeof v!=='string'||!v.trim()||/[\r\n]/.test(v))throw Error('Missing or invalid simulated fact: '+k);return v;});
 const key=JSON.stringify([seed,id,type]),choose=(options,part)=>pick(options,key+':'+part);
 const heading=choose(spec.labels,'heading'),ka=choose(spec.keys,'key'),kb=choose(spec.values,'value'),tail=choose(Object.hasOwn(styles,style)?styles[style]:styles.casual,'flavor');
 const body=choose([ka+': '+a+'\n'+kb+': '+b,ka+' = '+a+'\n'+kb+' = '+b,ka+' '+a+'\n'+kb+' '+b,'- '+ka+': '+a+'\n- '+kb+': '+b,ka+': '+a+' | '+kb+': '+b,kb+': '+b+'\n'+ka+': '+a],'layout');
 const text=choose([heading+'\n\n'+body+'\n\n'+tail,tail+'\n\n'+heading+'\n'+body,heading+'\n'+body,body+'\n\n'+tail],'structure');
 return {id,type,filename:choose(spec.names,'filename')+'.txt',text};
}
// Hybrid assembly: factual section is rendered independently of model prose.
export function assembleDocument(doc,reviewedProse=''){
 if(!doc)return null;
 // Credentials are wholly procedural. Other records may append reviewed non-authoritative prose.
 if(['bank','work','personal'].includes(doc.type))return {...doc};
 const note=String(reviewedProse).trim();
 return {...doc,text:doc.text+(note?'\n\nPersonal note:\n'+note:'')};
}
export const voiceSystem='Write as the resident, in first person. Express feelings and opinions naturally. Keep supplied events true. Do not invent actions or outcomes. Output only the message.';
export function voiceTask(c){
 const tasks={'Private journal':'Private diary; reflect on my own life.','Private email':'Personal email to another person; my news is mine.','Public Consensus post':'Public post about my own news.','Public Consensus comment':'Reply to the other person’s public post; do not claim their news as mine.','Personal planner note':'My intended next step, not a completed action.'};
 return tasks[c.channel]||'Write in my own voice.';
}
export function documentProbe(){
 const start=performance.now(),unique=new Set(),byType={};let checked=0;
 for(const type of documentTypes){const variants=new Set();for(let i=0;i<1000;i++){
  const facts=documentFacts;
  const input={seed:42,id:i,type,facts,style:Object.keys(styles)[i%3]};
  const doc=renderDocument(input);
  if(JSON.stringify(doc)!==JSON.stringify(renderDocument(input))||!catalog[type].fields.every(k=>doc.text.includes(facts[k])))throw Error('Document invariant failed');
  if(renderDocument({...input,store:false})!==null)throw Error('Storage policy failed');
  const assembled=assembleDocument(doc,'My note.');
  if(!assembled.text.startsWith(doc.text))throw Error('Assembly invariant failed');
  if(['bank','work','personal'].includes(type)&&assembled.text!==doc.text)throw Error('Credential document must be procedural only');
  const key=doc.filename+':'+doc.text;variants.add(key);unique.add(type+':'+key);checked++;
 }byType[type]=variants.size;}
 return {checked,unique:unique.size,byType,elapsedMs:performance.now()-start,modelCalls:0};
}
