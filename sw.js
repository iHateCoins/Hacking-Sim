// M26 verified development release; all eight regression jobs passed at 175793b.
// Bad Connection native offline shell. Deployment stamps RELEASE for every shell update.
importScripts('./model-cache.js');
const RELEASE='v15-native-017';
const ROOT=new URL(self.registration.scope);
const PREFIX='greyline-shell:'+ROOT.href+':';
const CACHE=PREFIX+RELEASE;
const FILES=[
  "assets/greyos-wallpaper.svg",
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "build-info.json",
  "css/style.css",
  "index.html",
  "js/apps.js",
  "js/audit.js",
  "js/business-public.js",
  "js/clock.js",
  "js/civic-records.js",
  "js/commands.js",
  "js/credentials.js",
  "js/commerce.js",
  "js/compute.js",
  "js/contracts.js",
  "js/crypto.js",
  "js/credit.js",
  "js/data.js",
  "js/defense.js",
  "js/developer-studio.js",
  "js/deployment.js",
  "js/desktop-layout.js",
  "js/economy.js",
  "js/education.js",
  "js/factions.js",
  "js/file-access.js",
  "js/finance.js",
  "js/fs.js",
  "js/game.js",
  "js/gls-compiler.js",
  "js/gls-export.js",
  "js/gls-library.js",
  "js/hosting-status.js",
  "js/investigations.js",
  "js/incident-defense.js",
  "js/institution-records.js",
  "js/input-focus.js",
  "js/justice.js",
  "js/lifecycle.js",
  "js/living.js",
  "js/onboarding.js",
  "js/main.js",
  "js/method-lessons.js",
  "js/map.js",
  "js/mobile-viewport.js",
  "js/netgen.js",
  "js/network-discovery.js",
  "js/network-segments.js",
  "js/news.js",
  "js/notifications.js",
  "js/npc-activity.js",
  "js/npc-admin.js",
  "js/npc-business.js",
  "js/npc-decisions.js",
  "js/npc-devices.js",
  "js/npc-finance-apps.js",
  "js/npc-goals.js",
  "js/npc-hardware.js",
  "js/npc-memory.js",
  "js/npc-planner.js",
  "js/npc-public.js",
  "js/npc-software.js",
  "js/npc-tasks.js",
  "js/npc.js",
  "js/notebook.js",
  "js/notebook-app.js",
  "js/structured-mail.js",
  "js/mail-composer.js",
  "js/operations.js",
  "js/organizations.js",
  "js/owned-backups.js",
  "js/profile-backup.js",
  "js/program-app-settings.js",
  "js/program-context.js",
  "js/program-examples.js",
  "js/program-interface.js",
  "js/program-library.js",
  "js/program-manager.js",
  "js/program-observations.js",
  "js/program-package.js",
  "js/program-runtime.js",
  "js/property.js",
  "js/program-schedule.js",
  "js/program-system.js",
  "js/program-window.js",
  "js/public-links.js",
  "js/resources.js",
  "js/rig.js",
  "js/rival-objectives.js",
  "js/rng.js",
  "js/search.js",
  "js/security.js",
  "js/shell.js",
  "js/sim.js",
  "js/social.js",
  "js/society.js",
  "js/relationships.js",
  "js/software-app.js",
  "js/software.js",
  "js/software-state.js",
  "js/software-repository.js",
  "js/application-state.js",
  "js/software-maintenance.js",
  "js/software-public.js",
  "js/storage.js",
  "js/review-truth.js",
  "js/job-state.js",
  "js/due-queue.js",
  "js/save-codec.js",
  "js/save-worker.js",
  "js/technology.js",
  "js/terminal.js",
  "js/touch-terminal.js",
  "js/traffic.js",
  "js/underground.js",
  "js/ui-preferences.js",
  "js/visual-program.js",
  "js/web-hosting.js",
  "js/web.js",
  "js/window-switcher.js",
  "js/wm.js",
  "js/world.js",
  "js/world-events.js",
  "local-writing/config.js",
  "local-writing/engine.js",
  "local-writing/engine-v4.js",
  "local-writing/generation-policy.js",
  "local-writing/prioritized.js",
  "local-writing/prompts.js",
  "local-writing/sampling.js",
  "local-writing/structured.js",
  "local-writing/v10.js",
  "local-writing/v11.js",
  "local-writing/v12.js",
  "local-writing/v12-writing.js",
  "local-writing/v13-queue.js",
  "local-writing/v14-content.js",
  "local-writing/v14-policy.js",
  "local-writing/v14-quality.js",
  "local-writing/live.js",
  "manifest.webmanifest",
  "pwa.js",
  "model-cache.js"
];
const URLS=FILES.map(p=>new URL(p,ROOT).href);
const KNOWN=new Set(URLS);
const ENTRY=new URL('index.html',ROOT).href;

// Install all or nothing. Never force-activate across an open game session.
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const existing=await caches.keys();
  if(existing.includes(CACHE)){
    // Reusing a release ID must not overwrite a potentially active shell.
    throw Error('Offline release ID already exists; publish a new release ID');
  }
  const cache=await caches.open(CACHE);
  try{
    await cache.addAll(URLS.map(url=>new Request(url,{cache:'reload',credentials:'same-origin',redirect:'error'})));
  }catch(err){await caches.delete(CACHE);throw err;}
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
  }
  // No clients.claim(): the initial page must reload into the complete cached release.
})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==ROOT.origin)return;
  const entry=req.mode==='navigate'&&(url.pathname===ROOT.pathname||url.pathname===new URL(ENTRY).pathname);
  const key=entry?ENTRY:url.href;
  if(!KNOWN.has(key))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const hit=await cache.match(key);
    // Don't mix release files with a newer server deployment when cache is damaged.
    if(!hit)return new Response('Offline release incomplete. Reinstall or deploy a new release.',{status:503,headers:{'Content-Type':'text/plain'}});
    // Worker entry scripts also need COEP when the owner page is isolated.
    if(key!==ENTRY&&!url.pathname.endsWith('.js'))return hit;
    const headers=new Headers(hit.headers);
    if(key===ENTRY)headers.set('Cross-Origin-Opener-Policy','same-origin');
    headers.set('Cross-Origin-Embedder-Policy','require-corp');
    return new Response(hit.body,{status:hit.status,statusText:hit.statusText,headers});
  })());
});
self.addEventListener('message',e=>{
  if(e.data?.type!=='greyline-offline-status'||!e.ports?.[0])return;
  e.waitUntil((async()=>{
    const port=e.ports[0];
    try{
      const cache=await caches.open(CACHE);
      const hits=await Promise.all(URLS.map(url=>cache.match(url)));
      port.postMessage({release:RELEASE,cached:hits.filter(Boolean).length,total:URLS.length,complete:hits.every(Boolean)});
    }catch{port.postMessage({release:RELEASE,complete:false});}
  })());
});
