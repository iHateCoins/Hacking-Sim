// Public community discussions. No private mail, finances, credentials or rival identities.
import { DAY } from './clock.js';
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
export function communityStep(game){
  initCommunity(game);
  const s=game.s.community, day=Math.floor(game.clock.min/DAY);
  if(s.day>=day)return;
  s.day=day;
  const sim=game.world.sim;
  const people=sim.order.map(id=>sim.people[id]).filter(p=>p&&p.full);
  if(!people.length)return;
  const pick=(key,pool=people)=>pool[hash(game.s.seed+'|'+day+'|'+key)%pool.length];
  const author=p=>({personId:p.id,name:p.full});
  const publicEvents=(game.s.events||[]).filter(e=>e.pub===true&&e.m>=Math.max(0,(day-1)*DAY)&&e.m<=game.clock.min&&['business','labor'].includes(e.kind));
  if(publicEvents.length){
    const e=publicEvents[hash(game.s.seed+'|'+day+'|event')%publicEvents.length];
    add(s,'work',author(pick('event-author')),'Local business news',clean(e.text,600)+' What do people make of this?',game.clock.min);
  }
  const orgs=Object.values(sim.orgs).filter(o=>o&&o.domain&&o.name);
  if(orgs.length){
    const o=pick('business',orgs);
    add(s,'town',author(pick('town-author')),'Local directory: '+clean(o.name,70),'Has anyone used '+clean(o.name,120)+'? Their website is '+clean(o.domain,100)+'.',game.clock.min);
  }
  const tech=people.filter(p=>sim.orgs[p.employer]?.kind==='tech');
  const p=pick('tech-author',tech.length?tech:people);
  const prompts=[
    ['Hardware discussion','What do you look for when choosing a computer: memory, processor speed or reliability?'],
    ['Useful desktop tools','Which desktop applications do you find most useful for everyday work?'],
    ['Home connectivity','What matters most when choosing a home internet connection?'],
    ['Software projects','What small utility would make your everyday computer work easier?']
  ];
  const [title,body]=pick('prompt',prompts);
  add(s,'tech',author(p),title,body,game.clock.min);
  // A resident may respond to an older public thread, including a player's.
  const old=s.threads.filter(t=>t.minute<day*DAY&&t.replies.length<MAX_REPLIES);
  if(old.length){
    const t=pick('reply-thread',old);
    const eligible=people.filter(p=>p.id!==t.author.personId&&!t.replies.some(r=>r.author.personId===p.id));
    if(eligible.length){
      const answers={town:'The local directory is a useful place to start. I would check the business site for current details.',work:'I would keep an eye on the Dispatch for further news.',tech:'For me it depends on the work and the hardware budget.'};
      t.replies.push({author:author(pick('reply-author',eligible)),body:answers[t.board],minute:game.clock.min});
    }
  }
}
export function communityPost(game,fields){
  if(game.s.busted||!game.livingOnline())return {err:'You are not connected.'};
  initCommunity(game);
  const s=game.s.community, minute=game.clock.min, body=clean(fields.body,600);
  if(!body)return {err:'Enter a message.'};
  const author={player:true,name:game.p.user};
  const count=s.threads.reduce((n,t)=>n+(t.author.player&&t.minute>=Math.floor(minute/DAY)*DAY?1:0)+t.replies.filter(r=>r.author.player&&r.minute>=Math.floor(minute/DAY)*DAY).length,0);
  if(count>=8)return {err:'Daily posting limit reached.'};
  if(fields.thread!=null){
    const t=s.threads.find(t=>String(t.id)===String(fields.thread));
    if(!t||t.replies.length>=MAX_REPLIES)return {err:'Thread unavailable or full.'};
    t.replies.push({author,body,minute});return {ok:true,id:t.id};
  }
  const board=fields.board,title=clean(fields.title,80);
  if(!Object.hasOwn(BOARDS,board)||!title)return {err:'Choose a board and enter a title.'};
  return {ok:true,id:add(s,board,author,title,body,minute).id};
}
