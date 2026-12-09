// Per-profile shortcuts: virtual app IDs and in-game browser addresses only.
export const DEFAULT_PINS=Object.freeze(['new-term','files','browser','notepad','mail','map','pos-wiki']);
const MAX_WEBSITES=12;
export function desktopLayout(g){
 if(!g.s.desktopLayout)g.s.desktopLayout={pins:[...DEFAULT_PINS],websites:[],next:1,wikiDefaultAdded:true};
 const layout=g.s.desktopLayout;
 if(!layout.wikiDefaultAdded){if(!layout.pins.includes('pos-wiki'))layout.pins.push('pos-wiki');layout.wikiDefaultAdded=true;}
 return g.s.desktopLayout;
}
export function setDesktopPin(g,id,pinned){
 const s=desktopLayout(g);if(typeof id!=='string'||!id||id.length>80)return false;
 s.pins=s.pins.filter(x=>x!==id);if(pinned)s.pins.push(id);return true;
}
export function addWebsiteShortcut(g,title,url){
 title=String(title||'').trim().slice(0,40);url=String(url||'').trim().replace(/^https?:\/\//i,'');
 if(!title||!url||url.length>256||!/^[a-z0-9.-]+(?::[0-9]+)?(?:[/?][^\s]*)?$/i.test(url)||!url.split(/[/?]/)[0].includes('.'))return {err:'Enter a label and a virtual website address.'};
 const s=desktopLayout(g);
 if(s.websites.length>=MAX_WEBSITES)return {err:'Website shortcut limit reached (12).'};
 if(s.websites.some(x=>x.url===url))return {err:'That website already has a shortcut.'};
 const item={id:'web-shortcut-'+s.next++,title,url};s.websites.push(item);return {ok:true,item};
}
export function removeWebsiteShortcut(g,id){
 const s=desktopLayout(g);s.websites=s.websites.filter(x=>x.id!==id);return {ok:true};
}
