// Statusphere: public social activity, independent of browser visits.
// Profiles and posts never publish private correspondence, contacts, balances or aliases.
import { DAY } from './clock.js';
import { publicReference, publicReferences } from './public-links.js';
import { relationshipWeight,recordRelationshipContact,recordPlayerContact,playerImpression } from './relationships.js';
export const SOCIAL_HOST='statusphere.net';
export const SOCIAL_TAGLINE='Be Seen.';
const MAX_POSTS=180, MAX_FOLLOWS=100, MAX_REACTIONS=60;
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const trait=(p,k)=>Number.isFinite(p.persona?.[k])?Math.max(0,Math.min(1,p.persona[k])):.5;
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const own=(o,k)=>Object.hasOwn(o,k);
export function initSocial(game){
  if(!game.s.social)game.s.social={day:-1,nextId:1,profiles:{},posts:[],following:[],playerJoined:false,playerBio:'',playerName:'',postDay:-1,postCount:0};
}
function append(s,author,body,minute,extra={}){
  const post={id:s.nextId++,author,body,minute,likes:[],comments:[],...extra};
  s.posts.unshift(post);
  if(s.posts.length>MAX_POSTS)s.posts.length=MAX_POSTS;
  return post;
}
export function socialProfile(game,id){
  const s=game.s.social;
  if(!s)return null;
  if(id==='self')return s.playerJoined?{id,name:s.playerName||game.p.user,bio:s.playerBio,player:true}:null;
  const p=own(s.profiles,id)&&own(game.world.sim.people,id)?game.world.sim.people[id]:null;
  if(!p)return null;
  const o=game.world.sim.orgs[p.employer];
  return {id,name:p.full,bio:s.profiles[id].bio,employer:o?{name:o.name,domain:o.domain}:null};
}
export function socialProfiles(game){
  return Object.keys(game.s.social?.profiles||{}).map(id=>socialProfile(game,id)).filter(Boolean);
}
// Compare consecutive public profile listings. Joining the service, loading
// an old profile, and a change of job title alone are not new employers.
function workplacePosts(game,members,minute,h){
 const s=game.s.social,sim=game.world.sim,used=new Set(),changes=[];
 for(const p of members){
  const profile=s.profiles[p.id],before=profile.workplace;
  const org=sim.orgs[p.employer];
  profile.workplace=org?.id??null;
  if(before===undefined||!org||before===org.id||p.age<18||!org.employees.includes(p.id))continue;
  if(h('announce-'+p.id)/4294967296>=.25+.65*trait(p,'sociability'))continue;
  if(profile.updates?.some(x=>x.org===org.id&&minute-x.minute<14*DAY))continue;
  changes.push(p);
 }
 changes.sort((a,b)=>h('priority-'+a.id)-h('priority-'+b.id));
 for(const p of changes.slice(0,2)){
  const profile=s.profiles[p.id],org=sim.orgs[p.employer];
  const messages=[
   'Just joined '+org.name+'. Still getting the names straight.',
   'New job at '+org.name+'! Anyone else here worked there?',
   'Started at '+org.name+'. I’ll be slow answering messages while I settle in.',
   'New team at '+org.name+'. Time to learn everyone’s coffee order.',
   'I’m joining '+org.name+'. Wish me luck!'
  ];
  const post=append(s,p.id,messages[h('new-job-'+p.id)%messages.length],minute,{orgId:org.id,workUpdate:true});
  profile.updates=[{post:post.id,minute,org:org.id,name:org.name},...(profile.updates||[])].slice(0,3);
  used.add(p.id);
 }
 return used;
}
export function socialStep(game){
  initSocial(game);
  const s=game.s.social,minute=game.clock.min,day=Math.floor(minute/DAY);
  if(s.day>=day)return;
  s.day=day;
  const sim=game.world.sim;
  const h=key=>hash(game.s.seed+'|consensus|'+day+'|'+key);
  const bios=['Interested in local news and everyday life.','Here to keep in touch and share ideas.','Learning something new whenever I can.','Following local businesses and community discussions.','Interested in computers and useful tools.'];
  const all=sim.order.map(id=>sim.people[id]).filter(p=>p&&p.full);
  // Stable membership with a small daily chance of joining; existing membership persists.
  for(const p of all){
    if(own(s.profiles,p.id))continue;
    const initial=hash(game.s.seed+'|consensus-member|'+p.id)/4294967296<.15+.55*trait(p,'sociability');
    if(initial||h('join-'+p.id)/4294967296<.003*trait(p,'sociability')){
      s.profiles[p.id]={bio:bios[hash(game.s.seed+'|bio|'+p.id)%bios.length],joined:minute};
    }
  }
  const members=all.filter(p=>own(s.profiles,p.id));
  const pick=(key,pool,weight)=>{
    if(!pool.length)return null;
    let x=h(key)/4294967296*pool.reduce((n,p)=>n+weight(p),0);
    for(const p of pool){x-=weight(p);if(x<0)return p;}
    return pool.at(-1);
  };
  const active=p=>.1+trait(p,'sociability');
  const events=(game.s.events||[]).filter(e=>e.pub===true&&typeof e.text==='string'&&e.m>=Math.max(0,(day-1)*DAY)&&e.m<=minute&&['business','labor','crypto','finance'].includes(e.kind));
  const used=workplacePosts(game,members,minute,h);
  const remaining=6-used.size;
  for(let i=0;i<remaining;i++){
    const p=pick('author-'+i,members.filter(p=>!used.has(p.id)),active);
    if(!p)break;
    used.add(p.id);
    const o=sim.orgs[p.employer];
    const choices=[
      {body:'What useful local websites have you discovered lately?'},
      {body:'Interested in hearing what people are working on this week.'},
      {body:'Does anyone have recommendations for useful desktop applications?'},
      {body:'I have been thinking about how to make everyday computer work more efficient.'}
    ];
    if(o)choices.push({body:'For anyone interested in local '+String(o.label||'business')+' services, my workplace has a public website.',orgId:o.id});
    if(trait(p,'frugality')>.6)choices.push({body:'I prefer comparing prices and keeping older equipment running rather than replacing it too soon.'});
    if(i===0&&events.length){
      const e=events[h('event')%events.length],eventKey=e.m+'|'+e.kind+'|'+e.text;
      if(!s.posts.some(x=>x.eventKey===eventKey))choices.push({body:'Local news: '+clean(e.text,360),eventKey});
      const news=choices.find(x=>x.eventKey);
      if(news){append(s,p.id,news.body,minute,{eventKey:news.eventKey});continue;}
    }
    const recent=new Set(s.posts.filter(x=>x.author===p.id&&x.minute>=minute-14*DAY).map(x=>x.body));
    const fresh=choices.filter(x=>!recent.has(x.body));
    if(!fresh.length)continue;
    const item=fresh[h('topic-'+p.id)%fresh.length];
    append(s,p.id,item.body,minute,item.orgId?{orgId:item.orgId}:{});
  }
  // Likes and comments are explicit public actions, not a published private contact graph.
  const recent=s.posts.filter(x=>x.minute<day*DAY&&x.minute>=minute-14*DAY);
  for(let i=0;i<8&&recent.length;i++){
    const post=recent[h('reaction-post-'+i)%recent.length];
    const p=pick('reaction-author-'+i,members.filter(p=>p.id!==post.author&&!post.likes.includes(p.id)),p=>active(p)*relationshipWeight(game,p.id,post.author));
    if(p&&post.likes.length<MAX_REACTIONS)post.likes.push(p.id);
    if(i<3&&post.comments.length<12){
      const c=pick('comment-author-'+i,members.filter(p=>p.id!==post.author&&!post.comments.some(x=>x.author===p.id)),p=>active(p)*relationshipWeight(game,p.id,post.author));
      if(c){
        const body=post.workUpdate?
          (c.employer===post.orgId?'Welcome to the team!':h('congrats-'+post.id+'-'+c.id)%2?'Congratulations! How’s the new schedule?':'Hope the first week goes well!'):
          post.checkout?'Good to know. I’ll check the shop’s updates before I go.':post.eventKey?'I will be interested to see how this develops.':post.orgId?'Thanks for sharing the website.':trait(c,'frugality')>.6?'I tend to look for practical, affordable options.':'Interested to hear other perspectives on this.';
        post.comments.push({author:c.id,body,minute});
        recordRelationshipContact(game,c.id,post.author,'comment');
      }
    }
  }
  // A bounded acknowledgement by the actual author of a post the player
  // commented on. No relationship is awarded for likes or anonymous browsing.
  let replies=0;
  for(const post of s.posts){
    if(replies>=2)break;
    const p=sim.people[post.author],e=p&&playerImpression(game,p.id,'consensus');
    if(!p||!e||e.channels?.consensus?.answered===day||post.comments.length>=12)continue;
    const last=post.comments.filter(c=>c.author==='self'&&c.minute>=minute-7*DAY&&c.minute<minute).at(-1);
    if(!last||post.comments.some(c=>c.author===p.id&&c.replyTo===last.minute))continue;
    if(h('player-reply-'+post.id)%100>=35+Math.min(15,e.trust))continue;
    const body=e.trust>=20?'Good to hear from you again. Thanks for joining in.':'Thanks for adding your thoughts.';
    if(recordPlayerContact(game,p.id,'consensus','answered')){
      post.comments.push({author:p.id,body,minute,replyTo:last.minute});replies++;
    }
  }
}
export function socialAction(game,action,f={}){
  if(game.s.busted||!game.livingOnline())return {err:'You are not connected.'};
  initSocial(game);
  const s=game.s.social,minute=game.clock.min,day=Math.floor(minute/DAY);
  if(action==='join'){
    if(!s.playerJoined){s.playerJoined=true;s.playerBio=clean(f.bio,160);}
    const reference=f.reference?publicReference(game,f.reference):null;
    return {ok:true,path:reference?'?share='+encodeURIComponent(reference.url):'/profile/self'};
  }
  if(!s.playerJoined)return {err:'Create your Statusphere profile first.'};
  if(action==='bio'){
    if(Object.hasOwn(f,'displayName')){const name=clean(f.displayName,32);if(/[\u0000-\u001f\u007f]/.test(name))return {err:'Use a single-line display name.'};s.playerName=name;}
    s.playerBio=clean(f.bio,160);return {ok:true,path:'/profile/self'};
  }
  if(action==='follow'){
    const id=clean(f.id,80);
    if(id==='self'||!socialProfile(game,id))return {err:'Profile unavailable.'};
    const i=s.following.indexOf(id);
    if(i>=0)s.following.splice(i,1);
    else if(s.following.length<MAX_FOLLOWS)s.following.push(id);
    else return {err:'Following limit reached.'};
    return {ok:true,path:'/profile/'+id};
  }
  const post=s.posts.find(x=>String(x.id)===String(f.id));
  if(action==='like'){
    if(!post)return {err:'Post unavailable.'};
    const i=post.likes.indexOf('self');
    if(i>=0)post.likes.splice(i,1);
    else if(post.likes.length<MAX_REACTIONS)post.likes.push('self');
    else return {err:'Reaction limit reached.'};
    return {ok:true,path:'/post/'+post.id};
  }
  if(action!=='post'&&action!=='comment')return {err:'Unknown action.'};
  const body=clean(f.body,400);
  if(!body)return {err:'Enter a message.'};
  if(s.postDay!==day){s.postDay=day;s.postCount=0;}
  if(s.postCount>=10)return {err:'Daily posting limit reached.'};
  if(action==='comment'){
    if(!post||post.comments.length>=12)return {err:'Post unavailable or comments full.'};
    post.comments.push({author:'self',body,minute});s.postCount++;
    if(post.author!=='self')recordPlayerContact(game,post.author,'consensus','received');
    return {ok:true,path:'/post/'+post.id};
  }
  const reference=f.reference?publicReference(game,f.reference):null;
  if(f.reference&&!reference)return {err:'Shared page is no longer available.'};
  const p=append(s,'self',body,minute,reference?{reference:{url:reference.url,title:reference.title}}:{});s.postCount++;
  return {ok:true,path:'/post/'+p.id};
}

