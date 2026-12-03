// OpenPages: resident-authored public websites and journals.
import { DAY } from './clock.js';
export const BLOG_HOST='openpages.net';
const LIMIT=120, NPC_ENTRIES=12, PLAYER_ENTRIES=24;
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const trait=(p,k)=>Number.isFinite(p.persona?.[k])?Math.max(0,Math.min(1,p.persona[k])):.5;
const own=(o,k)=>Object.hasOwn(o,k);
const dayOf=g=>Math.floor(g.clock.min/DAY);
export function initBlogs(g){
  if(!g.s.blogs)g.s.blogs={day:-1,nextId:1,sites:{},postDay:-1,postCount:0};
}
export function blogSite(g,id){
  const sites=g.s.blogs?.sites;
  if(!sites||!own(sites,id))return null;
  const p=id==='self'?null:g.world.sim.people[id];
  if(id!=='self'&&!p)return null;
  return {...sites[id],id,name:id==='self'?g.p.user:p.full};
}
export function blogSites(g){
  return Object.keys(g.s.blogs?.sites||{}).map(id=>blogSite(g,id)).filter(Boolean);
}
const themes={
  technology:{title:'Notes on computers',about:'Personal notes on hardware, useful software and everyday computing.',entries:[
    ['Keeping older hardware useful','I think a well-chosen upgrade can be more useful than replacing an entire computer. Memory, reliability and the work you actually need to do are worth considering.'],
    ['A useful application','I prefer small applications that solve a specific problem. A checklist or a dashboard can be valuable if it makes routine work easier.'],
    ['A connected desktop','Reliable connectivity matters more to me than theoretical speed. It is worth thinking about how several applications share the same connection.']
  ]},
  community:{title:'Around town',about:'A personal collection of local observations and public resources.',entries:[
    ['Finding local information','The public directory and local discussion boards are useful starting points when looking for services. I like checking the original source rather than relying on a rumor.'],
    ['Keeping in touch','A short update can help people discover shared interests. Longer notes are useful when an idea deserves more explanation.'],
    ['Local businesses','I am interested in the range of services available in town. A current business website is a better starting point than an old listing.']
  ]},
  practical:{title:'Everyday notes',about:'Thoughts about practical purchases, everyday tools and getting more out of what we have.',entries:[
    ['Comparing equipment','I would compare the total cost and condition before choosing a used computer component. A low price is only useful if the part meets the actual need.'],
    ['Making a routine simpler','A small planner or a well-organized folder can make recurring tasks easier. I would rather maintain a simple system than a complicated one.'],
    ['A sensible budget','I like to distinguish necessary purchases from nice-to-have upgrades. It is worth looking at recurring expenses as well as the initial cost.']
  ]}
};
function create(g,id,title,about,theme){
  const site={title,about,theme,created:g.clock.min,entries:[]};
  g.s.blogs.sites[id]=site;return site;
}
function entry(g,site,title,body,extra={}){
  const e={id:g.s.blogs.nextId++,title,body,minute:g.clock.min,...extra};
  site.entries.unshift(e);return e;
}
export function blogStep(g){
  initBlogs(g);
  const s=g.s.blogs,day=dayOf(g);
  if(s.day>=day)return;
  const first=s.day<0;s.day=day;
  const sim=g.world.sim,people=sim.order.map(id=>sim.people[id]).filter(p=>p?.full);
  const h=key=>hash(g.s.seed+'|openpages|'+day+'|'+key);
  const choose=(p)=>sim.orgs[p.employer]?.kind==='tech'?'technology':trait(p,'frugality')>.6?'practical':'community';
  const eligible=people.filter(p=>!own(s.sites,p.id)).sort((a,b)=>hash(g.s.seed+'|blog-rank|'+a.id)-hash(g.s.seed+'|blog-rank|'+b.id));
  let count=Object.keys(s.sites).filter(k=>k!=='self').length;
  for(const p of eligible){
    if(count>=LIMIT)break;
    const chance=first ? .08+.12*trait(p,'sociability') : .002*trait(p,'sociability');
    if(h('join-'+p.id)/4294967296>=chance)continue;
    const theme=choose(p),t=themes[theme],site=create(g,p.id,t.title+' — '+p.full,t.about,theme);
    const item=t.entries[h('first-'+p.id)%t.entries.length];
    entry(g,site,item[0],item[1]);count++;
  }
  const authors=Object.keys(s.sites).filter(id=>id!=='self'&&sim.people[id]&&s.sites[id].created<g.clock.min);
  // Bounded autonomous publication independent of the browser.
  for(let i=0,n=Math.min(5,authors.length);i<n;i++){
    const id=authors.splice(h('author-'+i)%authors.length,1)[0],site=s.sites[id];
    if(site.entries[0]?.minute>=g.clock.min-2*DAY)continue;
    const p=sim.people[id],o=sim.orgs[p.employer],theme=themes[site.theme]||themes.community;
    const events=(g.s.events||[]).filter(e=>e.pub===true&&typeof e.text==='string'&&e.m>=Math.max(0,(day-1)*DAY)&&e.m<=g.clock.min&&['business','labor','finance','crypto'].includes(e.kind));
    const choices=theme.entries.map(([title,body])=>({title,body}));
    if(o?.domain)choices.push({title:'A local business website',body:'My workplace has a public website with information about its services. It is a useful starting point for anyone interested.',orgId:o.id});
    if(events.length){const e=events[h('event-'+id)%events.length];choices.push({title:'From the local news',body:clean(e.text,700)+' I will be following the public coverage for more context.',eventKey:e.m+'|'+e.kind+'|'+e.text});}
    const fresh=choices.filter(c=>!site.entries.some(e=>e.body===c.body||(c.eventKey&&e.eventKey===c.eventKey)));
    if(!fresh.length)continue;
    const c=fresh[h('entry-'+id)%fresh.length];
    entry(g,site,c.title,c.body,{...(c.orgId?{orgId:c.orgId}:{}),...(c.eventKey?{eventKey:c.eventKey}:{})});
    if(site.entries.length>NPC_ENTRIES)site.entries.length=NPC_ENTRIES;
  }
}
export function blogAction(g,action,f={}){
  if(g.s.busted||!g.livingOnline())return {err:'Connect first.'};
  initBlogs(g);
  const s=g.s.blogs,site=s.sites.self;
  const home={ok:true,path:'/site/self'};
  if(action==='create'||action==='settings'){
    const title=clean(f.title,80),about=clean(f.about,500);
    if(!title)return {err:'Enter a site title.'};
    if(action==='create'){if(site)return {err:'Your site already exists.'};create(g,'self',title,about,'personal');}
    else {if(!site)return {err:'Create your site first.'};site.title=title;site.about=about;}
    return home;
  }
  if(!site)return {err:'Create your site first.'};
  if(action==='delete'){
    const i=site.entries.findIndex(e=>String(e.id)===String(f.id));
    if(i<0)return {err:'Entry not found.'};
    site.entries.splice(i,1);return home;
  }
  if(action!=='publish'&&action!=='edit')return {err:'Unknown action.'};
  const title=clean(f.title,80),body=clean(f.body,2000);
  if(!title||!body)return {err:'Enter a title and article.'};
  if(action==='edit'){
    const e=site.entries.find(e=>String(e.id)===String(f.id));
    if(!e)return {err:'Entry not found.'};
    e.title=title;e.body=body;e.updated=g.clock.min;
    return {ok:true,path:'/site/self/entry/'+e.id};
  }
  const day=dayOf(g);
  if(s.postDay!==day){s.postDay=day;s.postCount=0;}
  if(s.postCount>=3)return {err:'Daily publishing limit reached.'};
  if(site.entries.length>=PLAYER_ENTRIES)return {err:'Article limit reached. Remove an old article first.'};
  const e=entry(g,site,title,body);s.postCount++;
  return {ok:true,path:'/site/self/entry/'+e.id};
}
