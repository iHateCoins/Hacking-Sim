// Public notices and a live view of ReByte inventory. No parallel payment system.
import { DAY } from './clock.js';
import { PARTS } from './rig.js';
export const CLASSIFIED_HOST='localpost.net';
export const CATEGORIES=Object.freeze({wanted:'Wanted',services:'Services & help',community:'Community',hardware:'Used computers & parts'});
const MAX_NOTICES=100;
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const trait=(p,k)=>Number.isFinite(p.persona?.[k])?Math.max(0,Math.min(1,p.persona[k])):.5;
const dayOf=g=>Math.floor(g.clock.min/DAY);
export function initClassifieds(g){
  if(!g.s.classifieds)g.s.classifieds={day:-1,nextId:1,notices:[],postDay:-1,postCount:0};
}
function add(g,author,category,title,body,orgId=null){
  const s=g.s.classifieds,day=dayOf(g);
  const item={id:'ad'+s.nextId++,author,category,title,body,minute:g.clock.min,expires:day+7,orgId};
  s.notices.unshift(item);
  if(s.notices.length>MAX_NOTICES)s.notices.length=MAX_NOTICES;
  return item;
}
export function classifiedStep(g){
  initClassifieds(g);
  const s=g.s.classifieds,day=dayOf(g);
  if(s.day>=day)return;
  s.day=day;
  s.notices=s.notices.filter(n=>n.expires>day);
  const sim=g.world.sim;
  const candidates=sim.order.map(id=>sim.people[id]).filter(p=>p?.email&&p.full);
  const used=new Set();
  const pick=(key,pool)=>pool[hash(g.s.seed+'|localpost|'+day+'|'+key)%pool.length];
  for(let i=0;i<4;i++){
    const pool=candidates.filter(p=>!used.has(p.id)&&!s.notices.some(n=>n.author===p.id));
    if(!pool.length)break;
    const p=pick('author'+i,pool);used.add(p.id);
    const o=sim.orgs[p.employer];
    const options=[
      ['wanted','Looking for affordable computer parts','Looking for recommendations on good-value used computer parts. Please get in touch if you know a reliable source.'],
      ['community','Local recommendations','Interested in recommendations for useful local services and community resources.'],
      ['services','Help choosing desktop software','Looking for advice on useful applications for everyday computer work.']
    ];
    if(o?.domain)options.push(['services','Local services: '+o.name,'For information about our services, please visit the business website or contact me.',o.id]);
    if(trait(p,'frugality')>.6)options.push(['wanted','Budget equipment advice','Looking for advice on keeping older computers useful without spending too much.']);
    const [category,title,body,orgId]=pick('topic'+p.id,options);
    add(g,p.id,category,clean(title,80),body,orgId);
  }
}
export function classifiedListings(g){
  const day=dayOf(g),sim=g.world.sim;
  const notices=(g.s.classifieds?.notices||[]).filter(n=>n.expires>day&&(n.author==='self'||sim.people[n.author]?.email)&&(!n.orgId||sim.orgs[n.orgId]));
  // Listing generation and sold-state remain owned by the existing hardware marketplace.
  const hardware=g.rigListings(true).filter(l=>PARTS[l.model]&&sim.people[l.seller]).map(l=>({
    id:l.id,author:l.seller,category:'hardware',title:PARTS[l.model].name,body:'Used component listed through ReByte.',price:l.price,condition:l.condition,minute:day*DAY,expires:day+1,hardware:true
  }));
  return [...notices,...hardware];
}
export function classifiedAction(g,action,f={}){
  if(g.s.busted||!g.livingOnline())return {err:'Connect first.'};
  initClassifieds(g);
  const s=g.s.classifieds,day=dayOf(g);
  if(action==='buy'){
    const l=classifiedListings(g).find(n=>n.hardware&&n.id===f.id);
    if(!l)return {err:'Listing is no longer available.'};
    const result=g.rigBuy(true,l.id);
    return result.ok?{ok:true,path:'/category/hardware',message:result.message}:result;
  }
  if(action==='withdraw'){
    const i=s.notices.findIndex(n=>n.id===f.id&&n.author==='self');
    if(i<0)return {err:'Your listing was not found.'};
    s.notices.splice(i,1);return {ok:true,path:'/mine',message:'Listing withdrawn.'};
  }
  if(action!=='post')return {err:'Unknown action.'};
  if(!g.p.email)return {err:'A public email account is required.'};
  const title=clean(f.title,80),body=clean(f.body,600),category=f.category;
  // Player notices are nontransactional requests; no unbacked stock or promised services.
  if(!['wanted','community'].includes(category)||!title||!body)return {err:'Choose a category and enter a title and message.'};
  if(s.postDay!==day){s.postDay=day;s.postCount=0;}
  if(s.postCount>=3||s.notices.filter(n=>n.author==='self'&&n.expires>day).length>=8)return {err:'Posting limit reached.'};
  const n=add(g,'self',category,title,body);s.postCount++;
  return {ok:true,path:'/listing/'+n.id,message:'Listing published.'};
}

export function classifiedPurposeNotice(g,p,kind){
 initClassifieds(g);const s=g.s.classifieds,day=dayOf(g);
 if(!p.email||!['upgradeRam','upgradeCondition'].includes(kind)||s.notices.some(n=>n.author===p.id&&n.expires>day))return false;
 const memory=kind==='upgradeRam';
 add(g,p.id,'wanted',memory?'Computer memory recommendations':'Computer servicing recommendations',memory?'Looking for recommendations on reliable computer memory.':'Looking for recommendations on reliable local computer servicing.');
 return true;
}
