// V14.3 independent seeded review cases, never read or mutate the player's save.
import {createResearchCity,advanceResearchCity,residentCase,residentChoices,contactChoices,scheduledPublicCase} from './v12.js';
import {freshPublicPost} from './v12-writing.js';
const topics=['What useful local websites have you discovered lately?','What makes a local business worth coming back to?','Anyone else prefer repairing older equipment?','How do people keep track of everyday tasks?','Does anyone recommend useful desktop applications?','What small habit helps you stay organized?'];
const kinds=['email','journal','planner','post','comment'];
const channels={email:'Private email',journal:'Private journal',planner:'Personal planner note'};
export function qualityCases(Game,count,sources={}){
 if(![20,100].includes(count))throw Error('Choose 20 or 100 review cases');
 const out=[],per=count/10;
 for(const [seed,days] of (count===20?[['greyline-v143-review-a',7],['greyline-v143-review-b',14]]:[['greyline-v1431-heldout-c',7],['greyline-v1431-heldout-d',14]])){
  const city=createResearchCity(Game,seed,count===100?sources:{});advanceResearchCity(city,days);
  const g=city.g,people=g.world.sim.people,s=g.s.social,used=new Set(),choices=residentChoices(city);
  const posts=(s?.posts||[]).filter(p=>people[p.author]?.age>=18&&Object.hasOwn(s.profiles,p.author)&&freshPublicPost(p,g.clock.min)&&p.comments.length<12);
  const styles=[...new Set(choices.map(x=>x.style))];
  for(const kind of kinds){
   const pool=choices.filter(x=>kind==='email'?x.contacts>0:['post','comment'].includes(kind)?Object.hasOwn(s?.profiles||{},x.id):true);
   for(let i=0;i<per;i++){
    const style=styles[(i+kinds.indexOf(kind))%styles.length];
    const candidates=pool.filter(x=>!used.has(x.id)).sort((a,b)=>Number(b.style===style)-Number(a.style===style)||(i%2?Number(a.events>0)-Number(b.events>0):Number(b.events>0)-Number(a.events>0))||a.id.localeCompare(b.id));
    let selected=null;
    for(const x of candidates){
     try{
      if(kind==='post')selected=scheduledPublicCase(city,x.id,{kind,topic:topics[i%topics.length]});
      else if(kind==='comment'){
       const eligible=posts.filter(p=>p.author!==x.id&&!p.comments.some(c=>c.author===x.id));
       const parent=eligible[i%eligible.length];
       if(!parent)continue;
       selected=scheduledPublicCase(city,x.id,{kind,postId:parent.id});
      }else selected=residentCase(city,x.id,channels[kind],kind==='email'?contactChoices(city,x.id)[0]?.id:null);
     }catch{continue;}
     used.add(x.id);break;
    }
    if(!selected)throw Error('Insufficient distinct review cases for '+kind);
    out.push({...selected,promptMode:'simulation-v14.2',reviewId:seed+'|'+kind+'|'+i});
   }
  }
 }
 // Interleave channels to make partial exports useful.
 const groups=kinds.map(k=>out.filter(c=>c.reviewId.includes('|'+k+'|')));
 return Array.from({length:count},(_,i)=>groups[i%5][Math.floor(i/5)]);
}
