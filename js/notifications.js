import {dateOf,EPOCH} from './clock.js';
// Player-visible notice projection. Existing mail remains the durable source;
// no hidden NPC information, duplicate stored inbox or simulation side effects.
const criticalSubjects=new Set(['Security incident','Service disconnected','Evicted','Lease nonrenewal notice','Subscription suspended','Formal case review','Mortgage overdue']);
const importantSenders=new Set(['Prestige OS Security','Civic Office','Electric utility','Rental office','Prestige OS Network','Mortgage servicing']);
export function noticeLevel(mail){
 if(criticalSubjects.has(mail.subject)&&importantSenders.has(mail.from))return 'critical';
 if(mail.from==='Civic Office'||importantSenders.has(mail.from))return 'important';
 return 'info';
}
export function noticeRows(g){
 const grouped=new Map();
 for(const m of g.s.mail||[]){
  const level=noticeLevel(m),key=JSON.stringify([level,m.from,m.subject,m.body]);
  let row=grouped.get(key);
  if(!row){row={id:m.id,ids:[],level,from:m.from,title:m.subject,body:m.body,count:0,unread:0};grouped.set(key,row);}
  row.ids.push(m.id);row.count++;if(!m.read)row.unread++;
 }
 return [...grouped.values()].sort((a,b)=>({critical:0,important:1,info:2}[a.level]-{critical:0,important:1,info:2}[b.level]));
}
export function acknowledgeNotice(g,id){
 const row=noticeRows(g).find(x=>x.id===id);if(!row)return false;
 for(const m of g.s.mail||[])if(row.ids.includes(m.id))m.read=true;return true;
}
export function noticesMuted(g){return g.s.uiNotices?.muted===true;}
export function setNoticesMuted(g,value){g.s.uiNotices={muted:!!value};}
// Runtime only: present a new informational notice briefly; never replay old
// history at login. Critical unread notices remain visible until acknowledged.
export class NoticePresenter{
 constructor(g,now=0){this.seen=new Set((g.s.mail||[]).map(x=>x.id));this.current=null;this.until=now;this.key=null;this.rows=[];}
 update(g,now){
  const key=(g.s.mail||[]).map(m=>m.id+':'+Number(!!m.read)).join('|');
  if(key!==this.key){this.key=key;this.rows=noticeRows(g);}
  const rows=this.rows,freshCritical=rows.some(r=>r.level==='critical'&&r.unread&&r.ids.some(id=>!this.seen.has(id))),fresh=rows.find(r=>r.level!=='critical'&&r.unread&&r.ids.some(id=>!this.seen.has(id)));
  this.seen=new Set((g.s.mail||[]).map(x=>x.id));
  if(noticesMuted(g)){this.current=null;this.until=now;}
  else if(fresh){this.current=fresh;this.until=now+5000;}
  else if(now>=this.until||this.current&&!rows.some(r=>r.id===this.current.id&&r.unread))this.current=null;
  return {critical:rows.filter(r=>r.level==='critical'&&r.unread),transient:this.current,history:rows,freshCritical};
 }
}


// Runtime-only inbox notification. A login never replays old mail; reading or
// dismissing a toast never deletes or mutates the underlying message.
export class MailToastPresenter {
 constructor(g){this.seen=new Set(g.p.mail||[]);this.current=null;this.until=0;this.revision=0;}
 dismiss(){if(this.current){this.current=null;this.revision++;}}
 update(g,now,muted=false){
  const rows=g.p.mail||[],fresh=rows.filter(m=>!m.read&&!this.seen.has(m)).at(-1);
  this.seen=new Set(rows);
  if(muted){this.dismiss();return {message:null,fresh:false};}
  if(fresh){this.current=fresh;this.until=now+6500;this.revision++;}
  else if(this.current&&(now>=this.until||this.current.read||!rows.includes(this.current)))this.dismiss();
  return {message:this.current,fresh:!!fresh};
 }
}
export const SOUND_KEY='prestige.sound.v1';
export const DEFAULT_SOUND=Object.freeze({volume:30,muted:false,startup:true,mail:true,warning:true});
export function normalizeSound(value){
 const v=value&&typeof value==='object'?value:{};
 return {volume:Number.isFinite(v.volume)?Math.round(Math.min(100,Math.max(0,v.volume))):30,muted:v.muted===true,startup:v.startup!==false,mail:v.mail!==false,warning:v.warning!==false};
}
export function readSound(storage){try{return normalizeSound(JSON.parse(storage.getItem(SOUND_KEY)));}catch{return {...DEFAULT_SOUND};}}
export function writeSound(storage,value){try{storage.setItem(SOUND_KEY,JSON.stringify(normalizeSound(value)));return true;}catch{return false;}}
export function soundEnabled(s,kind){return ['startup','mail','warning'].includes(kind)&&!s.muted&&s.volume>0&&s[kind]===true;}


// A single player-facing inbox, backed by both original message collections.
// Keep original object identity so reading a message also acknowledges alerts.
export function inboxMessages(g){
 const now=g.s?.clock?.min??0,year=dateOf(now).getUTCFullYear(),months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 const minute=m=>{
  if(Number.isFinite(m.t))return m.t;
  const a=String(m.t||'').match(/^\w{3} (\w{3}) (\d{1,2}) (\d{2}):(\d{2})$/);
  if(!a||!months.includes(a[1]))return -Infinity;
  let value=(Date.UTC(year,months.indexOf(a[1]),+a[2],+a[3],+a[4])-EPOCH)/60000;
  if(value>now)value=(Date.UTC(year-1,months.indexOf(a[1]),+a[2],+a[3],+a[4])-EPOCH)/60000;
  return value;
 };
 return [...(g.s?.mail||[]),...(g.p?.mail||[]).slice().reverse()].map(m=>({m,t:minute(m)})).sort((a,b)=>b.t-a.t).map(x=>x.m);
}
