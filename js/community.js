// Public community discussions. No private mail, finances, credentials or rival identities.
import { DAY } from './clock.js';
import { relationshipWeight,playerImpression,recordPlayerContact,recordRelationshipContact } from './relationships.js';
export const COMMUNITY_HOST = 'townsquare.net';
const MAX_THREADS = 80, MAX_REPLIES = 20;
export const BOARDS = Object.freeze({town:'Around town', work:'Work & business', tech:'Computers & technology'});
const hash = value => { let h=2166136261; for(const c of String(value)) h=Math.imul(h^c.charCodeAt(0),16777619); return h>>>0; };
const clean = (v,n) => typeof v==='string' ? v.trim().slice(0,n) : '';
function add(state,board,author,title,body,minute){
  const thread={id:state.nextId++,board,author,title,body,minute,replies:[]};
  state.threads.unshift(thread); state.threads.length=Math.min(state.threads.length,MAX_THREADS);
  return thread;
}
export function initCommunity(game){
  if(!game.s.community) game.s.community={day:-1,nextId:1,threads:[]};
}
// Personality affects participation and opinions, not disclosure of private state.
const trait=(p,k)=>Number.isFinite(p.persona?.[k])?Math.max(0,Math.min(1,p.persona[k])):.5;
const techTopics=[
  {key:'hardware',title:'Choosing a computer',body:'What matters most when choosing a computer: memory, processor speed or reliability?'},
  {key:'software',title:'Useful desktop tools',body:'Which desktop applications do you find most useful for everyday work?'},
  {key:'connection',title:'Home connectivity',body:'What matters most when choosing a home internet connection?'},
  {key:'projects',title:'Software projects',body:'What small utility would make your everyday computer work easier?'}
];
function topicOf(t){
  if(t.topic)return t.topic;
  const text=(t.title+' '+t.body).toLowerCase();
  if(t.board==='tech'){
    if(/\b(wi-?fi|internet|network|connection|connectivity|bandwidth)\b/.test(text))return 'connection';
    if(/\b(project|projects|programming|script|automation|utility)\b/.test(text))return 'projects';
    if(/\b(software|application|applications|app|apps|tools)\b/.test(text))return 'software';
    if(/\b(computer|hardware|processor|memory|ram|gpu|cpu)\b/.test(text))return 'hardware';
  }
  return t.board;
}
function opinion(p,t,variant){
  const thrifty=trait(p,'frugality')>=.55, ambitious=trait(p,'ambition')>=.55;
  const cautious=trait(p,'risk')<.4;
  const options={
    hardware:thrifty?['I would buy used parts and check their condition before spending on upgrades.','Memory is worth paying for if it avoids replacing the whole machine.']:['I prefer a reliable computer with enough memory for several applications.','Processor performance matters to me, particularly when several jobs are running.'],
    connection:thrifty?['I would compare the monthly costs before upgrading a connection.','A dependable basic connection is better value than paying for capacity I rarely use.']:['Reliability matters more to me than the advertised maximum speed.','Extra bandwidth is useful when several applications share a connection.'],
    software:ambitious?['A resource dashboard is useful when juggling several jobs.','I like tools that reduce repetitive work rather than adding more menus.']:['A simple planner and a clear file browser cover most of my needs.','I prefer applications that are easy to learn and maintain.'],
    projects:ambitious?['A utility that collects recurring reports would save a lot of time.','I would build a dashboard that puts useful status information in one place.']:['A small checklist application would be useful.','I would start with a tool that sorts and summarizes routine notes.'],
    business:cautious?['I would check the business website before relying on an old listing.','It is worth confirming whether the company is still trading.']:['I would be interested to hear from customers who have dealt with them.','The public directory is a useful starting point for comparing local businesses.'],
    news:cautious?['I would wait for another public report before drawing a conclusion.','The Dispatch may have more context in its next edition.']:['I wonder whether other local employers will be affected.','It will be interesting to see how this develops over the next few days.'],
    town:['I would check GreyPages for current local information.','Does anyone else have a view on this?'],
    work:['I would look for more public information before making a decision.','Local employers can have quite different experiences of the same situation.'],
    tech:['I am interested in the practical use case. What would you use it for?','It depends on the work and the hardware available.']
  };
  const pool=options[topicOf(t)]||options[t.board]||options.town;
  return pool[variant%pool.length];
}
export function communityStep(game){
  initCommunity(game);
  const s=game.s.community, day=Math.floor(game.clock.min/DAY);
  if(s.day>=day)return;
  s.day=day;
  const sim=game.world.sim;
  const people=sim.order.map(id=>sim.people[id]).filter(p=>p&&p.full);
  if(!people.length)return;
  const keyHash=key=>hash(game.s.seed+'|'+day+'|'+key);
  const pick=(key,pool=people)=>pool[keyHash(key)%pool.length];
  const select=(key,pool,weight)=>{
    let total=pool.reduce((sum,p)=>sum+weight(p),0);
    if(!pool.length||total<=0)return null;
    let x=keyHash(key)/4294967296*total;
    for(const p of pool){x-=weight(p);if(x<0)return p;}
    return pool[pool.length-1];
  };
  const author=p=>({personId:p.id,name:p.full});
  const participation=p=>.1+trait(p,'sociability');
  const technical=p=>sim.orgs[p.employer]?.kind==='tech';
  const poster=(key,board)=>select(key,people,p=>participation(p)*(board==='tech'&&technical(p)?4:1));
  const publish=(board,p,title,body,topic,extra={})=>Object.assign(add(s,board,author(p),title,body,game.clock.min),{topic,...extra});
  const publicEvents=(game.s.events||[]).filter(e=>e.pub===true&&e.m>=Math.max(0,(day-1)*DAY)&&e.m<=game.clock.min&&['business','labor'].includes(e.kind)&&typeof e.text==='string');
  const fresh=publicEvents.filter(e=>!s.threads.some(t=>t.eventKey===e.m+'|'+e.kind+'|'+e.text));
  if(fresh.length){
    const e=pick('event',fresh);
    publish('work',poster('event-author','work'),'Local business news',clean(e.text,520)+' What do people make of this?','news',{eventKey:e.m+'|'+e.kind+'|'+e.text});
  }
  const orgs=Object.values(sim.orgs).filter(o=>o&&o.domain&&o.name);
  const freshOrgs=orgs.filter(o=>!s.threads.some(t=>t.orgId===o.id));
  if(freshOrgs.length){
    const o=pick('business',freshOrgs);
    publish('town',poster('town-author','town'),'Local directory: '+clean(o.name,60),'Has anyone used '+clean(o.name,120)+'? Their website is '+clean(o.domain,100)+'.','business',{orgId:o.id});
  }
  const recentTopics=new Set(s.threads.filter(t=>t.board==='tech'&&t.minute>=game.clock.min-3*DAY).map(topicOf));
  const topics=techTopics.filter(t=>!recentTopics.has(t.key));
  const topic=pick('prompt',topics.length?topics:techTopics);
  publish('tech',poster('tech-author','tech'),topic.title,topic.body,topic.key);
  // Recent active threads receive more attention; no fabricated personal experience.
  const old=s.threads.filter(t=>t.minute<day*DAY&&t.minute>=game.clock.min-14*DAY&&t.replies.length<MAX_REPLIES);
  for(let i=0;i<Math.min(3,old.length);i++){
    const t=select('reply-thread-'+i,old.filter(t=>!(t.replies||[]).some(r=>r.minute>=day*DAY&&!r.author.player)),t=>1+(t.author.player?2:0)+(t.replies.length?1:0));
    if(!t)break;
    const eligible=people.filter(p=>p.id!==t.author.personId&&!t.replies.some(r=>r.author.personId===p.id));
    const p=select('reply-author-'+t.id,eligible,p=>participation(p)*(t.board==='tech'&&technical(p)?4:1)*(t.author.player?1+Math.min(.3,(playerImpression(game,p.id)?.trust||0)/200):relationshipWeight(game,p.id,t.author.personId)));
    if(p){
      t.replies.push({author:author(p),body:opinion(p,t,keyHash('opinion-'+t.id)),minute:game.clock.min});
      if(t.author.player){recordPlayerContact(game,p.id,'community','received');recordPlayerContact(game,p.id,'community','answered');}
      else recordRelationshipContact(game,p.id,t.author.personId,'comment');
    }
  }
}
export function communityPost(game,fields){
  if(game.s.busted||!game.livingOnline())return {err:'You are not connected.'};
  initCommunity(game);
  const s=game.s.community, minute=game.clock.min, body=clean(fields.body,600);
  if(!body)return {err:'Enter a message.'};
  const author={player:true,name:game.p.user};
  const day=Math.floor(minute/DAY);
  if(s.playerPostDay!==day){s.playerPostDay=day;s.playerPostCount=s.threads.reduce((n,t)=>n+(t.author.player&&t.minute>=day*DAY?1:0)+t.replies.filter(r=>r.author.player&&r.minute>=day*DAY).length,0);}
  const count=s.playerPostCount;
  if(count>=8)return {err:'Daily posting limit reached.'};
  if(fields.thread!=null){
    const t=s.threads.find(t=>String(t.id)===String(fields.thread));
    if(!t||t.replies.length>=MAX_REPLIES)return {err:'Thread unavailable or full.'};
    t.replies.push({author,body,minute});s.playerPostCount++;
    if(!t.author.player)recordPlayerContact(game,t.author.personId,'community','received');
    return {ok:true,id:t.id};
  }
  const board=fields.board,title=clean(fields.title,80);
  if(!Object.hasOwn(BOARDS,board)||!title)return {err:'Choose a board and enter a title.'};
  s.playerPostCount++;
  return {ok:true,id:add(s,board,author,title,body,minute).id};
}