export function socialShareStep(g){
 initSocial(g);const s=g.s.social,day=Math.floor(g.clock.min/DAY);
 if(s.shareDay===day)return;s.shareDay=day;
 const recent=publicReferences(g).filter(r=>r.kind!=='status post'&&r.minute>=g.clock.min-3*DAY&&!s.posts.some(p=>p.reference?.url===r.url));
 const members=Object.keys(s.profiles).filter(id=>g.world.sim.people[id]);
 if(!recent.length||!members.length)return;
 const h=k=>hash(g.s.seed+'|public-share|'+day+'|'+k);
 const ref=recent[h('reference')%recent.length],pool=members.filter(id=>id!==ref.author);
 if(!pool.length)return;
 const author=pool[h('author')%pool.length];
 append(s,author,'This '+ref.kind+' may be of interest to others here.',g.clock.min,{reference:{url:ref.url,title:ref.title}});
}

export function socialPurposePost(g,p){
 initSocial(g);const s=g.s.social,minute=g.clock.min;
 if(!own(s.profiles,p.id))return false;
 // Public acknowledgement of a real public post; no private contact names or circumstances.
 const choices=s.posts.filter(x=>x.author!==p.id&&x.minute<=minute&&x.minute>=minute-7*DAY&&x.comments.length<12&&!x.comments.some(c=>c.author===p.id));
 choices.sort((a,b)=>relationshipWeight(g,p.id,b.author)-relationshipWeight(g,p.id,a.author)||b.minute-a.minute);
 const post=choices[0];if(!post)return false;
 const body=post.reference?'Thanks for sharing this public link.':post.eventKey?'Interested to see how this develops.':'Thanks for starting this discussion.';
 post.comments.push({author:p.id,body,minute});recordRelationshipContact(g,p.id,post.author,'comment');return true;
}

