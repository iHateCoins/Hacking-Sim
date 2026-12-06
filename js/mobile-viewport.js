// Keep the simulated desktop in the visible, unzoomed viewport on touch devices.
import { explicitInputMode } from './input-focus.js';
export const COMPACT_WINDOW_QUERY = '(max-width: 700px), (pointer: coarse) and (max-width: 1100px) and (max-height: 600px)';
export function viewportGeometry({touch, width, height, layoutHeight, offsetTop=0, offsetLeft=0, scale=1, editing=false, baselineHeight=layoutHeight}) {
  if(!touch||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||Math.abs(scale-1)>.02)return null;
  const keyboard=editing&&Math.max(layoutHeight,baselineHeight)-height>100;
  return {width:Math.round(width),height:Math.round(height),top:Math.round(offsetTop),left:Math.round(offsetLeft),keyboard,short:height<360};
}
export function installMobileViewport(win=window,doc=document){
  const root=doc.documentElement,vv=win.visualViewport;
  let frame=0,baseline=0,lastWidth=0,lastHeight=0;
  function update(){
    frame=0;
    const touch=explicitInputMode(),scale=vv?.scale??1,width=vv?.width??win.innerWidth,height=vv?.height??win.innerHeight;
    const active=doc.activeElement;
    const editing=!!active?.matches('textarea:not([readonly]), input:not([readonly]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]), [contenteditable=true]');
    if(Math.abs(scale-1)<=.02){
      if(Math.abs(width-lastWidth)>60){baseline=0;lastWidth=width;}
      if(!editing)baseline=height;
      else baseline=Math.max(baseline,height);
    }
    const g=viewportGeometry({touch,width,height,layoutHeight:Math.max(root.clientHeight,win.innerHeight),baselineHeight:baseline,offsetTop:vv?.offsetTop??0,offsetLeft:vv?.offsetLeft??0,scale,editing});
    root.classList.toggle('visual-shell',!!g);
    root.classList.toggle('keyboard-open',!!g?.keyboard);
    root.classList.toggle('short-viewport',!!g?.short);
    if(!g){for(const p of ['width','height','top','left'])root.style.removeProperty('--visible-'+p);lastHeight=0;return;}
    for(const p of ['width','height','top','left'])root.style.setProperty('--visible-'+p,g[p]+'px');
    // Scroll only the terminal's own output region, not the host document.
    if(editing&&active.matches('.cmd')&&g.height!==lastHeight){
      const screen=active.closest('.screen');
      if(screen)screen.scrollTop=screen.scrollHeight;
    }
    lastHeight=g.height;
  }
  function schedule(){if(!frame)frame=win.requestAnimationFrame(update);}
  for(const name of ['resize','orientationchange','pageshow'])win.addEventListener(name,schedule);
  vv?.addEventListener('resize',schedule);vv?.addEventListener('scroll',schedule);
  doc.addEventListener('focusin',schedule);doc.addEventListener('focusout',schedule);
  update();
}
