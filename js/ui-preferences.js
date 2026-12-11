// Per-browser presentation settings only. No effect on simulated capabilities,
// progression, timing, game money or world state.
export const UI_PREFERENCE_KEY='prestige.presentation.v1';
export const TEXT_SCALES=Object.freeze({normal:1,large:1.15,larger:1.3});
export const DEFAULT_UI=Object.freeze({text:'normal',motion:'system',contrast:'normal',wallpaper:'classic',hud:'off',heat:'off'});
export function normalizeUI(value){
 const v=value&&typeof value==='object'?value:{};
 return {hud:v.hud==='on'?'on':'off',heat:v.heat==='on'?'on':'off',text:Object.hasOwn(TEXT_SCALES,v.text)?v.text:'normal',motion:['system','reduced'].includes(v.motion)?v.motion:'system',contrast:v.contrast==='high'?'high':'normal',wallpaper:['classic','midnight','aurora','graphite'].includes(v.wallpaper)?v.wallpaper:'classic',hud:'off',heat:'off'};
}
// Storage may be unavailable; the presentation remains usable for this session.
export function readUI(storage){try{return normalizeUI(JSON.parse(storage.getItem(UI_PREFERENCE_KEY)));}catch{return {...DEFAULT_UI};}}
export function writeUI(storage,value){const normalized=normalizeUI(value);try{storage.setItem(UI_PREFERENCE_KEY,JSON.stringify(normalized));return true;}catch{return false;}}
export function applyUI(root,value){
 const v=normalizeUI(value);
 root.dataset.uiText=v.text;root.dataset.uiMotion=v.motion;root.dataset.uiContrast=v.contrast;root.dataset.uiWallpaper=v.wallpaper;
 root.style.setProperty('--ui-scale',String(TEXT_SCALES[v.text]));
 return v;
}