// Scheduled resident writing: only the simulation supplies author, target and timing.
// No changes to existing bodies, player actions, private contacts or financial state.
export function publishResidentWriting(g,{id,kind,postId=null,body}){
 const s=g.s.social,minute=g.clock.min,p=g.world.sim.people[id];
 if(!s||!p||p.age<18||!own(s.profiles,id)||!Number.isFinite(minute)||g.s.busted)return false;
 if(typeof body!=='string'||!body.trim()||body.trim().length>400)return false;
 body=body.trim();
 if(kind==='post'){
  if(s.posts.some(x=>x.author===id&&x.body===body&&x.minute>=minute-14*DAY))return false;
  append(s,id,body,minute);return true;
 }
 if(kind!=='comment')return false;
 const post=s.posts.find(x=>x.id===postId),q=post&&g.world.sim.people[post.author];
 if(!post||!q||q.age<18||post.author===id||!own(s.profiles,post.author)||post.minute>minute||post.minute<minute-7*DAY||post.comments.length>=12||post.comments.some(c=>c.author===id))return false;
 post.comments.push({author:id,body,minute});recordRelationshipContact(g,id,post.author,'comment');return true;
}

// A checkout story belongs to a shopper who actually changed stores. Never
// include their receipt, spending, correspondence or the contractor's name.
export function shareCheckout(g,c,buyer,shop,satisfaction){
  if(c.story||!socialProfile(g,buyer.id)||buyer.employer===shop.id||buyer.employer===c.org)return;
  const s=g.s.social;
  if(s.posts.some(p=>p.author===buyer.id&&p.minute>=g.clock.min-DAY))return;
  const replies=satisfaction>=.6?
    ['I might stick with them.','That worked out better than I expected.']:
    satisfaction<.4?['I’ll probably go back when the register is working.','Still looking for a better option.']:
    ['It saved me another trip.','Anyone know when checkout will be back?'];
  const body=hash(c.id+buyer.id)%2?
    'Checkout was down at '+c.name+', so I tried '+shop.name+' instead. ':
    'Ended up at '+shop.name+' today. The register at '+c.name+' was on hold. ';
  const post=append(s,buyer.id,body+replies[hash(shop.id+c.id)%2],g.clock.min,{checkout:c.id});
  c.story=post.id;
}
