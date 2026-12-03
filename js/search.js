// Greple ranking over explicitly published in-game pages. Pure, no save mutations.
export const SEARCH_CATEGORIES=Object.freeze({all:'All',people:'People',business:'Businesses',news:'News',discussion:'Discussions',social:'Social',classified:'Classifieds',blog:'Websites & blogs',technical:'Technical',services:'Services'});
export const SEARCH_PAGE_SIZE=20;
const norm=v=>String(v??'').toLowerCase().replace(/\s+/g,' ').trim();
const words=v=>new Set(norm(v).match(/[\p{L}\p{N}]+/gu)||[]);
const own=(o,k)=>Object.hasOwn(o,k);
export function parseSearch(raw){
 const query=String(raw??'').trim().slice(0,200);
 const tokens=query.match(/"[^"]*"|\S+/g)||[];
 const terms=[],phrases=[];let site='';
 for(const token of tokens.slice(0,24)){
  if(/^site:[a-z0-9.-]+$/i.test(token)){site=token.slice(5).toLowerCase();continue;}
  if(token.startsWith('"')&&token.endsWith('"')&&token.length>2){const t=norm(token.slice(1,-1));if(t)phrases.push(t);continue;}
  const t=norm(token);if(t)terms.push(t);
 }
 return {query,terms:[...new Set(terms)],phrases:[...new Set(phrases)],site};
}
export function categoryFor(handler,url){
 const path=String(url).split('/').slice(1).join('/');
 if(handler==='directory')return path.startsWith('person/')?'people':'services';
 if(handler==='business')return path.startsWith('news?')?'news':'business';
 if(handler==='news')return 'news';
 if(handler==='community')return 'discussion';
 if(handler==='consensus')return path.startsWith('profile/')?'people':'social';
 if(handler==='classifieds')return 'classified';
 if(handler==='openpages')return 'blog';
 if(handler==='technical')return 'technical';
 return 'services';
}
export function rankSearch(entries,raw,options={}){
 const {query,terms,phrases,site}=parseSearch(raw);
 const category=own(SEARCH_CATEGORIES,options.category)?options.category:'all';
 const sort=options.sort==='recent'?'recent':'relevance';
 const results=[],seen=new Set();
 if(!terms.length&&!phrases.length&&!site)return {query,category,sort,total:0,results:[],counts:{}};
 for(const e of entries){
  if(!e||typeof e.url!=='string'||typeof e.title!=='string'||seen.has(e.url))continue;
  const host=e.url.split(/[/?]/)[0].toLowerCase();
  if(site&&host!==site&&!host.endsWith('.'+site))continue;
  const title=norm(e.title),url=norm(e.url),body=norm(e.text),snippet=norm(e.snippet);
  const tw=words(title),bw=words(body+' '+snippet),uw=words(url);
  const hay=title+' '+body+' '+snippet+' '+url;
  if(!phrases.every(p=>hay.includes(p)))continue;
  let score=0,matched=0;
  for(const t of terms){
   let points=0;
   if(tw.has(t))points+=12;else if(title.includes(t))points+=5;
   if(uw.has(t))points+=4;else if(url.includes(t))points+=2;
   if(bw.has(t))points+=3;else if(body.includes(t)||snippet.includes(t))points+=1;
   if(points){matched++;score+=points;}
  }
  if(terms.length&&matched===0)continue;
  for(const p of phrases)score+=title.includes(p)?28:10;
  const plain=terms.join(' ');
  if(plain&&title===plain)score+=40;
  else if(plain&&title.includes(plain))score+=18;
  if(plain&&url===plain)score+=36;
  if(terms.length&&matched===terms.length)score+=24;
  // All-term matches always precede partial ones for relevance.
  seen.add(e.url);
  results.push({...e,category:own(SEARCH_CATEGORIES,e.category)&&e.category!=='all'?e.category:'services',score,complete:matched===terms.length,matched});
 }
 const counts={all:results.length};
 for(const e of results)counts[e.category]=(counts[e.category]||0)+1;
 const filtered=results.filter(e=>category==='all'||e.category===category);
 filtered.sort((a,b)=>{
  if(sort==='recent'){const date=(Number.isFinite(b.minute)?b.minute:-1)-(Number.isFinite(a.minute)?a.minute:-1);if(date)return date;}
  return Number(b.complete)-Number(a.complete)||b.matched-a.matched||b.score-a.score||(Number.isFinite(b.minute)?b.minute:-1)-(Number.isFinite(a.minute)?a.minute:-1)||a.url.localeCompare(b.url);
 });
 return {query,category,sort,total:filtered.length,results:filtered,counts};
}
export function resultExcerpt(e,raw){
 const {terms,phrases}=parseSearch(raw);
 const source=String(e.text||e.snippet||'').replace(/\s+/g,' ').trim();
 const original=String(e.snippet||'').trim();
 const lower=source.toLowerCase();
 const candidates=[...phrases,...terms].map(t=>lower.indexOf(t)).filter(i=>i>=0);
 if(!candidates.length)return (original||source).slice(0,180);
 const at=Math.min(...candidates),start=Math.max(0,at-45),end=Math.min(source.length,start+180);
 return (start?'…':'')+source.slice(start,end)+(end<source.length?'…':'');
}
