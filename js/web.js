// A simulated internet over the living society. Every page is derived from
// authoritative simulation data (orgs, people, mail, news) at request time, so
// the web never duplicates or contradicts world state and automatically reflects
// businesses founding and going under.
//
// Modular by design: a site is a handler { id, match, render, submit?, index? }
// registered with registerSite(). Adding banking, stores, job boards or forums
// later is just another handler — the browser app and router need no changes.
//
// Public sites expose only public information. Anything private (a person's
// inbox) sits behind simulated authentication that checks real credentials the
// player must obtain in-game (e.g. by cracking the password). Nothing here
// touches a real network — it is all fictional, in-memory routing.

import {hashStr} from './rng.js';
import * as D from './data.js';
import { SOCIAL_HOST, SOCIAL_TAGLINE, socialProfile, socialProfiles, socialAction } from './social.js';
import { contactAction,contactStatus,coverageMarket,coverageCapacity,coverageSlots,coverageOffers,usableSummary,changeCoverage,businessPublic, reviewAverage, reviewPurchase, cityBulletin, followBusiness, checkoutCases, openCheckout, reconcileCheckout, clientOrders, auditStatus, referralChoices, requestIntroduction } from './business-public.js';
import * as C from './clock.js';
import {SYSTEM_INSTRUCTIONS,SYSTEM_GROUPS} from './program-library.js';
import {EXAMPLES} from './program-examples.js';
import {glsReference,madReference} from './gls-library.js';
import { hostingStatus, recordWebVisit } from './web-hosting.js';
import { publicReference } from './public-links.js';
import { SEARCH_CATEGORIES, SEARCH_PAGE_SIZE, categoryFor, rankSearch, resultExcerpt } from './search.js';
import { CRYPTO } from './crypto.js';
import { UNDERGROUND } from './underground.js';
import { FACTIONS, standingLabel } from './factions.js';
import {planTopics,planListings,managePlans,shopURL,siteURL,siteShows,updateSite} from './npc-planner.js';
import {inquiryMail,caseLimit,practiceBooks,shiftRate,termDays,leadRate,assistants,staffingAction,jobOpenings,searchOpenings,matchingOpenings,wantsLead,forwardOpening,updatePractice,policeDocket,dispatchArchive,dispatchHost,fileChronology,payAction,inquiryList,payCases,payStatus,payDocuments,isWorldReview,worldReviewChoices,observePublicReport,retainedPublicReport} from './investigations.js';
import {publicEvent} from './world-events.js';
import {sendPlayerMail,saveMailAttachment,mailReviewStatus} from './structured-mail.js';
import {composeMarkup} from './mail-composer.js';
import { PARTS, SLOTS } from './rig.js';
import { REPOSITORY_HOST,release,downloadRelease } from './software-repository.js';
import { communityReleases,downloadUtility,downloadUtilitySource } from './software-public.js';
import { packageVersions } from './software-state.js';

import { RENTAL_HOST, DISTRICTS, LOCATIONS } from './living.js';
import { STARTER_TERM,mortgageTerms,scheduledTotal,propertyCosts,MIN_MORTGAGE_SCORE } from './property.js';
import {COMMANDS,releaseFilter,installDepotFilter} from './commands.js';
import {METHOD_LESSONS,methodLesson,lessonProject} from './method-lessons.js';
export const POS_WIKI_HOST = 'help.pos.local';
export const SEARCH_HOST = 'webseek.net';
export const DIR_HOST = 'citydirectory.net';
export function newsHost(game) { return dispatchHost(game); }

const handlers = [];
export function registerSite(h) { handlers.push(h); }
export function hostOf(url) { return parseUrl(url).host; }

// ---- helpers ----
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function link(url, text, cls) { return `<a role="link" tabindex="0" class="wl${cls ? ' ' + cls : ''}" data-url="${esc(url)}">${esc(text)}</a>`; }

function parseUrl(raw) {
  let s = String(raw || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '');
  let query = Object.create(null), qs = '';
  const qi = s.indexOf('?');
  if (qi >= 0) { qs = s.slice(qi + 1); s = s.slice(0, qi); }
  const si = s.indexOf('/');
  let host = s, path = '/';
  if (si >= 0) { host = s.slice(0, si); path = s.slice(si) || '/'; }
  host = host.toLowerCase();
  if (qs) for (const kv of qs.split('&')) { if (!kv) continue; const i = kv.indexOf('='); const k = i < 0 ? kv : kv.slice(0, i); try { query[decodeURIComponent(k)] = decodeURIComponent((i < 0 ? '' : kv.slice(i + 1)).replace(/\+/g, ' ')); } catch { query[k] = (i < 0 ? '' : kv.slice(i + 1)); } }
  // The canonical url keeps the query string, so history/back-forward and
  // bookmarks round-trip a search or any parameterised page correctly.
  return { host, path, query, qs, url: host + (path === '/' ? '' : path) + (qs ? '?' + qs : '') };
}

// Which org (if any) answers on a host — by domain or by its public IP. Resolves
// live, so a bankrupt firm's site stops answering and a new firm's starts.
function orgForHost(game, host) {
  const ip = game.world.domains[host] || (game.world.nets[host] ? host : null);
  if (!ip) return null;
  const net = game.world.nets[ip];
  if (!net || !net.orgId) return null;
  return game.world.sim.orgs[net.orgId] || null;
}

// Coffee shop is an application-only guest connection, never a general LAN.
function coffeeAllowed(game,host){return host===RENTAL_HOST||host===game.world.sim.orgs[game.p.bank]?.domain||host===game.p.email?.split('@')[1];}
function coffeeSessions(game,host,sessions){return game.livingRestricted?.()&&!sessions[host]?.player?{}:sessions;}
registerSite({
  id:'rentals',match:(game,host)=>host===RENTAL_HOST?{}:null,
  index:()=>[{url:RENTAL_HOST,title:'Prestige Rentals',snippet:'Garage and housing rentals',text:'garage housing rent property'}],
  render(game,req){
    const homeless=game.s.living.housing==='street',garages=game.garageListings(),listings=homeless?[]:game.propertyListings();
    const garageRows=garages.map(q=>`<div class="wloan garage-listing" data-cost="${q.daily}" data-speed="0.056" data-capacity="0">${streetArt(q.id,true)}<b>Garage · ${esc(DISTRICTS[q.district])}</b><div>${esc(LOCATIONS[q.location].name)}</div><div class="lease-rate"><strong>${money(q.daily)}/day</strong> · ${money(q.price)} move-in (four days prepaid)</div><div class="wdim">56 kbps included wired internet · no servers · no monitoring slots</div><form data-action="rentgarage" class="winline"><input type="hidden" name="id" value="${esc(q.id)}"><button type="submit">Rent garage</button></form></div>`).join('');
    const active=game.s.coverage?.active||[],offers=homeless?[]:coverageOffers(game);
    const estimate=q=>{
      const slots=coverageSlots(q.speed),atRisk=Math.max(0,active.length-slots);
      const gross=active.concat(offers).slice(0,slots).reduce((v,x)=>v+x.fee,0);
      const cost=q.daily*4+(game.s.living.rentArrears||0)+(game.s.living.netArrears||0)+game.utilityMoveCost();
      return '<div class="coverage-quote">'+slots+' monitoring slot'+(slots===1?'':'s')+' · Up to $'+gross+'/day at current offers'+
        '<br>After rent '+money(gross-q.daily)+'/day before utilities'+
        (game.propertyOwned()?'':'<br>Move-in with bills '+money(cost))+
        (atRisk?'<br><strong>'+atRisk+' current agreements would pause</strong>':'')+'</div>';
    };
    const rentalRows=listings.map(q=>`<div class="wloan" data-cost="${q.daily}" data-speed="${q.speed}" data-capacity="${q.servers}"><b>${esc(q.name)} · ${esc(DISTRICTS[q.district])}</b><div>${esc(LOCATIONS[q.location].name)}</div><div class="lease-rate"><strong>${money(q.daily)}/day</strong> · ${money(4*q.daily)} move-in (four days prepaid)</div><div class="wdim">${q.speed} Mbps · ${q.power} W allowance · ${q.servers} server slots</div>${estimate(q)}<form data-action="rentproperty" class="winline"><input type="hidden" name="id" value="${esc(q.id)}"><input type="hidden" name="kind" value="${esc(q.kind)}"><button type="submit">Rent property</button></form></div>`).join('');
    const owned=game.propertyOwned?.(),mortgage=game.mortgageView?.();
    const current=owned?`<h2>Your property</h2><p>${esc(owned.name)} · equity ${money(mortgage.equity)} · outstanding ${money(mortgage.balance)}</p><p>Trade in your property toward another purchase or sell and relocate to a suitable rental.</p>`:'';
    const financeForms=q=>mortgageTerms(q).map(days=>{
      const {quote}=propertyCosts(game,q,true,days);
      return `<form data-action="mortgageproperty" class="winline"><input type="hidden" name="id" value="${esc(q.id)}"><input type="hidden" name="days" value="${days}"><button type="submit">Apply for mortgage · ${days} days · ${money(quote.payment)}/day</button><span>${money(quote.down)} down · ${money(scheduledTotal(quote))} total including down payment</span></form>`;
    }).join('');
    const sales=homeless?'':current+`<h2>Properties for sale</h2><p class="wdim">Mortgages: 20% down, 15% annual interest. Totals assume on-time payments. Minimum credit score ${MIN_MORTGAGE_SCORE}. Early principal payments allowed. ${owned?'':link(game.world.sim.orgs[game.p.bank].domain+'/loans','Check your bank’s Loans page for a personal estimate')}</p>${game.propertyForSale().filter(q=>q.id!==owned?.id).map(q=>`<div class="wloan"><b>${esc(q.name)}</b><div>${money(q.price)} · ${q.power} W · ${q.servers} slots · ${q.kind==='ownedHouse'?'56 kbps included wired · owner upgrades available':'owner selects connectivity'}</div><form data-action="buyproperty" class="winline"><input type="hidden" name="id" value="${esc(q.id)}"><button name="mode" value="cash" type="submit">Buy cash</button></form>${financeForms(q)}</div>`).join('')}`;
    const lease=game.s.living.lease,notice=lease?.decision?.action==='nonrenew'&&!lease.decision.moved?`<p class="werr">Your lease will not renew. Move before ${esc(C.fmt(lease.nextAt).date)}.</p>`:'';
    const compare='<div class="lease-tools"><label>Compare rentals <select data-lease-sort><option value="default">Listing order</option><option value="cost">Lowest daily rent</option><option value="speed">Fastest internet</option><option value="capacity">Most server slots</option></select></label><span class="wdim">Weekly leases · Four days prepaid</span></div>';
    return page(req,'Prestige Rentals',chrome(req,'Prestige Rentals',`<h1>${homeless?'Available rentals':'Find a property'}</h1><p class="wdim">${homeless?'Weekly leases, daily rent. Four days prepaid.':'Check equipment and connectivity allowances before moving.'}</p>${notice}${req.receipt?'<p class="rental-receipt" role="status">'+esc(req.receipt)+'</p>':''}${sales}${homeless?'':'<h2>Available rentals</h2><p>'+link(DIR_HOST+'/coverage','Review monitoring')+' · Estimates assume all available slots with current offers deliver daily. Fees vary and agreements last seven days.</p>'+compare}<div class="property-grid">${owned?'':garageRows}${owned?rentalRows.replaceAll('data-action="rentproperty"','data-action="sellproperty"').replaceAll('Rent property','Sell &amp; relocate'):rentalRows}</div>`));},
  submit(game,req,action,f){const r=action==='rentgarage'?game.livingGarage(f.id):action==='rentproperty'?game.livingRent(f.kind,f.id):action==='buyproperty'?game.propertyBuy(f.id,false):action==='mortgageproperty'?game.propertyBuy(f.id,true,Number(f.days??STARTER_TERM)):action==='sellproperty'?game.propertySell(f.id):null;return {goto:RENTAL_HOST,receipt:r?.err||r?.message};}
});
// Local, bundled documentation: no internet, authentication, discovery or host
// traffic. All references describe fictional Prestige OS features.
const WIKI_TOPICS=Object.freeze({
  'getting-started':{title:'Getting started',text:'Use the taskbar wireless icon to connect to coffee shop Wi-Fi. Browse Prestige Rentals for a garage, check the upfront and daily costs, and read your anonymous invitation in Mail. Choose an alias before accepting work. Start > Settings > Getting started and terminal tutorial provide optional guidance.'},
  'independent-operator':{title:'Independent operator',text:'After beginner work, choose commissions that suit your tools and skills. A stable connection and spare funds matter more than rushing into expensive hardware. Use Notebook to keep track of observations and Mail to follow up on legitimate investigation work. You can continue small jobs, research, develop utilities or take a different career path.'},
  'infrastructure':{title:'Infrastructure',text:'Plan equipment together with electrical capacity, connectivity, and property limits. Additional owned devices may run separate workloads. Monitor resource usage, maintenance costs and service exposure before expanding.'},
  'specialization':{title:'Specialization',text:'Possible paths include contract work, investigations, research, software development and owned infrastructure. None is mandatory. Choose work based on its stated requirements, available time and resources; avoid assuming a high security rating means high profit.'},
  'accessibility':{title:'Display & accessibility',text:'Open Start > Settings > Display & accessibility to choose text size, contrast and motion. Preferences are saved on this browser, not tied to your hardware. Reset display settings restores the defaults. Use Tab to reach controls and arrow keys to move among desktop icons or taskbar buttons. Search Start to switch to an open window or launch an app. Select the icon beside a window title for window controls. On a large screen, choose Tile left or Tile right to compare two windows. Escape closes desktop menus. On touch devices, the shell follows the visible keyboard viewport.'},
  'desktop':{title:'Prestige OS desktop',text:'Use Start to launch applications, pin shortcuts, save or log out. Desktop windows support minimize, maximize and close; the taskbar switches between them. Mobile uses touch-friendly window switching. File Explorer and Notepad respect the current computer and account permissions.'},
  'networking':{title:'Networking & sessions',text:'Living & Network and the wireless tray display available connections. The starter garage and Starter House have 56 kbps wired service. The benefactor’s Mail includes scan, nmap and LinkLab binaries. Save the attachments into Downloads, use a local administrator session, and move the three files to /bin with File Explorer or the mv command. Use the local root credential from Security; exit returns to your normal account. LinkLab analyzes local wireless signals; saved passes can reconnect when reception returns. Recovery restores standard utilities, not optional networking tools; recovery tools locates or requests the original attachments. Owners can buy faster service. The Network Map displays previously discovered computers and connections. Purchase ScanLAN through Accomplice to scan and visualize the selected shell’s currently reachable network. Launch it from Start and pin it if desired; ScanLAN observations are retained in Network Map. File-access and shell sessions have different permissions and capabilities; check the current terminal prompt.'},
  'hardware':{title:'Hardware & performance',text:'Hardware shows component compatibility, condition and power requirements. CPU and GPU affect different workloads, RAM limits simultaneous work, and connection speed affects transfers. Resource Monitor displays current resource allocations. Check component and property limits before buying equipment.'},
  'property':{title:'Property & utilities',text:'Prestige Rentals lists accommodation and move-in costs. Rentals include stated service and power allowances. Owned property can have separate electricity and internet accounts. Review balances, daily charges and notices; interruptions can stop workloads. Restricted coffee shop Wi-Fi can help restore services.'},
  'contracts':{title:'Contracts & investigations',text:'Accomplice and Contracts show available work, objectives and rewards. Starter assignments require ordinary tools. Security stars describe the target network, not guaranteed objective difficulty. Preserve evidence in local files and use Mail for investigation submissions. An accepted contract may become infeasible when the world changes; ordinary abandonment is available.'},
  'security':{title:'Security & recovery',text:'Network & Security shows owned-device exposure, observed incidents and response policies. Maintenance, backups and monitoring are optional preparations. Backups restore selected owned home files without rolling back the world, funds or credentials. Review actual notices and current service status before restarting a quarantined service.'},
  'terminal':{title:'Terminal reference',text:'Use help or help followed by a command name for a quick reference. Available commands depend on the current session and installed tools. The catalogue below lists available utilities and their usage.'},
  'method':{title:'Method language',text:'Editable Method programs use the same runtime as visual MAD Studio projects. The reference describes the language and its instruction set.'},
  'lessons':{title:'Method & Madness lessons',text:'Twelve optional editable projects, from your first program to scheduling and publishing.'},
  'method-errors':{title:'Method troubleshooting',text:'Read the original line, column or execution path. Check syntax and inputs before running again.'},
  'madness':{title:'MAD Studio / Madness',text:'Open an example project in MAD Studio, run a test, inspect output, and save a copy to edit. Visual and Method text modes share one runtime. Use the built-in debug tools and build packages when ready.'}
});
const WIKI_CATEGORIES=Object.freeze([
  ['Getting started',['getting-started','desktop','accessibility','networking','terminal']],
  ['Independent operator',['independent-operator','contracts','security']],
  ['Infrastructure',['infrastructure','hardware','property']],
  ['Specialization',['specialization','method','madness','lessons','method-errors']]
]);
const WIKI_RELATED=Object.freeze({
 'getting-started':['desktop','networking','property','contracts'],
 desktop:['terminal','getting-started','accessibility'],accessibility:['desktop','getting-started'],networking:['terminal','property','security'],
 'independent-operator':['contracts','hardware','specialization'],
 infrastructure:['hardware','property','security'],specialization:['contracts','method','madness','infrastructure'],
 hardware:['infrastructure','property'],property:['hardware','networking'],contracts:['independent-operator','terminal'],
 security:['networking','infrastructure'],terminal:['networking','method'],method:['terminal','madness','lessons','method-errors'],madness:['method','specialization','lessons'],'lessons':['method','madness','method-errors'],'method-errors':['method','lessons']
});
function wikiPath(id){return POS_WIKI_HOST+'/'+id;}
function wikiContents(){return WIKI_CATEGORIES.map(([category,ids])=>'<section class="wart"><h2>'+esc(category)+'</h2><ul>'+ids.map(id=>'<li>'+link(wikiPath(id),WIKI_TOPICS[id].title)+'</li>').join('')+'</ul></section>').join('');}
function wikiRelated(id){return '<h2>Related articles</h2><ul>'+ (WIKI_RELATED[id]||[]).map(key=>'<li>'+link(wikiPath(key),WIKI_TOPICS[key].title)+'</li>').join('')+'</ul>';}
function wikiArticleBody(id){
  const q=WIKI_TOPICS[id];if(!q)return '';
  let body='<h1>'+esc(q.title)+'</h1><p>'+esc(q.text)+'</p>';
  if(id==='terminal'){
    body+='<h2>Sell a digital checklist</h2><p>Open '+link(shopURL+'/manage','Planner Shop')+', choose a category and publish three steps. Type sales to see recent purchases or sales | grep webseek to check referrals.</p>';
    body+='<h2>Private investigations</h2><p>Open '+link(DIR_HOST+'/inquiries','City Directory private inquiries')+' to check a garage advance or accept a deposit review. Compare the dates and posting references in the two authorized extracts. Type inquiries in Terminal to list cases. The '+link(DIR_HOST+'/police','police records desk')+' also accepts citations from the Dispatch incident archive.</p><h3>File a chronology in Terminal</h3><p>Run <code>inquiries docket</code> to see requests. Use <code>inquiries archive | grep market</code> to narrow the archive by a word in the report. Open an article with <code>inquiries read REF</code>. Your reading history stays available through <code>inquiries police</code> even while disconnected.</p><p>Compare the incident and response times, including any date change. Run <code>inquiries cite DOCKET REF MINUTES unattributed</code> with your references and elapsed minutes. Use <code>none</code> when no response is recorded. Only cite what the records establish. Add <code>dispatch</code> to publish the timeline without your name in the next morning edition. Omit it to file with the records desk alone. Both pay $55.</p>';
    body+='<h2>Community filters</h2><p>On a full internet connection, open '+link(REPOSITORY_HOST+'/community','Software Depot')+' or type commands depot. Pick a release ID and install it under a short name. Installed commands work offline. To update a published copy, use commands upgrade followed by its command name and the newer release ID.</p><pre>commands get tidy tidy\ncommands get swap swap\necho coffee | tidy | swap</pre>';
    body+='<h2>Write a filter</h2><p>'+link(wikiPath('lesson/filters'),'Build TagLines in MAD Studio')+', '+link(wikiPath('lesson/deskbrief'),'turn the police docket into a digest')+' or use edit ~/upper.meth to write print(text.upper(stdin)), then run the commands below. Use commands filters to list installed filters. Filters accept up to 4096 characters and print up to 100 lines. Windows, system calls, prompts and waits require a standalone run.</p>'+
      '<pre>commands build Upper ~/upper.meth\ncommands install upper ~/Applications/Upper.pex\necho coffee | upper\ncommands source upper ~/copy.meth</pre>';
    body+='<h2>Working with text</h2><p>On your desktop, combine commands with a pipe. Put spaces around each operator. Use &gt; to replace a text file in your home folder or &gt;&gt; to append. Type pipes for more examples.</p>'+
      '<pre style="white-space:pre-wrap">receipts | grep -i rent &gt; ~/rent.txt\ncat ~/rent.txt | wc -l\nagenda &gt;&gt; ~/notes.txt</pre>'+
      '<h2>Following local businesses</h2><p>Open City Directory, choose Businesses, then Follow. Check Following for public reports, reviews and catalogue updates from the past week. With full internet access, try the following command.</p>'+
      '<pre style="white-space:pre-wrap">bulletin following | grep Catalogue</pre>';
    body+='<h2>Competing for monitoring work</h2><p>City Directory lists proposals under Monitoring. Sign before the decision date to win a seven-day term. Follow a business for bid and award notices in Mail.</p><pre>coverage rivals | grep bid\nbulletin following | grep Monitoring</pre>';
    body+='<h2>Personal shortcuts</h2><p>Use export PROMPT=compact to leave more room for typing or export PROMPT=clock for city time. Use unset PROMPT to restore the full prompt. Save a read-only command under a short name, including pipelines that use installed filters. Type alias to list shortcuts or unalias rent to remove one. Output files are chosen when you use the shortcut.</p>'+
      '<pre style="white-space:pre-wrap">alias rent="receipts | grep -i rent"\nrent &gt; ~/rent.txt\nwhich wc\ntype rent</pre>';
    body+='<h2>Editing text and selecting fields</h2><p>Set a folder for this terminal. Enter the first two commands, then type the two rows in the editor. Save with Ctrl+S and close with Escape. Use Save a copy if another window changed the document.</p>'+
      '<pre style="white-space:pre-wrap">export DIR="$HOME"\nedit "$DIR/stock.txt"</pre>'+
      '<pre>oats,5\ncoffee,2</pre>'+
      '<p>Print the first field in alphabetical order with line numbers.</p><pre style="white-space:pre-wrap">cat "$DIR/stock.txt" | cut -d , -f 1 | sort | nl</pre>'+
      '<p>Use env to inspect values and unset DIR to forget one. Double quotes allow expansion. Single quotes keep the dollar sign literal. Variables last until this terminal closes and are separate for each user. Use variables with text commands, cd, stat and edit.</p>'+
      '<h2>Memory and programs</h2><p>Use ps, free or top for a snapshot of this computer. Use top -w for a live view and pause or resume controls. Press Q to close it. Run programs to list Method runs. For a local run numbered 3, try programs pause 3 and programs resume 3. After it finishes, save the output with the following command.</p>'+
      '<pre style="white-space:pre-wrap">output 3 &gt; ~/results.txt</pre>';
    const groups={files:'Files',system:'System',net:'Networking',game:'Work'};
    for(const [group,label] of Object.entries(groups)){
      body+='<h2>'+esc(label)+'</h2><table class="wtable"><tr><th>Syntax</th><th>Description</th></tr>'+Object.entries(COMMANDS).filter(([,cmd])=>cmd.group===group).map(([name,cmd])=>'<tr><td><code>'+esc(cmd.usage||name)+'</code></td><td>'+esc(cmd.help)+(cmd.item?' · Requires installed tool.':'')+'</td></tr>').join('')+'</table>';
    }
  }else if(id==='method'){
    body+='<pre style="white-space:pre-wrap">'+esc(glsReference())+'</pre><h2>Related</h2><p>'+link(wikiPath('madness'),'MAD Studio / Madness')+'</p>';
  }else if(id==='lessons'){
    body+=METHOD_LESSONS.map(l=>'<div class="wresult">'+link(wikiPath('lesson/'+l.id),l.title,'wrtitle')+'<p>'+esc(l.summary)+'</p></div>').join('');
  }else if(id==='method-errors'){
    body+='<h2>Syntax and compilation</h2><p>Check matching end statements, quotes, parentheses, function names and argument counts. The compiler reports line and column.</p><h2>Runtime errors</h2><p>Inspect the reported execution path and variables. Assign variables before reading them, check inputs and structured result.ok before accessing result.value, and handle missing or inaccessible files.</p><h2>Resource and scheduling limits</h2><p>Close unused applications if memory is insufficient. Reduce loops or data size if the engine limit is reached. Unattended runs cannot request interactive input. Stopping a program retains completed file operations.</p>';
  }else if(id==='madness'){
    body+='<pre style="white-space:pre-wrap">'+esc(madReference())+'</pre><h2>Example projects</h2>'+Object.values(EXAMPLES).map(name=>'<p>'+esc(name)+'</p>').join('')+'<p>'+link(wikiPath('method'),'Method language reference')+'</p>';
  }
  return body+wikiRelated(id);
}
function renderPosWiki(req){
  const query=String(req.query.q||'').trim().slice(0,120);
  const id=req.path.slice(1).replace(/\/$/,'');
  const search='<form class="wform" data-action="wiki-search"><label>Search POS Wiki<input name="q" maxlength="120" value="'+esc(query)+'"></label><button type="submit">Search</button></form>';
  let body='',title='POS Wiki',ok=true;
  if(query){
    const terms=query.toLowerCase().split(/\s+/);
    const matches=[...Object.entries(WIKI_TOPICS),...METHOD_LESSONS.map(l=>['lesson/'+l.id,{title:l.title,text:l.summary+' '+l.exercise}])].filter(([key,q])=>{
      const extra=key==='terminal'?Object.entries(COMMANDS).map(([name,cmd])=>name+' '+cmd.usage+' '+cmd.help).join(' '):key==='method'?glsReference():key==='madness'?madReference():'';
      const text=(q.title+' '+q.text+' '+extra).toLowerCase();return terms.every(t=>text.includes(t));
    });
    title='Wiki search';body='<h1>Search results</h1><p>'+esc(query)+'</p>'+ (matches.map(([key,q])=>'<div class="wresult">'+link(wikiPath(key),q.title,'wrtitle')+'<p>'+esc(q.text)+'</p></div>').join('')||'<p>No matching articles. Try a different term.</p>');
  }else if(!id){
    body='<h1>POS Wiki</h1><p>Official Prestige OS documentation. A superior computing experience.</p><h2>Contents</h2>'+wikiContents();
  }else if(id.startsWith('lesson/')&&methodLesson(id.slice(7))){const l=methodLesson(id.slice(7)),p=lessonProject(l.id);title=l.title+' — POS Wiki';body='<h1>'+esc(l.title)+'</h1><p>'+esc(l.summary)+'</p><h2>Example</h2><pre style="white-space:pre-wrap">'+esc(p?.source||'')+'</pre><h2>Try it</h2><p>'+esc(l.exercise)+'</p>'+(l.id==='filters'?'<pre style="white-space:pre-wrap">commands install taglines ~/Applications/TagLines.pex\ncommands filters\necho coffee | taglines prefix=order- | sort\nalias report="receipts | head -n 5 | taglines"\nreport &gt; ~/report.txt</pre>':l.id==='deskbrief'?'<h2>First build</h2><pre style="white-space:pre-wrap">commands install deskbrief ~/Applications/DeskBrief.pex\ninquiries docket | deskbrief | sort &gt; ~/digest\ncat ~/digest</pre><h2>After rebuilding</h2><pre style="white-space:pre-wrap">commands update deskbrief ~/Applications/DeskBrief.pex\ninquiries docket | deskbrief | sort</pre><p>Only requests marked Open $55 appear. To check the original times, use <code>inquiries docket</code>. A saved digest is a copy and stays unchanged when the docket changes.</p>':'')+'<form data-action="wiki-lesson" class="wform"><input type="hidden" name="id" value="'+esc(l.id)+'"><button type="submit">Open editable lesson in MAD Studio</button></form><p>'+link(wikiPath('lessons'),'All lessons')+'</p>'; 
  }else if(Object.hasOwn(WIKI_TOPICS,id)){title=WIKI_TOPICS[id].title+' — POS Wiki';body=wikiArticleBody(id);}
  else{title='Article not found';ok=false;body='<h1>Article not found</h1><p>'+link(POS_WIKI_HOST,'Return to contents')+'</p>';}
  return page(req,title,chrome(req,'POS Wiki',search+body+'<p class="wdim">Locally installed documentation · Prestige Systems</p>',link(POS_WIKI_HOST,'Contents')+' · '+link(wikiPath('terminal'),'Terminal')+' · '+link(wikiPath('method'),'Method')+' · '+link(wikiPath('madness'),'Madness')),{local:true,ok,bookmarkable:ok});
}

// ---- public router API ----
export function resolve(game, url, sessions = {}, receipt = null) {
  const req = parseUrl(url);
  if(req.host===POS_WIKI_HOST){
    req.theme='wiki';
    return {...renderPosWiki(req),icon:siteMark('wiki',req.host)};
  }
  req.receipt = receipt;
  req.sessions = coffeeSessions(game,req.host,sessions);
  if(!game.livingOnline())return page(req,'Offline',chrome(req,'PRESTIGE OS / OFFLINE','<p>Click the wireless icon in the taskbar to establish an internet connection.</p><p>'+link(POS_WIKI_HOST+'/networking','Read offline connection help')+'</p>'),{bookmarkable:false,ok:false});
  if(game.livingRestricted?.()&&!coffeeAllowed(game,req.host)){
    req.theme='guest';
    const bank=game.world.sim.orgs[game.p.bank],mail=game.p.email?.split('@')[1];
    const destinations=[link(RENTAL_HOST,'Browse rentals'),bank&&link(bank.domain,bank.name),mail&&link(mail,'Webmail')];
    return page(req,'Guest access restricted',chrome(req,'Coffee shop Wi-Fi',
      '<div class="guest-pass"><small>GUEST NETWORK</small><h1>Welcome in.</h1><p>Only rental listings, personal banking and mail are available.</p><nav>'+destinations.filter(Boolean).join('')+'</nav>'+link(POS_WIKI_HOST,'Read POS Wiki offline')+'</div>'),
      {theme:'guest',icon:siteMark('guest',req.host),bookmarkable:false,ok:false});
  }
  if (!req.host) return page(req, 'Bad Connection', `<div class="wpad"><p class="wdim">Type an address, or search.</p></div>`);
  const status=hostingStatus(game,req.host);
  if(!status.ok)return offline(req,status.managed);
  if(status.managed&&status.host!==req.host){req.host=status.host;req.url=status.host+(req.path==='/'?'':req.path)+(req.qs?'?'+req.qs:'');}
  for (const h of handlers) {
    const ctx = h.match(game, req.host);
    if (ctx) {
      req.ctx=ctx;
      req.theme=h.id;
      const p=h.render(game,req);
      p.host=req.host;
      p.url=req.url;
      p.theme=h.id;
      p.icon=siteMark(h.id,ctx.org?.domain||req.host,ctx.org);
      if(p.ok){recordWebVisit(game,status);const ref=publicReference(game,req.url);if(ref&&ref.kind!=='status post')p.body+='<div class="wpad">'+link(SOCIAL_HOST+'?share='+encodeURIComponent(ref.url),'Share on Statusphere')+'</div>';} return p; }
  }
  return offline(req);
}

export function submit(game, host, action, fields, sessions = {}) {
  if(host===POS_WIKI_HOST&&action==='wiki-lesson'){const l=methodLesson(fields?.id);return l?{goto:wikiPath('lesson/'+l.id),openLesson:l.id}:{goto:wikiPath('lessons')};}
  if(host===POS_WIKI_HOST)return {goto:POS_WIKI_HOST+(action==='wiki-search'?'?q='+encodeURIComponent(String(fields?.q||'').trim().slice(0,120)):'')};
  if(!game.livingOnline()||game.livingRestricted?.()&&!coffeeAllowed(game,host))return {goto:host};
  sessions=coffeeSessions(game,host,sessions);
  const status=hostingStatus(game,host);if(!status.ok)return {goto:host};
  if(status.managed)host=status.host;
  for (const h of handlers) {
    const ctx = h.match(game, host);
    if (ctx && h.submit) return h.submit(game, { host, ctx, sessions }, action, fields) || { goto: host };
  }
  return { goto: host };
}

function searchIndex(game) {
  let out = [];const availability=new Map();
  const online=url=>{const host=hostOf(url);if(!availability.has(host))availability.set(host,hostingStatus(game,host).ok);return availability.get(host);};
  for (const h of handlers) if (h.index) { try { out = out.concat((h.index(game) || []).filter(e=>online(e.url)).map(e=>({...e,category:e.category||categoryFor(h.id,e.url)}))); } catch { } }
  return out;
}

function page(req, title, body, extra) { return { ok: true, title, body, host:req.host, url:req.url, bookmarkable: true, ...extra }; }
function offline(req,managed=false) {
  if(managed)return page(req,'Service unavailable','<div class="wpad"><h1>Service unavailable</h1><p>'+esc(req.host)+' is offline. Try again later.</p></div>',{ok:false,bookmarkable:false});
  return { ok: false, title: 'Not found', host: req.host, url: req.url, bookmarkable: false,
    body: `<div class="wpad"><h1>This site can't be reached</h1><p class="wdim">${esc(req.host)} did not respond. The address may be wrong, or the site may no longer exist.</p></div>` };
}
// Closed set of local vector marks. Neither the address nor a resident's
// content can supply markup, styles or image URLs.
const marks={
 search:['#2354cb','M16 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 14l7 7M6 9h6M9 6v6'],
 rentals:['#a44321','M2 11L12 3l10 8M5 10v11h14V10M9 21v-7h6v7'],
 directory:['#166254','M2 21h20M5 17V9m5 8V9m4 8V9m5 8V9M2 6h20L12 2Z'],
 bank:['#164674','M2 18L10 4l4 7m-5 7 7-13 6 13M3 21h18'],
 news:['#292722','M5 4h16v15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9h3v10M9 8h8M9 12h4v5H9ZM17 12v5'],
 consensus:['#783acc','M20 12a8 8 0 1 1-8-8m5-2v6m-3-3h6M3 18c6 1 15-4 18-9'],
 packages:['#4458c8','M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5M12 12v10M7 5l10 5'],
 mail:['#1e65b4','M2 5h20v14H2ZM3 6l9 7 9-7'],
 exchange:['#146755','M3 6h12l4 4M21 18H9l-4-4M16 3l4 3-4 3M8 15l-4 3 4 3M8 12h8'],
 relay:['#3f5433','M3 7h5v10H3M21 7h-5v10h5M6 12h12'],
 'rebyte.market':['#81522a','M20 9a8 8 0 1 0 0 6M20 3v6h-6M8 12h7'],
 'circuitdirect.shop':['#ad3515','M13 2 4 14h7l-1 8 10-13h-8Z'],
 guest:['#78452d','M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M7 3v2m5-2v2'],
 wiki:['#32567c','M12 7Q7 3 2 5v14q5-2 10 2 5-4 10-2V5q-5-2-10 2v14']
};
const tradeMarks={
 clinic:'M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z',
 tech:'M8 5 2 12l6 7M16 5l6 7-6 7M14 3l-4 18',
 logistics:'M2 6h13l7 6-7 6H2M6 12h14',
 retail:'M4 8h16l1 13H3ZM8 10V7a4 4 0 0 1 8 0v3',
 school:'M2 8l10-5 10 5-10 5ZM6 11v6l6 3 6-3v-6M22 8v8',
 law:'M12 3v17M5 6h14M7 21h10M5 6l-3 8h6ZM19 6l-3 8h6Z',
 utility:'M12 2C9 7 4 11 4 15a8 7 0 0 0 16 0c0-4-5-8-8-13ZM8 15l3 3',
 news:marks.news[1]
};
function siteMark(theme,host,org){
 const seed=hashStr(host);
 const trade=org&&Object.hasOwn(tradeMarks,org.kind)?org.kind:'retail';
 const [color,path]=Object.hasOwn(marks,theme)?marks[theme]:
   [['#9b3825','#1c5563','#604080','#20588c','#835820','#295c40'][seed%6],tradeMarks[trade]];
 return `<svg class="site-mark" aria-hidden="true" viewBox="0 0 32 32" width="32" height="32"><rect width="32" height="32" rx="${org?3+seed%13:9}" fill="${color}"/><path transform="translate(4 4)" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="${path}"/></svg>`;
}
// Public comparison state travels with the page, independent of referrals.
function openingsURL(query,domains=[],page=1){
 const params=[];
 if(query)params.push('q='+encodeURIComponent(query));
 if(domains.length)params.push('compare='+encodeURIComponent(domains.join(',')));
 if(page>1)params.push('page='+page);
 return DIR_HOST+'/openings'+(params.length?'?'+params.join('&'):'');
}
function employmentDesk(game,req){
 const all=jobOpenings(game),q=(req.query.q||'').trim().slice(0,60);
 const results=searchOpenings(all,q);
 const requested=[...new Set((req.query.compare||'').split(',').filter(Boolean))].slice(0,2);
 const selected=requested.map(domain=>all.find(o=>o.domain===domain)).filter(Boolean);
 const domains=selected.map(o=>o.domain);
 const pages=Math.max(1,Math.ceil(results.length/12));
 const current=Math.min(pages,Math.max(1,parseInt(req.query.page,10)||1));
 const start=(current-1)*12;
 const toggle=o=>{
  const chosen=domains.includes(o.domain);
  if(!chosen&&domains.length===2)return '';
  const next=chosen?domains.filter(d=>d!==o.domain):[...domains,o.domain];
  return link(openingsURL(q,next,current),chosen?'Remove':'Compare','desk-toggle');
 };
 const pager=pages>1?'<nav class="desk-pages" aria-label="Employer pages">'+
  (current>1?link(openingsURL(q,domains,current-1),'Previous'):'')+
  '<span>Page '+current+' of '+pages+'</span>'+
  (current<pages?link(openingsURL(q,domains,current+1),'Next'):'')+'</nav>':'';
 const compare=selected.map(o=>{
  const org=game.world.sim.orgs[o.id],bank=org.kind==='bank';
  const online=hostingStatus(game,o.domain).ok;
  const avg=reviewAverage(game,o.id);
  const reviews=avg===null?'No ratings':avg.toFixed(1)+' / 5 · '+businessPublic(game,o.id).reviews.length+' reviews';
  return '<article><header>'+link(o.domain,o.name)+toggle(o)+'</header><small>'+esc(org.label)+'</small>'+
   '<p>'+esc(o.roles.join(' · '))+'</p>'+
   (!online?'<span>Website unavailable</span>':bank?link(o.domain,'Bank website'):
    '<div>'+link(o.domain+'/team','Team ('+org.employees.length+')')+' · '+link(o.domain+'/reviews',reviews)+'</div>')+'</article>';
 }).join('');
 const cards=results.slice(start,start+12).map(o=>
  '<article><h2>'+link(o.domain,o.name)+'</h2><p>'+esc(o.roles.join(' · '))+'</p>'+
  '<footer><small>'+esc(o.domain)+'</small>'+toggle(o)+'</footer></article>').join('');
 const search='<form class="wform" data-action="opening-search"><input type="hidden" name="compare" value="'+esc(domains.join(','))+'">'+
  '<input aria-label="Role or employer" name="q" maxlength="60" placeholder="Role or employer" value="'+esc(q)+'"><button type="submit">Search</button></form>';
 const body=(requested.length>domains.length?'<p role="status">A selected employer is no longer listed.</p>':'')+
  (compare?'<section class="desk-compare"><h2>Compare employers</h2><div>'+compare+'</div>'+
   (domains.length===1?'<p>Choose another employer below or search for a second listing.</p>':link(openingsURL(q,[],current),'Clear comparison'))+'</section>':'')+
  '<div class="desk-results"><span>'+results.length+' of '+all.length+' employers</span>'+
  (q?link(openingsURL('',domains),'All employers'):'')+link(DIR_HOST+'/inquiries','Private client requests')+'</div>'+
  pager+'<div class="employment-list desk-list">'+cards+'</div>'+
  (cards?pager:'<p>No listings match this search. Try a role or part of a business name.</p>');
 return {search,body};
}

function chrome(req,brand,inner,nav){
 const org=req.ctx?.org,theme=req.theme;
 const family=org&&theme==='business'?(['school','law','news'].includes(org.kind)?'editorial':['clinic','utility'].includes(org.kind)?'service':org.kind==='tech'?'studio':'store'):'';
 const badge=theme?siteMark(theme,org?.domain||req.host,org):'';
 const footer=org?`<footer class="company-foot"><b>${esc(org.name)}</b> · ${esc(org.label)} · ${esc(org.domain)}${theme==='business'?' · '+link(org.domain+'/contact','Contact us'):''}</footer>`:'';
 return `<div class="wsite" data-family="${family}"><div class="wbar"><span class="site-brand">${badge}${esc(brand)}</span>${nav?`<span class="wnav">${nav}</span>`:''}</div><div class="wbody">${inner}</div>${footer}</div>`;
}

// Small illustrated streetscapes use only fixed colours and seeded geometry.
function streetArt(seed,garage=false){
 return `<div class="city-art" data-skyline="${hashStr(String(seed))}" data-garage="${garage}" aria-hidden="true"></div>`;
}
// Scenery is drawn by the browser, keeping repeated vector markup off the wire.
export function drawStreetArt(root){
 for(const frame of root.querySelectorAll('[data-skyline]')){
   frame.innerHTML=skyline(Number(frame.dataset.skyline)>>>0,frame.dataset.garage==='true');
 }
}
function skyline(n,garage){
 const [sky,far,near,wall]=[['#f4d1a0','#b97e61','#754737','#fff2d0'],['#c7e1dc','#76a6a4','#25505a','#ffefd2'],['#dbd8ec','#9990b9','#403968','#ffe3c8'],['#ffdfbe','#d19275','#813e30','#fff8e9']][n%4];
 const buildings=Array.from({length:15},(_,i)=>{
   const x=i*24-8,y=23+((n>>>(i%20))+i*17)%47;
   return `<path d="M${x} 112V${y}h21V112Z" fill="${far}"/><path d="M${x+5} ${y+6}h10m-10 6h10m-10 6h10" stroke="${sky}" stroke-width="2"/>`;
 }).join('');
 const roof=garage?`<g transform="translate(${65+n%82} 0)"><path d="M0 110V61L65 30l65 31v49Z" fill="${wall}"/><path d="M-6 62 65 28l71 34M20 110V67h90v43" fill="none" stroke="${near}" stroke-width="6"/><path d="M25 75h80m-80 8h80m-80 8h80m-80 8h80" stroke="${far}" stroke-width="3"/><circle cx="65" cy="51" r="5" fill="${near}"/></g>`:'';
 return `<svg class="street-art" viewBox="0 0 340 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="340" height="120" fill="${sky}"/><circle cx="${35+n%270}" cy="36" r="21" fill="#fff9de"/>${buildings}<path d="M0 90Q60 68 141 90T340 82V120H0" fill="${near}"/>${roof}<path d="M0 111h340" stroke="${near}" stroke-width="5"/></svg>`;
}

// ===================== search engine =====================
registerSite({
  id: 'search',
  match: (game, host) => host === SEARCH_HOST ? {} : null,
  render(game, req) {
    const q=(req.query.q||'').trim().slice(0,200);
    const category=Object.hasOwn(SEARCH_CATEGORIES,req.query.category)?req.query.category:'all';
    const sort=req.query.sort==='recent'?'recent':'relevance';
    const url=(cat=category,order=sort,p=1)=>SEARCH_HOST+'?q='+encodeURIComponent(q)+'&category='+cat+'&sort='+order+'&page='+p;
    const box='<form data-action="search" class="wsearch"><input name="q" value="'+esc(q)+'" maxlength="200" aria-label="Search the net" placeholder="Search the net" autocomplete="off"><input type="hidden" name="category" value="'+category+'"><input type="hidden" name="sort" value="'+sort+'"><button type="submit">Search</button></form>';
    if(!q){
      const sites=[[DIR_HOST,'City Directory'],[SOCIAL_HOST,'Statusphere'],[REPOSITORY_HOST,'Software Depot'],[newsHost(game),'The Dispatch'],['rebyte.market','ReByte'],['circuitdirect.shop','CircuitDirect']];
      const shortcuts=sites.map(([url,title],i)=>{
        const theme=['directory','consensus','packages','news','rebyte.market','circuitdirect.shop'][i];
        return '<a class="wl" role="link" tabindex="0" data-url="'+esc(url)+'">'+siteMark(theme,url)+esc(title)+'</a>';
      }).join('');
      return page(req,'WebSeek',chrome(req,'WebSeek','<div class="whome seek-home"><div class="wlogo">Web<span>Seek</span></div>'+box+'<p class="wdim">Try a name, an exact phrase in quotes, or site:softwaredepot.net.</p><nav>'+shortcuts+'</nav></div>'));
    }
    const found=rankSearch(searchIndex(game),q,{category,sort});
    const pages=Math.max(1,Math.ceil(found.total/SEARCH_PAGE_SIZE));
    const current=Math.max(1,Math.min(pages,Math.floor(Number(req.query.page)||1)));
    const from=(current-1)*SEARCH_PAGE_SIZE;
    const tabs=Object.entries(SEARCH_CATEGORIES).map(([id,name])=>id===category?'<strong>'+esc(name)+' ('+(found.counts[id]||0)+')</strong>':link(url(id,sort),name+' ('+(found.counts[id]||0)+')')).join(' · ');
    const controls='<p>'+tabs+'</p><p class="wdim">Sort: '+(sort==='relevance'?'<strong>Relevance</strong>':link(url(category,'relevance'),'Relevance'))+' · '+(sort==='recent'?'<strong>Newest</strong>':link(url(category,'recent'),'Newest'))+'</p>';
    const rows=found.results.slice(from,from+SEARCH_PAGE_SIZE).map(e=>'<div class="wresult">'+link(e.url,e.title,'wrtitle')+'<div class="wrurl">'+esc(e.url)+'</div><div class="wdim">'+esc(SEARCH_CATEGORIES[e.category])+(Number.isFinite(e.minute)?' · '+esc(C.fmt(e.minute).long):'')+(e.complete?'':' · Partial match')+'</div><div class="wrsnip">'+esc(resultExcerpt(e,q))+'</div></div>').join('');
    const pagination=found.total?'<p class="wdim">Showing '+(from+1)+'–'+Math.min(from+SEARCH_PAGE_SIZE,found.total)+' of '+found.total+' results · Page '+current+' of '+pages+'</p><p>'+(current>1?link(url(category,sort,current-1),'Previous')+' · ':'')+(current<pages?link(url(category,sort,current+1),'Next'):'')+'</p>':'<p class="wdim">No results for "'+esc(q)+'". Try fewer terms, another category or a different site.</p>';
    return page(req,q+' — WebSeek',chrome(req,'WebSeek',box+controls+'<div class="wresults">'+rows+pagination+'</div>'));
  },
  submit(game,req,action,f){
    if(action!=='search')return {goto:SEARCH_HOST};
    const category=Object.hasOwn(SEARCH_CATEGORIES,f.category)?f.category:'all';
    const sort=f.sort==='recent'?'recent':'relevance';
    return {goto:SEARCH_HOST+'?q='+encodeURIComponent(String(f.q||'').trim().slice(0,200))+'&category='+category+'&sort='+sort};
  }
});

const siteEditor=DIR_HOST+'/publisher';
function siteIndex(g){
 const s=g.s.businessSite;
 return s?.live?[{url:siteURL(s),title:s.title,snippet:s.intro,text:s.title+' '+s.intro+' '+s.note+' local business',minute:s.posted}]:[];
}
function businessPage(g,s,preview=false){
 const ad=g.s.investigations?.practice;
 const plans=planListings(g).filter(x=>x.live&&(preview||siteShows(s,'plans',g.clock.min)));
 return '<article class="local-site" data-design="'+esc(s.theme)+'">'+
  '<header><small>'+esc(g.world.sim.town)+' / Independent</small><h1>'+esc(s.title)+'</h1><p>'+esc(s.intro)+'</p></header>'+
  '<section class="local-update"'+(s.note?'':' hidden')+'><small>From the desk</small><p>'+esc(s.note)+'</p></section>'+
  '<div class="local-offers">'+
  (ad?.live&&(preview||siteShows(s,'practice',g.clock.min))?'<section data-offer="practice"'+(siteShows(s,'practice',g.clock.min)?'':' hidden')+'><small>Investigations</small><h2>'+link(DIR_HOST+'/classifieds',ad.name)+'</h2><p>Deposit verification · $'+ad.fee+' per review</p></section>':'')+
  plans.map(x=>'<section data-offer="plans"'+(siteShows(s,'plans',g.clock.min)?'':' hidden')+'><small>'+esc(planTopics[x.topic])+' / $'+x.price+'</small><h2>'+link(shopURL+'?topic='+x.topic,x.title)+'</h2><p>'+esc(x.steps[0])+'</p></section>').join('')+
  '</div></article>';
}
function publisher(g,req){
 const s=g.s.businessSite||{theme:'grove',show:'all',title:'Your business',intro:'Introduce your work',note:'',live:true,posted:g.clock.min};
 const options=(k,items)=>Object.entries(items).map(([value,label])=>'<option value="'+value+'"'+(s[k]===value?' selected':'')+'>'+label+'</option>').join('');
 const version='<input type="hidden" name="version" value="'+(s.version||0)+'">';
 return '<h1>Business page</h1>'+(req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'')+
  (s.version?'<p>'+(s.live?link(siteURL(s),siteURL(s)):'Offline')+' · This edition · '+s.visits+' visits ('+(s.socialVisits||0)+' via Statusphere) · '+s.sales+' sales · '+s.requests+' requests</p>':'')+
  '<div class="local-layout"><form class="wform local-editor" data-action="site-publish">'+version+
  '<label>Permanent address · citydirectory.net/sites/<input required name="slug" maxlength="30" placeholder="river-studio" value="'+esc(s.slug||'')+'"'+(s.slug?' readonly':'')+'></label>'+
  '<label>Name<input required name="title" maxlength="48" value="'+esc(s.version?s.title:'')+'"></label>'+
  '<label>Introduction<input required name="intro" maxlength="140" value="'+esc(s.version?s.intro:'')+'"></label>'+
  '<label>Update<textarea rows="4" name="note" maxlength="600">'+esc(s.note)+'</textarea></label>'+
  '<label>Design<select name="theme">'+options('theme',{grove:'Grove',press:'Press',dusk:'Dusk'})+'</select></label>'+
  '<label>Feature live offers<select name="show">'+options('show',{all:'All offers',plans:'Planner Shop',practice:'Investigations',none:'No offers'})+'</select></label>'+
  '<button type="submit">Publish edition</button></form><div><small>Preview</small>'+businessPage(g,{...s,live:true},true)+'</div></div>'+
  '<p>Each edition starts new visit and referral counts. Manage your offers in '+link(DIR_HOST+'/classifieds','Classifieds')+'.</p>'+
  (s.version&&s.live?'<form class="wform" data-action="site-close">'+version+'<button type="submit">Take page offline</button> Listings stay active.</form>':'');
}
// ===================== directory (white pages) =====================
registerSite({
  id: 'directory',
  match: (game, host) => host === DIR_HOST ? {} : null,
  index: (game) => [...siteIndex(game),{url:DIR_HOST+'/coverage',title:'Review monitoring',snippet:'Seven-day business agreements for public review reports.',text:'review monitoring coverage contract business reports wired'},{url:DIR_HOST+'/openings',title:'City Employment Desk',snippet:'Local employers accepting applications',text:'jobs vacancies employment hiring openings careers'},{ url: DIR_HOST, title: 'City Directory', snippet: 'Residents and businesses of ' + game.world.sim.town + '.', text: 'directory white pages residents businesses people phone listings' }, ...(game.s.investigations?.practice?.live?[{url:DIR_HOST+'/classifieds',title:game.s.investigations.practice.name,text:'Private investigator deposit verification employment records',snippet:'Deposit review · $'+game.s.investigations.practice.fee}]:[]),...planListings(game).filter(x=>x.live).map(x=>({url:shopURL+'?topic='+x.topic,title:x.title+' — '+game.p.user+'’s Planner Shop',text:'Personal Planner checklist '+planTopics[x.topic]+' '+x.steps[0],snippet:planTopics[x.topic]+' · $'+x.price,minute:x.posted})),...game.world.sim.order.map(id=>game.world.sim.people[id]).filter(p=>p?.full).map(p=>({url:DIR_HOST+'/person/'+p.id,title:p.full+' — City Directory',text:p.full+' '+(employerName(game.world.sim,p)||'')+' '+(p.employer?roleName(p):'')+' '+(p.email||''),snippet:employerName(game.world.sim,p)?'Works at '+employerName(game.world.sim,p):'Public resident listing'}))],
  render(game, req) {
    const sim = game.world.sim;
    const brand = 'City Directory';
    const count=Number(!!openCheckout(game))+clientOrders(game).filter(a=>auditStatus(game,a)==='Open').length;
    const nav = link(DIR_HOST, 'Home') + ' · ' + link(DIR_HOST + '/orgs', 'Businesses') + ' · ' + link(DIR_HOST + '/people', 'Residents')+' · '+link(DIR_HOST+'/openings','Openings')+' · '+link(DIR_HOST+'/bulletin','Bulletin')+' · '+link(DIR_HOST+'/following','Following')+' · '+link(DIR_HOST+'/work',count?'Work orders ('+count+')':'Work orders')+' · '+link(DIR_HOST+'/inquiries','Private inquiries')+' · '+link(DIR_HOST+'/police','Police evidence')+' · '+link(DIR_HOST+'/classifieds','Classifieds')+' · '+link(DIR_HOST+'/coverage','Monitoring');
    const site=game.s.businessSite;
    if(req.path==='/publisher')return page(req,'Business page',chrome(req,brand,publisher(game,req),nav));
    if(req.path.startsWith('/sites/')){
      if(!site?.live||siteURL(site)!==DIR_HOST+req.path)return page(req,'Page unavailable',chrome(req,brand,'<p>This business page is offline.</p>',nav));
      return page(req,site.title,businessPage(game,site)+'<p>'+link(DIR_HOST,'City Directory')+' · '+link(siteEditor,'Edit page')+'</p>');
    }
    const followButton=o=>{
      if(o.kind==='bank'||!o.domain)return '';
      const following=game.p.followedBusinesses?.includes(o.id);
      return `<form data-action="directory-follow" class="winline"><input type="hidden" name="id" value="${esc(o.id)}"><input type="hidden" name="follow" value="${following?'no':'yes'}"><button type="submit" aria-label="${following?'Unfollow':'Follow'} ${esc(o.name)}">${following?'Unfollow':'Follow'}</button></form>`;
    };
    const work=openCheckout(game);
    const alert=work?'<div class="city-report"><div>Open · $'+work.fee+'</div><div>'+link(DIR_HOST+'/work?id='+work.id,'Checkout help requested by '+work.name)+'</div></div>':'';
    const feed=(only,limit)=>cityBulletin(game,only).slice(0,limit).map(row=>{
      const d=C.fmt(row.minute);
      return `<article class="city-report"><div><small>${esc(row.source)}</small><br>${esc(d.date+' '+d.time)}</div><div><strong>${link(row.url,row.name)}</strong><p>${esc(row.text)}</p></div></article>`;
    }).join('')||'<p class="wdim">No public updates in the last seven days.</p>';
    if(req.path==='/classifieds'||req.path==='/classifieds/manage'){
      const ad=game.s.investigations?.practice,edit=req.path.endsWith('/manage');
      const version='<input type="hidden" name="version" value="'+(ad?.version||0)+'">';
      let body='<h1>Local classifieds</h1>'+(req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'');
      if(edit){
        body+='<h2>List your investigation practice</h2><p>Offer private deposit reviews. Residents with a recent employment change can contact you through Mail. Higher fees narrow your audience. Each quote stays valid for three days.</p>'+
         '<form class="wform wloan" data-action="practice-list">'+version+
         '<label>Business name<input name="name" required maxlength="48" value="'+esc(ad?.name||'')+'"></label>'+
         '<label>Review fee ($20–60)<input type="number" name="fee" min="20" max="60" required value="'+(ad?.fee||36)+'"></label>'+
         '<button type="submit">Publish ad</button></form>'+
         (ad?.live?'<p>Current ad · '+ad.views+' visits · '+ad.requests+' requests</p><form class="wform" data-action="practice-close">'+version+'<button type="submit">Withdraw ad</button></form>':'')+
         '<p>'+link(DIR_HOST+'/classifieds','Public listings')+' · '+link(DIR_HOST+'/inquiries','Case history')+'</p>';
      }else{
        body+='<p>'+(site?.live?link(siteURL(site),site.title)+' · ':'')+link(siteEditor,site?'Manage business page':'Create business page')+'</p>';
        body+='<section class="plan-hero"><small>LOCAL SERVICES / INVESTIGATIONS</small><h2>'+esc(ad?.live?ad.name:'Private investigations')+'</h2><p>'+
          (ad?.live?'Employment records and deposit verification · $'+ad.fee+' per review':'No active service ads')+'</p>'+
          link(DIR_HOST+'/classifieds/manage',ad?.live?'Manage my ad':'Advertise your services')+'</section>'+
          '<h2>Digital goods</h2><p>'+link(shopURL,'Planner Shop')+' · '+link(shopURL+'/manage','Sell a checklist')+'</p>'+
          planListings(game).filter(x=>x.live).map(x=>'<p>'+link(shopURL+'?topic='+x.topic,x.title)+' · $'+x.price+'</p>').join('');
      }
      return page(req,brand+' — Classifieds',chrome(req,brand,body,nav));
    }
    if(req.path==='/studio'||req.path==='/studio/manage'){
      const manage=req.path==='/studio/manage',shop=game.s.planShop;
      const topic=Object.hasOwn(planTopics,req.query.topic)?req.query.topic:'save';
      const current=shop?.offers?.[topic],list=planListings(game).filter(x=>x.live);
      const examples={
        save:['The Sunday reset','Check the next seven days of bills','Choose one expense to skip','Set aside the difference'],
        payoff:['Payday review','List upcoming payment dates','Check the largest outstanding balance','Schedule an extra payment if affordable'],
        employment:['Job search log','Shortlist three openings','Tailor a cover letter','Follow up with one contact'],
        promotion:['Review prep','Collect examples of recent work','Ask a colleague for feedback','Set a goal for the next quarter']
      };
      const sample=examples[topic];
      const top='<section class="plan-hero"><small>CITY DIRECTORY / DIGITAL GOODS</small><h1>'+esc(game.p.user)+'’s Planner Shop</h1><p>Three-step checklists for Personal Planner</p>'+
        link(shopURL+(manage?'':'/manage'),manage?'View storefront':'Manage my shop')+'</section>';
      const card=x=>'<article class="plan-card" data-cover="'+esc(x.cover||'sage')+'"><small>'+esc(planTopics[x.topic])+'</small><h2>'+esc(x.title)+'</h2><p>'+esc(x.steps[0])+'</p><footer><strong>$'+x.price+'</strong> · Instant desktop copy</footer></article>';
      let body=top+(req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'');
      if(!manage){
        const ordered=list.sort((a,b)=>Number(b.topic===req.query.topic)-Number(a.topic===req.query.topic));
        body+='<div class="plan-grid">'+ordered.map(card).join('')+'</div>'+(list.length?'':'<p>No editions on sale. '+link(shopURL+'/manage','Create a listing')+'</p>');
      }else{
        const x=current||{title:sample[0],steps:sample.slice(1),price:5,version:0};
        const hidden='<input type="hidden" name="topic" value="'+topic+'"><input type="hidden" name="version" value="'+x.version+'">';
        body+='<p>Shop totals · '+(shop?.units||0)+' copies · $'+(shop?.revenue||0)+' earned</p><nav class="plan-tabs">'+Object.entries(planTopics).map(([k,v])=>k===topic?'<strong>'+v+'</strong>':link(shopURL+'/manage?topic='+k,v)).join('')+'</nav>'+
          '<div class="plan-grid"><form class="wform plan-editor" data-action="plan-publish">'+hidden+
          '<label>Title<input required name="title" maxlength="48" value="'+esc(x.title)+'"></label>'+
          '<label>Three steps · one per line<textarea name="steps" rows="6" required maxlength="274">'+esc(x.steps.join('\n'))+'</textarea></label>'+
          '<label>Cover<select name="cover">'+['sage','ink','clay'].map(k=>'<option value="'+k+'"'+(x.cover===k?' selected':'')+'>'+k.toUpperCase()+'</option>').join('')+'</select></label>'+
          '<label>Price ($1–20)<input name="price" type="number" min="1" max="20" required value="'+x.price+'"></label>'+
          '<button type="submit">'+(x.live?'Publish new edition':'Publish listing')+'</button></form>'+
          '<section><small>LISTING PREVIEW</small>'+card({...x,topic})+'<p>'+(current?(x.live?'On sale':'Withdrawn')+' · '+x.views+' visits · '+x.units+' sold':'Sample edition')+'</p>'+
          (x.live?'<form class="wform" data-action="plan-retire">'+hidden+'<button type="submit">Withdraw listing</button></form>':'')+
          '<p>Residents browse for their current goals. Prices affect demand. Each customer buys once per category. Publishing replaces the listing and resets its counters. Sold copies stay with buyers.</p></section></div>'+
          '<h2>Recent sales</h2>'+((shop?.sales||[]).map(r=>'<div class="city-report"><div>'+esc(C.fmt(r.minute).date+' '+C.fmt(r.minute).time)+'</div><div><strong>'+esc(r.title)+' · $'+r.price+'</strong><br>'+esc(r.via)+' · '+esc(r.id)+'</div></div>').join('')||'<p>No sales yet.</p>');
      }
      return page(req,brand+' — Planner Shop',chrome(req,brand,body,nav));
    }
    if(req.path==='/police'){
      const entries=policeDocket(game);
      const rows=entries.map(c=>{
        const key=esc(c.source.id);
        const title='<header><small>Records desk · '+key+'</small><h2>'+esc(c.report)+'</h2>Reported '+esc(C.fmt(c.minute).long+' '+C.fmt(c.minute).time)+'</header>';
        if(c.citation)return '<article class="city-order">'+title+'<p>Filed · '+esc(c.citation.report)+' · $55 paid · Identity unresolved · '+(c.citation.route==='dispatch'?(c.citation.edition!=null?'Published in the Dispatch':'Queued for the Dispatch'):'Desk only')+'</p></article>';
        return '<article class="city-order">'+title+
          '<p>Administrative response · '+(c.response?esc(C.fmt(c.response.minute).long+' '+C.fmt(c.response.minute).time):'No response on file')+'</p>'+
          '<p>File by '+esc(C.fmt(c.minute+10*C.DAY).long+' '+C.fmt(c.minute+10*C.DAY).time)+' · $55</p>'+
          '<form class="wform wloan" data-action="police-file"><input type="hidden" name="docket" value="'+key+'">'+
          '<label>Dispatch event reference<input name="ref" required maxlength="24"></label>'+
          '<label>Minutes to response, or none<input name="delay" required maxlength="8"></label>'+
          '<label>Attribution<select name="finding" required><option value="">Choose a finding</option><option value="identified">A person is identified</option><option value="unattributed">Identity is unresolved</option></select></label>'+
          '<label>Distribution<select name="route"><option value="desk">Records desk only</option><option value="dispatch">Also publish an anonymous timeline in the Dispatch</option></select></label>'+
          '<button type="submit">File chronology</button></form></article>';
      }).join('');
      const body='<h1>Police evidence requests</h1><p>Open the matching article in the '+link(newsHost(game)+'/incidents','Dispatch incident archive')+'. Cite its event reference, compare the timestamps and report only what the records establish. In Terminal, use <code>inquiries docket</code> for requests and <code>inquiries archive</code> for Dispatch reports. Type <code>help inquiries</code> for filing instructions.</p>'+
        (req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'')+(rows||'<p>No recent closed incidents need a citation. The records desk posts requests after civic review.</p>');
      return page(req,brand+' — Police evidence',chrome(req,brand,body,nav));
    }
    if(req.path==='/openings'){
      const desk=employmentDesk(game,req);
      const lead=game.s.communityLead;
      let request=req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'';
      if(lead&&(wantsLead(game,lead)||lead.application)){
        const options=matchingOpenings(game,lead);
        request+='<article class="city-order"><header><small>EMPLOYMENT DESK · '+esc(lead.id)+'</small><h2>Looking for '+esc(lead.formerRole)+' work</h2></header>'+
          (lead.application?'<p>'+esc(lead.application.name)+' · '+esc(lead.application.status)+'</p>'+(!lead.application.pending&&sim.people[lead.person]?'<p>'+link(DIR_HOST+'/person/'+lead.person,sim.people[lead.person].full)+'</p>':''):'')+
          (wantsLead(game,lead)?'<p>Could you send me one listing before '+esc(C.fmt(lead.leadUntil).long+' '+C.fmt(lead.leadUntil).time)+'? I’ll apply at the next hiring round. This is an unpaid introduction.</p>'+
            (options.length?'<form class="wform wloan" data-action="forward-opening"><input type="hidden" name="id" value="'+esc(lead.id)+'"><label>Employer<select name="org">'+options.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+' · '+esc(o.domain)+'</option>').join('')+'</select></label><button type="submit">Email listing</button></form>':'<p>No matching listings today.</p>'):'')+'</article>';
      }
      const body='<section class="employment-head"><small>'+esc(sim.town)+' / Employment Desk</small><h1>Who’s hiring</h1>'+
       '<p>Employers accepting applications today. Roles show the kinds of work each business offers. Positions can fill during the next hiring round.</p>'+
       desk.search+'</section>'+request+desk.body;
      return page(req,'City Employment Desk',chrome(req,brand,body,nav));
    }
    if(req.path==='/coverage'){
      const s=game.s.coverage||{active:[],version:0,history:[]},slots=coverageCapacity(game);
      const form=(c,action,label)=>'<form class="winline" data-action="coverage-'+action+'"><input type="hidden" name="day" value="'+Math.floor(game.clock.min/C.DAY)+'"><input type="hidden" name="org" value="'+esc(c.org)+'"><input type="hidden" name="version" value="'+s.version+'"><input type="hidden" name="fee" value="'+c.fee+'"><button type="submit">'+label+'</button></form>';
      const continuity=c=>{
        const saved=usableSummary(game,c),until=saved&&C.fmt(c.snapshot.minute+C.DAY);
        const summary=saved?'<details><summary>Saved summary · expires '+esc(until.long+' '+until.time)+'</summary><p>'+esc(c.snapshot.brief)+'</p></details>':'';
        if(c.outageDay===Math.floor(game.clock.min/C.DAY))return summary+
          '<p>Report on hold until midnight. Only one delivery pays.</p>'+form(c,'retry','Retry live · $'+c.fee)+
          (saved?form(c,'send','Send saved · $'+Math.floor(c.fee/2)):'');
        return summary+(Math.floor(game.clock.min/C.DAY)<c.end?form(c,'save',saved?'Refresh summary':'Save summary'):'');
      };
      const daily=s.active.slice(0,slots).reduce((v,x)=>v+x.fee,0);
      const offers=coverageOffers(game),rivals=coverageMarket(game);
      const competitor=(id,name)=>sim.people[id]?link(DIR_HOST+'/person/'+id,name):esc(name);
      const bid=c=>c.bidder?'<aside class="review-bid"><small>Competing offer</small><div>'+competitor(c.bidder,sim.people[c.bidder]?.full||'Local provider')+'</div>Sign before '+esc(C.fmt(c.decision*1440).long)+'</aside>':'';
      const awards=rivals.map(c=>'<article class="city-report"><div>'+link(sim.orgs[c.org]?.domain+'/news',c.name)+'</div><div>'+competitor(c.person,c.by)+' · '+c.reports+' of 7 reports delivered · Through '+esc(C.fmt(c.end*1440).date)+'</div></article>').join('');
      const body='<section class="practice-statement"><small>BUSINESS SERVICES / REVIEW MONITORING</small><h1>Review desk</h1><div>'+
        '<span>Wired slots<strong>'+slots+'</strong></span><span>Agreements<strong>'+s.active.length+'</strong></span><span>Daily potential<strong>$'+daily+'</strong></span>'+
        '<span>Living costs<strong>$'+game.livingDailyCost()+'/day</strong></span></div></section>'+
        (req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'')+
        '<p>Service requirement · One agreement per 25 Mbps of wired service, up to eight clients. '+link(RENTAL_HOST,'Compare housing')+' · '+link(DIR_HOST+'/books','Practice books')+'</p>'+
        '<p>Starting tomorrow, your Mail sends a daily ratings summary to the business owner for seven days. Payment follows delivery. Missed days earn nothing and count toward the term. Higher priority keeps service first.</p><p>Save a summary while the review page is online. If it goes offline at delivery, retry that day for full pay or send a dated summary less than 24 hours old for half pay.</p>'+
        '<h2>Delivery order</h2>'+s.active.map((c,i)=>'<article class="city-order"><header><small>'+ (i+1)+' / '+(i<slots?'In service':'Paused · capacity')+' · Through '+esc(C.fmt(c.end*1440).date)+'</small><h2>'+esc(c.name)+'</h2></header><p>$'+c.fee+' per report · $'+c.paid+' received · '+esc(c.status)+'</p>'+
          (c.brief?'<p>Last report · '+esc(c.brief)+'</p>':'') +continuity(c)+(i?form(c,'first','Make first'):'')+form(c,'end','End agreement')+'</article>').join('')+
        (s.active.length?'':'<p>No active agreements.</p>')+
        '<h2>Open offers</h2><p>Sign before the date shown to secure a contested offer. Follow a business for Mail alerts about bids and results.</p><div class="employment-list">'+offers.map(c=>'<article>'+(c.introduced?'<small>DIRECT INVITATION</small>':'')+'<h2>'+link(c.domain+'/reviews',c.name)+'</h2><p>'+c.count+' recent reviews · $'+c.fee+'/day</p>'+bid(c)+
          (slots>s.active.length?form(c,'start','Accept seven days'):'No free slot')+' '+followButton(sim.orgs[c.org])+'</article>').join('')+'</div>'+
        (offers.length?'':'<p>Check back after local businesses receive new reviews.</p>')+
        (awards?'<h2>Other providers</h2>'+awards:'')+
        (s.market?.past?.length?'<details><summary>Past awards</summary>'+s.market.past.map(x=>'<p>'+esc(x.name)+' · '+competitor(x.person,x.by)+' · '+x.reports+' reports'+(x.released?' · Ended early':'')+'</p>').join('')+'</details>':'')+
        (s.history.length?'<h2>Recent agreements</h2>'+s.history.map(c=>'<p>'+esc(c.name)+' · '+esc(c.reason)+' · $'+c.paid+' received</p>').join(''):'');
      return page(req,'Review desk',chrome(req,brand,body,nav));
    }
    if(req.path==='/books'){
      const b=practiceBooks(game),sum=k=>b.days.reduce((v,d)=>v+d[k],0),income=sum('income'),wages=sum('wages');
      const money=n=>(n<0?'−':'')+'$'+Math.abs(n);
      const metrics=[['Fees',income],['Wages',wages],['Net',income-wages],['Held now',b.held]];
      const categories={income:'Fees',wages:'Wages',reserve:'Reserved',refund:'Returned'};
      const kind=Object.hasOwn(categories,req.query.kind)?req.query.kind:'';
      const day=b.days.find(d=>String(d.day)===req.query.day);
      const url=(d,k)=>DIR_HOST+'/books'+(d?'?day='+d.day:'')+(k?(d?'&':'?')+'kind='+k:'');
      const receipt=b.rows.find(r=>String(r.id)===req.query.entry);
      const entries=req.query.entry?(receipt?[receipt]:[]):b.rows.filter(r=>(!day||Math.floor(r.minute/C.DAY)===day.day)&&(!kind||kind===r.kind));
      const cases=new Set(inquiryList(game).map(c=>c.id));
      const filters=[['','All entries'],...Object.entries(categories)].map(([k,label])=>
        kind===k?'<strong aria-current="page">'+label+'</strong>':link(url(day,k),label)).join('');
      const ledger=entries.map(r=>{
        const stamp=C.fmt(r.minute),debit=r.kind==='reserve'||r.kind==='wages';
        const detail=r.inquiryId&&cases.has(r.inquiryId)?link(DIR_HOST+'/inquiries?id='+encodeURIComponent(r.inquiryId),'Open '+r.inquiryId):'';
        return '<article class="book-line"><div>'+esc(stamp.date)+' · '+esc(stamp.time)+'<small>'+esc(r.id)+'</small></div>'+
          '<div><strong>'+esc(r.label)+'</strong>'+detail+'</div><div>'+esc(categories[r.kind])+'<strong>'+money(debit?-r.amount:r.amount)+'</strong></div></article>';
      }).join('');
      const body='<section class="practice-statement"><small>PRIVATE PRACTICE / LAST 7 DAYS</small><h1>Practice books</h1>'+
        '<div>'+metrics.map(([k,v])=>'<span>'+k+'<strong>'+money(v)+'</strong></span>').join('')+'</div></section>'+
        '<p>'+link(DIR_HOST+'/staff','Staffing and payroll')+' · '+link(DIR_HOST+'/inquiries','Private inquiries')+' · '+link(DIR_HOST+'/police','Police desk')+'</p>'+
        '<p>Fees include private reviews, police citations and monitoring. Reserved funds count as wages when released to staff.</p>'+
        '<table class="wtable practice-days"><thead><tr><th>Date</th><th>Fees</th><th>Wages</th><th>Net</th></tr></thead><tbody>'+
        b.days.map(d=>'<tr'+(d===day?' aria-current="date"':'')+'><td>'+link(url(d,kind),C.fmt(d.day*C.DAY).date)+'</td><td>'+money(d.income)+'</td><td>'+money(d.wages)+'</td><td>'+money(d.income-d.wages)+'</td></tr>').join('')+
        '</tbody><tfoot><tr><th>All recorded</th><th>'+money(b.income)+'</th><th>'+money(b.wages)+'</th><th>'+money(b.income-b.wages)+'</th></tr></tfoot></table>'+
        '<h2>Recent entries'+(day?' · '+esc(C.fmt(day.day*C.DAY).long):'')+'</h2>'+
        (receipt?'<p>Transfer '+esc(receipt.id)+' · '+link(url(null,''),'Show all entries')+'</p>':req.query.entry?'<p>Transfer no longer in recent entries.</p>':'')+
        (day?link(url(null,kind),'All dates'):req.query.day?'<p>This date is outside the current week. Showing all recent dates.</p>':'')+
        '<nav class="book-filter" aria-label="Entry type">'+filters+'</nav>'+
        '<p class="wdim">Showing '+entries.length+' of '+b.rows.length+' recent entries. The latest 40 are kept. Filters leave the totals above unchanged.</p>'+
        (ledger||'<p>No matching entries.</p>')+'<p>In Terminal, try <code>books | grep wages</code>.</p>';
      return page(req,'Practice books',chrome(req,brand,body,nav));
    }
    if(req.path==='/staff'){
      const office=game.s.investigations?.office,person=sim.people[office?.worker];
      const version='<input type="hidden" name="version" value="'+(office?.version||0)+'">';
      const waiting=payCases(game).filter(c=>wantsLead(game,c)&&!c.assisted&&c.person!==person?.id);
      let body='<section class="employment-head"><small>Private practice / Staffing</small><h1>Research desk</h1>'+
        '<p>Hire an on-call assistant to look for work on behalf of your clients. They see the requested role only. Your practice sends the opening from your Mail account.</p>'+
        '<p>$'+leadRate+' per delivered lead · '+waiting.length+' waiting · $'+(office?.total||0)+' paid to date</p></section>'+
        '<p>'+link(DIR_HOST+'/books','Practice books')+' · '+link(DIR_HOST+'/inquiries','Private inquiries')+' · '+link(DIR_HOST+'/openings','Employment Desk')+'</p>';
      if(req.receipt||office?.status)body+='<p role="status">'+esc(req.receipt||office.status)+'</p>';
      body+='<p>One lead per day, starting tomorrow. The oldest request goes first. Each case gets one assisted lead. You pay on delivery even if the position later fills. Idle days cost nothing.</p>';
      if(person){
        body+='<h2>'+esc(person.full)+'</h2><p>'+office.left+' deliveries left · Up to $'+office.left*leadRate+' remaining</p>'+
          '<form class="wform" data-action="staff-end">'+version+'<button type="submit">End contract</button></form>';
      }else{
        const pool=assistants(game);
        body+=pool.length?'<form class="wform wloan" data-action="staff-hire">'+version+
          '<label>Available assistants<select name="person">'+pool.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full)+'</option>').join('')+'</select></label>'+
          '<label>Spending limit<select name="count">'+[1,2,3,4,5].map(n=>'<option value="'+n+'">$'+n*leadRate+' · '+n+(n===1?' lead':' leads')+'</option>').join('')+'</select></label>'+
          '<button type="submit">Hire assistant</button></form>':'<p>No applicants today.</p>';
      }
      const term=office?.coordinator,available=assistants(game);
      body+='<section class="coord-term"><h2>Case coordinator</h2><p>Reserve $'+shiftRate*termDays+' for seven days. Starting tomorrow, pay $'+shiftRate+' per day including quiet days. Carry three active reviews and receive a daily deadline list when cases are open.</p>'+
        '<p>No automatic renewal. End early for a refund of unworked days. Existing reviews stay open.</p>'+
        (office?.coordStatus?'<p>'+esc(office.coordStatus)+'</p>':'');
      if(term){
        body+='<p><strong>'+esc(sim.people[term.worker]?.full||'Unavailable')+'</strong> · $'+term.held+' held · Last shift '+esc(C.fmt((term.start+termDays)*1440).date)+'</p>'+
          '<form class="wform" data-action="coord-end">'+version+'<button type="submit">End term and refund unused shifts</button></form>';
      }else if(available.length){
        body+='<form class="wform wloan" data-action="coord-hire">'+version+
          '<label>Coordinator<select name="person">'+available.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full)+'</option>').join('')+'</select></label>'+
          '<button type="submit">Reserve $'+shiftRate*termDays+' and hire</button></form>';
      }else body+='<p>No applicants today.</p>';
      body+='</section>';
      body+='<h2>Payroll</h2><p>Use <code>payroll</code> in Terminal for recent payments.</p>'+
        ((office?.log||[]).map(x=>'<article class="city-report"><div>'+esc(C.fmt(x.minute).date)+' · $'+x.amount+'</div><div><strong>'+esc(x.name)+'</strong> · '+esc(x.employer)+(x.caseId?' · '+link(DIR_HOST+'/inquiries?id='+x.caseId,x.caseId):'')+'</div></article>').join('')||'<p>No payments yet.</p>');
      return page(req,'Practice staffing',chrome(req,brand,body,nav));
    }
    if(req.path==='/inquiries'){
      const list=inquiryList(game),url=DIR_HOST+'/inquiries',status=c=>payStatus(game,c);
      const c=req.query.id?list.find(x=>x.id===req.query.id):list.find(x=>status(x)==='Active')||list[0];
      const follow=list.filter(x=>['Check in','Brief requested','Waiting for reply'].includes(contactStatus(game,x)));
      const rows=list.map(x=>{
        const phase=contactStatus(game,x),type=x.rental?'Rental':x.repeat?'Return':x.referred?'Referral':x.direct?'Direct':'Deposit';
        return '<li'+(x===c?' aria-current="page"':'')+'>'+link(url+'?id='+x.id,x.id+' · '+type)+'<span>'+esc(phase||status(x))+'</span></li>';
      }).join('');
      let body='<header class="inquiry-mast"><small>CITY DIRECTORY &nbsp; / &nbsp; CLIENT SERVICES</small><h1>Private inquiries</h1>'+
        '<p>Client names appear after acceptance.</p><div><strong>'+list.filter(x=>status(x)==='Active').length+' active · Limit '+caseLimit(game)+'</strong><span>'+follow.length+' follow-up'+(follow.length===1?'':'s')+'</span></div></header>'+
        '<p>'+link(DIR_HOST+'/classifieds/manage','Advertise your investigation services')+' · '+link(DIR_HOST+'/staff','Staffing and payroll')+' · '+link(DIR_HOST+'/books','Practice books')+'</p>'+
        follow.filter(x=>x!==c).map(x=>'<div class="inquiry-alert">'+link(url+'?id='+x.id,x.id+' · '+contactStatus(game,x))+'<span>'+esc(x.contact.name||'Client follow-up')+'</span></div>').join('');
      if(req.receipt)body+='<p role="status">'+esc(req.receipt)+'</p>';
      if(game.s.communityLead&&wantsLead(game,game.s.communityLead))body+='<p>'+link(DIR_HOST+'/openings','Employment Desk · A resident is looking for '+game.s.communityLead.formerRole+' work')+'</p>';
      if(!c)body+='<p>No matching request. Cases can appear after a job change and the next payroll run.</p>';
      if(c){
        const state=status(c),hidden='<input type="hidden" name="id" value="'+c.id+'">';
        body+='<article class="city-order"><header><small>'+c.id+' · '+state+' · $'+c.fee+'</small><h2>'+(c.rental?'Reconcile a garage advance':c.repeat?'Compare the first paycheck':'Trace a deposit after a job change')+'</h2>'+
          (c.accepted!=null?esc(sim.people[c.person]?.full||'Former resident')+' · ':'')+(state==='Paid'?'Settled '+esc(C.fmt(c.paid).long+' '+C.fmt(c.paid).time):'Deadline '+esc(C.fmt(c.until).long+' '+C.fmt(c.until).time))+'</header>';
        const payments=practiceBooks(game).rows.filter(r=>r.inquiryId===c.id&&r.kind==='income');
        if(payments.length)body+='<p class="case-payments">Practice books · '+payments.map(r=>{
          return link(DIR_HOST+'/books?entry='+encodeURIComponent(r.id),r.id+' · $'+r.amount);
        }).join(' · ')+'</p>';
        const letters=inquiryMail(game,c.id);
        if(letters.length){
          const unread=letters.filter(m=>!m.read).length;
          body+='<button type="button" class="inquiry-mail" data-inquiry-mail="'+esc(c.id)+'">Open in Mail <span>'+letters.length+' message'+(letters.length===1?'':'s')+(unread?' · '+unread+' unread':'')+'</span></button>';
        }
        if(c.contact){
          const r=c.contact,phase=contactStatus(game,c);
          body+='<section class="inquiry-note"><h3>Client follow-up · '+esc(phase)+'</h3>';
          if(phase==='Check in')body+='<p>Check in by '+esc(C.fmt(r.until).long+' '+C.fmt(r.until).time)+'. Your client offered to make an introduction. Checking in gives them permission to share your business email. Your case records stay private.</p><form class="wform" data-action="client-checkin">'+hidden+'<button type="submit">Check in and share my address</button></form>';
          if(phase==='Waiting for reply')body+='<p>Check Mail tomorrow for a reply.</p>';
          if(phase==='Brief requested'&&r.kind==='team'){
            const roster=(title,minute,rows)=>'<section><h4>'+title+' · '+esc(C.fmt(minute).date)+'</h4><table class="wtable"><tr><th>Ref</th><th>Name</th></tr>'+
              rows.map(x=>'<tr><td>'+esc(x.ref)+'</td><td>'+esc(x.name)+'</td></tr>').join('')+'</table></section>';
            body+='<h3>'+link(r.domain+'/team',r.name)+' · $'+r.fee+'</h3><p>Compare these two public Team listings by reference. File before '+esc(C.fmt(r.until).long+' '+C.fmt(r.until).time)+' or before a monitoring provider signs.</p>'+
              '<div class="employment-list">'+roster('Before',c.listed,c.openingTeam)+roster('After',r.offered,r.rows)+'</div>'+
              '<form class="wform wloan" data-action="client-brief">'+hidden+'<label>First new reference in After<input name="ref" required maxlength="24"></label><label>Total additions<input name="low" required inputmode="numeric" maxlength="2"></label><button type="submit">Send findings</button></form>';
          }else if(phase==='Brief requested')body+='<h3>'+link(r.domain+'/reviews',r.name)+' · $'+r.fee+'</h3><p>Use the sample below, captured '+esc(C.fmt(r.offered).long)+'. File before '+esc(C.fmt(r.until).long+' '+C.fmt(r.until).time)+' or before a monitoring provider signs.</p>'+
            '<table class="wtable"><tr><th>Ref</th><th>Product</th><th>Stars</th></tr>'+r.rows.map(x=>'<tr><td>'+esc(x.ref)+'</td><td>'+esc(x.product)+'</td><td>'+x.rating+'/5</td></tr>').join('')+'</table>'+
            '<form class="wform wloan" data-action="client-brief">'+hidden+'<label>Lowest rating reference (first listed if tied)<input name="ref" required maxlength="24"></label><label>How many reviews have two stars or less?<input name="low" required inputmode="numeric" maxlength="2"></label><button type="submit">Send findings</button></form>';
          if(phase==='Brief paid')body+='<p>'+esc(r.name)+' paid $'+r.fee+' on '+esc(C.fmt(r.paid).long)+'. '+link(DIR_HOST+'/coverage','Check monitoring offers')+'</p>';
          body+='</section>';
        }
        if(c.assisted)body+='<p>Research desk · One assisted lead delivered</p>';
        if(c.application)body+='<p>'+esc(c.application.name)+' · '+esc(c.application.status)+'</p>';
        if(wantsLead(game,c)){
          const matches=matchingOpenings(game,c);
          body+='<h2>Pass along an opening</h2><p>'+esc(sim.people[c.person].full)+' asked about '+esc(c.formerRole)+' work. Send a lead by '+esc(C.fmt(c.leadUntil).long+' '+C.fmt(c.leadUntil).time)+'. Only the employer’s name and website go to your client.</p>'+
            (matches.length?'<form class="wform wloan" data-action="forward-opening">'+hidden+
              '<label>Matching employers<select name="org">'+matches.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+'</option>').join('')+'</select></label><button type="submit">Send lead</button></form>':'<p>No matching openings today.</p>')+
            '<p>'+link(DIR_HOST+'/openings?q='+encodeURIComponent(c.formerRole),'Compare employers')+'</p>';
        }
        if(c.referred)body+='<p>Word of mouth · Recommended by a previous client · Agreed fee $'+c.fee+'</p>';
        if(c.direct)body+='<p>Direct request · '+esc(c.direct)+' · Quoted fee $'+c.fee+'</p>';
        if(state==='Available')body+='<p>'+(c.rental?'Your landlord needs the posting reference and prepaid term for your garage advance. File before the next rent charge.':(c.repeat?'A returning client wants to compare their first paycheck with a previous assistance payment.':'A former employee needs to document a payment. Compare two records and identify the source and net amount.')+' You have three days after accepting.')+'</p><form class="wform" data-action="pi-accept">'+hidden+'<button type="submit">Accept and request records</button></form>';
        if(state==='Active')body+='<p>'+(c.rental?'Match the garage on both records. Report the posting reference and number of days covered by the advance.':c.repeat?'Report the new paycheck reference, sender and net amount. Subtract the earlier net payment from the new net payment. Use a minus sign for a decrease.':'Find the first credit after separation. Match the reference across both records and subtract the tax on that posting.')+' Copies are also in Mail.</p>'+
            payDocuments(c).map(d=>'<details class="wart"><summary>'+esc(d.name)+'</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(d.content)+'</pre></details>').join('')+
            '<form class="wform wloan" data-action="pi-file">'+hidden+
            '<label>Posting reference<input name="ref" required maxlength="32"></label>'+
            (c.rental?'<label>Days prepaid<input name="days" required inputmode="numeric" maxlength="4"></label>':'<label>Source<select name="finding" required><option value="">Choose a finding</option><option value="former">Former employer</option><option value="new">New employer</option><option value="assistance">Assistance</option></select></label>'+
            '<label>Net amount ($)<input name="net" required inputmode="numeric" maxlength="12"></label>'+
            (c.repeat?'<label>Change in take-home pay ($)<input name="change" required maxlength="12"></label>':''))+
            '<button type="submit">File finding</button></form>'+
            '<p>In Terminal use <code>inquiries '+c.id+' | sort</code> to compare the records.</p>';
        body+='</article>';
      }
      return page(req,brand+' — Private inquiries',chrome(req,brand,body+(rows?'<h2>Case history</h2><ul class="inquiry-index">'+rows+'</ul>':''),nav));
    }
    if(req.path==='/work'){
      const cases=checkoutCases(game),active=openCheckout(game);
      const shown=req.query.id?cases.find(c=>c.id===req.query.id):active||cases[0];
      const when=m=>{const d=C.fmt(m);return d.date+' '+d.time;};
      const privateJobs=clientOrders(game);
      const privateDetail=a=>{
        const c=cases.find(x=>x.audit===a||x.intro===a),state=auditStatus(game,a);
        const options=referralChoices(game,c);
        const rows=a.slips.map(x=>'<tr><td>'+esc(x.ref)+'</td><td class="wnum">$'+x.amount+'</td></tr>').join('');
        const intro=a===c.audit&&options.length?'<form data-action="checkout-intro" class="wform"><h3>Ask for an introduction</h3>'+
          '<p>Choose one shop that picked up business during the outage. '+esc(a.by)+' will share your civilian email address with its owner. Ask by '+when(a.paid+3*C.DAY)+'.</p>'+
          '<input type="hidden" name="id" value="'+esc(a.id)+'"><select name="target" aria-label="Shop for introduction">'+options.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · '+r.count+' redirected</option>').join('')+'</select>'+
          '<button type="submit">Request introduction</button></form>':'';
        return '<article class="city-order"><header><small>'+esc(a.id)+' · '+state+' · $'+a.fee+'</small><h2>'+esc(a.name)+'</h2>'+esc(a.by)+' · '+(a.introduced?'Referred by '+esc(c.audit.by):'Returning client')+'</header>'+
          '<p>'+link(DIR_HOST+'/work?id='+c.id,'Original repair · '+c.id)+'</p>'+
          (state==='Open'?'<p>Verify four settled sales by '+when(a.deadline)+'. Enter the largest dollar amount and the total. Count all four, even if amounts match. '+(a.introduced?'This gives the shop seven days of preventive cover.':'This extends your original repair to 21 days.')+'</p>'+
            '<div class="order-audit"><table class="wtable"><thead><tr><th>Sale</th><th class="wnum">Amount</th></tr></thead><tbody>'+rows+'</tbody></table>'+
            '<form class="wform" data-action="checkout-fix"><input type="hidden" name="id" value="'+esc(a.id)+'">'+
            '<label>Largest sale ($)<input required inputmode="numeric" name="ref" maxlength="8"></label>'+
            '<label>Total ($)<input required inputmode="numeric" name="total" maxlength="8"></label>'+
            '<button type="submit">Verify batch</button><code>tickets '+esc(a.id)+'</code></form></div>':'')+
          (a===c.audit&&c.intro?'<p>Introduction sent to '+esc(c.intro.name)+'.</p>':'')+intro+'</article>';
      };
      const job=req.query.id?privateJobs.find(a=>a.id===req.query.id):!active&&privateJobs.find(a=>auditStatus(game,a)==='Open');
      const privateList=privateJobs.map(a=>'<p>'+link(DIR_HOST+'/work?id='+a.id,a.id+' · '+a.name)+' · '+auditStatus(game,a)+' · $'+a.fee+'</p>').join('');
      const detail=c=>{
        const live=c===active;
        const shop=sim.orgs[c.org],title=shop?link(shop.domain+'/shop',c.name):esc(c.name);
        const rivals=c.rivals.map(r=>'<li>'+esc(r.name)+' · '+r.count+'</li>').join('');
        const status=live?'Open · $'+c.fee:c.resolution==='contract'?'Completed · $'+c.fee+' paid':c.resolution==='staff'?'Closed by staff':'Withdrawn';
        const rows=c.slips.map(s=>'<tr><td>'+esc(s.ref)+'</td><td class="wnum">$'+s.amount+'</td></tr>').join('');
        return '<article class="city-order"><header><small>'+esc(c.id)+' · '+status+'</small><h2>'+title+'</h2>Reported '+esc(when(c.opened))+'</header>'+
          '<p>One register slip was exported twice. No duplicate payment was taken.</p>'+
          (live?'<p>Checkout is paused. Staff will take over on '+esc(when(c.deadline))+'. Find the repeated reference and add the amounts once per unique reference. Your repair reopens checkout now and keeps the larger batch setting for 14 days. Staff can cover seven.</p>':
            '<p>'+esc(when(c.closed??c.deadline))+' · '+(c.resolution==='withdrawn'?'Listing withdrawn.':'Checkout reopened.')+'</p>')+
          (c.resumed?'<p>First sale after reopening · '+esc(when(c.resumed))+'</p>':'')+
          (c.story&&game.s.social?.posts.some(x=>x.id===c.story)?'<p>'+link(SOCIAL_HOST+'/post/'+c.story,'Customer discussion on Statusphere')+'</p>':'')+
          '<h3>Purchases redirected · '+c.diverted+'</h3>'+(rivals?'<ul>'+rivals+'</ul>':'<p>No completed transfers to other shops.</p>')+
          (live?'<div class="order-audit"><table class="wtable"><thead><tr><th>Order</th><th class="wnum">Amount</th></tr></thead><tbody>'+rows+'</tbody></table>'+
          '<form class="wform" data-action="checkout-fix"><input type="hidden" name="id" value="'+esc(c.id)+'">'+
          '<label>Repeated reference<input required name="ref" maxlength="8" autocomplete="off"></label>'+
          '<label>Correct total ($)<input required name="total" inputmode="numeric" maxlength="8" autocomplete="off"></label>'+
          '<button type="submit">Reconcile and reopen</button><p>Terminal shortcut</p><code>tickets '+esc(c.id)+' | sort | uniq -c</code></form></div>':'')+'</article>';
      };
      const links=cases.map(c=>'<p>'+link(DIR_HOST+'/work?id='+c.id,c.id+' · '+c.name)+' · '+(c===active?'Open':'Closed')+'</p>').join('');
      return page(req,brand+' — Work orders',chrome(req,brand,'<h1>Work orders</h1>'+
        (req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'')+
        (!active&&!privateJobs.some(a=>auditStatus(game,a)==='Open')?'<p>No open orders. Retailers post here when checkout batches fail to balance.</p>':'')+
        (job?privateDetail(job):shown?detail(shown):req.query.id?'<p>This order is no longer listed.</p>':'')+(privateList?'<h2>Private requests</h2>'+privateList:'')+(links?'<h2>Recent orders</h2>'+links:''),nav));
    }
    if(req.path==='/following'||req.path==='/bulletin'){
      const only=req.path==='/following';
      const saved=(game.p.followedBusinesses||[]).map(id=>sim.orgs[id]).filter(Boolean);
      const summary=only?saved.map(o=>'<div class="city-follow">'+link(o.domain,o.name)+followButton(o)+'</div>').join(''):'';
      const title=only?'Following':'Business bulletin';
      const status=req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'';
      return page(req,brand+' — '+title,chrome(req,brand,'<h1>'+title+'</h1>'+status+summary+
        '<p>'+link(DIR_HOST+'/orgs','Find businesses to follow')+'</p><h2>Last seven days</h2>'+feed(only,30),nav));
    }
    const search = `<form data-action="find" class="wsearch"><input name="q" aria-label="Search name" placeholder="Search name" autocomplete="off"><button type="submit">Find</button></form>`;
    const local=site?.live?'<div class="wresult">'+link(siteURL(site),site.title,'wrtitle')+'<div class="wrsnip">'+esc(site.intro)+'</div></div>':'';
    if (req.path === '/orgs') {
      const rows = Object.values(sim.orgs).sort((a, b) => a.name.localeCompare(b.name)).map(o =>
        `<tr><td>${link(o.domain, o.name)}</td><td>${esc(o.label)}</td><td class="wdim">${esc(o.domain)}${followButton(o)}</td></tr>`).join('');
      return page(req, brand + ' — Businesses', chrome(req,brand, `${search}${local}<table class="wtable"><tr><th>Business</th><th>Type</th><th>Site</th></tr>${rows}</table>`, nav));
    }
    if (req.path === '/people' || req.path === '/find') {
      const q = (req.query.q || '').trim().toLowerCase();
      let people = sim.order.map(id => sim.people[id]);
      if (q) people = people.filter(p => p.full.toLowerCase().includes(q) || p.login.includes(q));
      const orgs = q ? Object.values(sim.orgs).filter(o => o.name.toLowerCase().includes(q)) : [];
      const capped = people.slice(0, 60);
      const orgRows = (q&&local&&(site.title+' '+site.intro).toLowerCase().includes(q)?local:'')+orgs.map(o => `<div class="wresult">${link(o.domain, o.name, 'wrtitle')}<div class="wrsnip">${esc(o.label)}</div></div>`).join('');
      const rows = capped.map(p => `<tr><td>${link(DIR_HOST + '/person/' + p.id, p.full)}</td><td class="wdim">${esc(employerName(sim, p) || '—')}</td></tr>`).join('');
      const note = people.length > capped.length ? `<p class="wdim">Showing ${capped.length} of ${people.length}. Search to narrow.</p>` : '';
      return page(req, brand + ' — Residents', chrome(req,brand, `${search}${orgRows ? `<h2>Businesses</h2>${orgRows}` : ''}<h2>Residents</h2><table class="wtable"><tr><th>Name</th><th>Works at</th></tr>${rows}</table>${note}`, nav));
    }
    const m = req.path.match(/^\/person\/([\w-]+)/);
    if (m) {
      const p = sim.people[m[1]];
      if (!p) return offline(req);
      const org = p.employer != null ? sim.orgs[p.employer] : null;
      const current=coverageMarket(game).filter(c=>c.person===p.id);
      const recent=(game.s.coverage?.market?.past||[]).filter(c=>c.person===p.id);
      const record=current.length||recent.length?'<section class="provider-history"><h2>Review monitoring</h2>'+
        current.map(c=>'<p><strong>Active</strong> · '+esc(c.name)+' · '+c.reports+'/7 delivered · Through '+esc(C.fmt(c.end*1440).date)+'</p>').join('')+
        recent.map(c=>'<p>'+esc(C.fmt(c.closed*1440).date)+' · '+esc(c.name)+' · '+c.reports+'/7 delivered'+(c.released?' · Ended early':'')+'</p>').join('')+
        link(DIR_HOST+'/coverage','View open agreements')+'</section>':'';
      const rows = [
        ['Name', esc(p.full)],
        ['Occupation', org ? `${esc(roleName(p))} at ${link(org.domain, org.name)}` : '<span class="wdim">not listed</span>'],
        ['Email', link(mailUrl(p.email), p.email)],
        ...(socialProfile(game,p.id)?[['Statusphere',link(SOCIAL_HOST+'/profile/'+p.id,game.s.social.profiles[p.id].updates?.length?'Public profile and work updates':'Public profile')]]:[]),
      ];
      return page(req, brand + ' — ' + p.full, chrome(req,brand, `<h1>${esc(p.full)}</h1><table class="wtable">${rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table>${record}<p class="wdim">Public directory listing</p>`, nav));
    }
    return page(req, brand, chrome(req,brand, `<section class="city-index"><div><small>PUBLIC DIRECTORY</small><h1>${esc(sim.town)}</h1>${search}</div>${streetArt(sim.town)}</section><nav class="city-links"><div>${link(DIR_HOST+'/orgs','Browse businesses')}<strong>${Object.keys(sim.orgs).length}</strong></div><div>${link(DIR_HOST+'/people','Browse residents')}<strong>${sim.order.length}</strong></div></nav>${inquiryList(game).some(c=>['Available','Active'].includes(payStatus(game,c)))?'<p>'+link(DIR_HOST+'/inquiries','Private inquiries · Review payment records')+'</p>':''}${alert}<h2>Business bulletin</h2>${feed(false,3)}<p>${link(DIR_HOST+'/bulletin','All updates')} · ${link(DIR_HOST+'/following','Following')}</p>`, nav));
  },
  submit(game, req, action, f) {
    if(['coverage-start','coverage-end','coverage-first','coverage-save','coverage-retry','coverage-send'].includes(action)){
      const receipt=changeCoverage(game,action,f);
      game.save();
      return {goto:DIR_HOST+'/coverage',receipt};
    }
    if(['staff-hire','staff-end','coord-hire','coord-end'].includes(action)){
      const receipt=staffingAction(game,action,f);
      game.save();
      return {goto:DIR_HOST+'/staff',receipt};
    }
    if(action==='site-publish'||action==='site-close'){
      const err=updateSite(game,action,f);
      if(err)return {goto:siteEditor,receipt:err,planError:err};
      game.save();
      return {goto:siteEditor,receipt:action==='site-close'?'Page offline.':'Edition published.'};
    }
    if(action==='practice-list'||action==='practice-close'){
      const r=updatePractice(game,action,f);
      if(r.err)return {goto:DIR_HOST+'/classifieds/manage',receipt:r.err,planError:r.err};
      game.save();return {goto:DIR_HOST+'/classifieds/manage',receipt:r.message};
    }
    if(action==='plan-publish'||action==='plan-retire'){
      const receipt=managePlans(game,action,f);
      if(!receipt.startsWith('Published ')&&!receipt.startsWith('Listing withdrawn'))return {planError:receipt,goto:shopURL+'/manage',receipt};
      game.save();
      return {goto:shopURL+'/manage?topic='+encodeURIComponent(f.topic),receipt};
    }
    if(action==='police-file'){
      const receipt=fileChronology(game,f);
      game.save();
      return {goto:DIR_HOST+'/police',receipt};
    }
    if(action==='opening-search'){
      const listed=new Set(jobOpenings(game).map(o=>o.domain));
      const domains=String(f.compare||'').split(',').filter(d=>listed.has(d)).slice(0,2);
      return {goto:openingsURL(String(f.q||'').trim().slice(0,60),domains)};
    }
    if(action==='forward-opening'){
      const receipt=forwardOpening(game,f);
      game.save();
      if(game.s.communityLead?.id===f.id)return {goto:DIR_HOST+'/openings',receipt};
      return {goto:DIR_HOST+'/inquiries?id='+encodeURIComponent(f.id),receipt};
    }
    if(action==='client-checkin'||action==='client-brief'){
      const receipt=contactAction(game,{id:f.id,action:action.slice(7),ref:f.ref,low:f.low});
      game.save();
      return {goto:DIR_HOST+'/inquiries?id='+encodeURIComponent(f.id),receipt};
    }
    if(action==='pi-accept'||action==='pi-file'){
      const receipt=payAction(game,action,f);
      game.save();
      return {goto:DIR_HOST+'/inquiries?id='+encodeURIComponent(f.id),receipt};
    }
    if(action==='checkout-intro'){
      const receipt=requestIntroduction(game,f.id,f.target);
      game.save();
      return {goto:DIR_HOST+'/work?id='+encodeURIComponent(f.id),receipt};
    }
    if(action==='checkout-fix'){
      const receipt=reconcileCheckout(game,f.id,f.ref,f.total);
      game.save();
      return {goto:DIR_HOST+'/work?id='+encodeURIComponent(f.id),receipt};
    }
    if(action==='directory-follow')return {goto:DIR_HOST+'/following',receipt:followBusiness(game,f.id,f.follow==='yes')};
    return { goto: DIR_HOST + '/find?q=' + encodeURIComponent((f.q || '').trim()) }; },
});

// ===================== business websites =====================
registerSite({
  id: 'business',
  match: (game, host) => { const o = orgForHost(game, host); return (o && o.kind !== 'bank') ? { org: o } : null; },
  index: (game) => Object.values(game.world.sim.orgs).filter(o => o.kind !== 'bank').flatMap(o => {
    const pub=businessPublic(game,o.id);
    return [{url:o.domain,title:o.name,snippet:`${o.label} in ${game.world.sim.town}.`,text:`${o.name} ${o.label} ${o.kind} business company`},
      ...pub.news.map(n=>({url:o.domain+'/news?id='+n.id,title:n.title+' — '+o.name,text:n.body,snippet:n.body.slice(0,140),minute:n.minute})),
      ...(pub.reviews.length?[{url:o.domain+'/reviews',title:'Customer reviews — '+o.name,text:pub.reviews.map(r=>(game.world.sim.people[r.author]?.full||'Resident')+' '+r.product+' '+r.body).join(' '),snippet:pub.reviews.length+' published customer reviews',minute:pub.reviews[0]?.minute}]:[])];
  }),
  render(game, req) {
    const o = req.ctx.org, sim = game.world.sim;
    const hasShop = (o.products && o.products.length) || o.kind === 'tech';
    const nav = link(o.domain, 'Home') + ' · ' + (hasShop ? link(o.domain + '/shop', 'Shop') + ' · ' : '') + link(o.domain + '/team', 'Team') + ' · ' + link(o.domain + '/contact', 'Contact') + ' · ' + link(o.domain+'/news','News') + ' · ' + link(o.domain+'/reviews','Reviews');
    const pub=businessPublic(game,o.id), avg=reviewAverage(game,o.id);
    if(req.path==='/news'){
      const selected=req.query.id?pub.news.filter(n=>String(n.id)===req.query.id):pub.news;
      if(req.query.id&&!selected.length)return offline(req);
      const rows=selected.map(n=>'<div class="wart"><h3>'+esc(n.title)+'</h3><p class="wdim">'+esc(C.fmt(n.minute).long)+' · '+(n.caseId?'Checkout notice':n.source==='monitoring'?'Monitoring agreement':n.source==='company'?'Company announcement':'Public news report')+'</p><p>'+esc(n.body)+'</p><p>'+(n.caseId?link(DIR_HOST+'/work?id='+n.caseId,'View work order'):n.source==='monitoring'?link(DIR_HOST+'/coverage','Review desk'):n.source==='company'?link(o.domain+'/shop','Current catalogue'):link(newsHost(game),'The Dispatch'))+'</p></div>').join('');
      return page(req,o.name+' — News',chrome(req,o.name,'<h1>News &amp; announcements</h1>'+(rows||'<p class="wdim">No announcements yet.</p>'),nav));
    }
    if(req.path==='/reviews'){
      const pending=(game.p.receipts||[]).filter(x=>x.sale&&x.org===o.id&&!x.reviewed);
      const form=pending.length?`<form data-action="review-purchase" class="wloan wform">
        <h2>Review a purchase</h2><label>Purchase <select name="sale">${pending.map(x=>'<option value="'+esc(x.sale)+'">'+esc(x.item+' · '+C.fmt(x.minute).date)+'</option>').join('')}</select></label>
        <label>Rating <select name="rating" required><option value="">Choose stars</option>${[5,4,3,2,1].map(n=>'<option value="'+n+'">'+'★'.repeat(n)+'</option>').join('')}</select></label>
        <label>Public review <textarea name="body" rows="3" maxlength="240" required></textarea></label>
        <p class="wdim">Published anonymously. One review per purchase.</p><button type="submit">Publish review</button></form>`:'';
      const feedback=req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'';
      const rows=pub.reviews.map(r=>{
        const p=sim.people[r.author];
        return '<div class="wart"><h3><code>R'+esc(r.id)+'</code> · '+esc(stars(r.rating/5))+' · '+esc(r.product)+'</h3><p class="wdim">'+(p?link(DIR_HOST+'/person/'+p.id,p.full):'Resident')+' · '+esc(C.fmt(r.minute).long)+' · Verified purchase</p><p>'+esc(r.body)+'</p></div>';
      }).join('');
      return page(req,o.name+' — Reviews',chrome(req,o.name,'<h1>Customer reviews</h1>'+feedback+form+(avg===null?'<p class="wdim">No published reviews yet.</p>':'<p>'+avg.toFixed(1)+' / 5 · '+pub.reviews.length+' recent reviews</p>')+'<p class="wdim">Reviews from verified customers.</p>'+rows,nav));
    }
    if (req.path === '/shop' && hasShop) {
      const listings = game.storeListings(o);
      const pending=game.p.receipts?.some(x=>x.sale&&x.org===o.id&&!x.reviewed);
      const note=(openCheckout(game)?.org===o.id?'<p>Checkout on hold. '+link(DIR_HOST+'/work','Review the open work order')+'</p>':'')+(req.receipt?'<p role="status">'+esc(req.receipt)+'</p>':'')+(pending?'<p>'+link(o.domain+'/reviews','Review your purchase')+'</p>':'');
      const rows = listings.map(L => {
        const q = L.quality != null ? `<span class="wdim"> · ${stars(L.quality)}</span>` : '';
        const act = L.kind === 'info' ? '<span class="wdim">in store</span>' : `<form data-action="buy" class="winline"><input type="hidden" name="id" value="${esc(L.id)}"><button type="submit">Buy</button></form>`;
        return `<tr><td>${esc(L.name)}<div class="wdim" style="font-size:12px">${esc(L.sub || '')}${q}</div></td><td class="wnum">$${L.price.toLocaleString()}</td><td>${act}</td></tr>`;
      }).join('') || `<tr><td colspan="3" class="wdim">Nothing listed.</td></tr>`;
      return page(req, o.name + ' — Shop', chrome(req,o.name, `<h1>${esc(o.name)} — shop</h1>${note}<table class="wtable"><tr><th>Item</th><th>Price</th><th></th></tr>${rows}</table><p class="wdim">${o.kind === 'tech' ? 'Hardware and tools ship to your rig on purchase.' : 'Catalogue and current prices.'}</p>`, nav), { bookmarkable: false });
    }
    if (req.path === '/team') {
      const owner = o.ownerId != null ? sim.people[o.ownerId] : null;
      const staff=o.employees.map(id=>sim.people[id]).filter(Boolean).sort((a,b)=>a.full.localeCompare(b.full));
      const roles=[...new Set(staff.map(roleName))].sort();
      const role=roles.includes(req.query.role)?req.query.role:'';
      const people=staff.filter(p=>!role||roleName(p)===role);
      const tabs=['',...roles].map(r=>r===role?'<strong aria-current="page">'+esc(r||'Everyone')+'</strong>':
        link(o.domain+'/team'+(r?'?role='+encodeURIComponent(r):''),r||'Everyone')).join('');
      const rows=people.map(p=>'<article><div>'+link(DIR_HOST+'/person/'+p.id,p.full)+'<small>'+esc(roleName(p))+'</small></div><code>'+esc(p.id.toUpperCase())+'</code></article>').join('');
      const body='<section class="team-banner"><small>'+esc(o.name)+'</small><h1>Our team</h1>'+
        (owner?'<p>Owner: '+link(DIR_HOST+'/person/'+owner.id,owner.full)+'</p>':'')+'</section>'+
        '<nav class="team-roles" aria-label="Team roles">'+tabs+'</nav><p>'+people.length+' of '+staff.length+' listed · Directory references</p>'+
        '<div class="team-roster">'+(rows||'<p>No staff listed.</p>')+'</div>';
      return page(req,o.name+' — Team',chrome(req,o.name,body,nav));
    }
    if (req.path === '/contact') {
      const admin = o.adminId != null ? sim.people[o.adminId] : null;
      const email = admin ? admin.email : `info@${o.domain}`;
      return page(req, o.name + ' — Contact', chrome(req,o.name, `<h1>Contact ${esc(o.name)}</h1><table class="wtable"><tr><th>Web</th><td>${esc(o.domain)}</td></tr><tr><th>Enquiries</th><td>${admin ? link(mailUrl(email), email) : esc(email)}</td></tr>${admin ? `<tr><th>Administrator</th><td>${esc(admin.full)}</td></tr>` : ''}</table>`, nav));
    }
    const blurb = aboutBlurb(o, sim.town);
    const partners=(o.suppliers||[]).map(id=>sim.orgs[id]).filter(partner=>partner?.domain&&partner!==o);
    const suppliers=partners.length?'<h2>Our suppliers</h2><p>'+partners.map(x=>link(x.domain,x.name)).join(' · ')+'</p>':'';
    const hiring=pub.news.filter(n=>n.source==='dispatch'&&n.body.includes('looking to hire')&&game.clock.min>=n.minute&&game.clock.min-n.minute<C.DAY);
    const opening=jobOpenings(game).find(x=>x.id===o.id);
    const careers=opening?'<section class="team-hiring"><strong>Now hiring</strong><p>'+esc(opening.roles.join(' · '))+'</p>'+
      link(openingsURL(o.domain),'View listing')+'</section>':'';
    const announcement=hiring.length?'<p>'+link(o.domain+'/news?id='+hiring[0].id,'Hiring announcement')+'</p>':'';
    const rep = o.commerce ? `<p class="wdim">Business reputation: ${stars(o.commerce.reputation)}</p>` : '';
    return page(req, o.name, chrome(req,o.name, `<div class="whero"><p class="wtag">${esc(o.label)} · ${esc(sim.town)}</p><h1>${esc(o.name)}</h1><p>${esc(blurb)}</p></div>${careers}${announcement}${suppliers}${rep}${avg===null?'': '<p>'+link(o.domain+'/reviews',avg.toFixed(1)+' / 5 · '+pub.reviews.length+' recent customer reviews')+'</p>'}<p>${hasShop ? link(o.domain + '/shop', 'Visit the shop') + ' · ' : ''}${link(o.domain + '/team', 'Meet the team')} · ${link(o.domain + '/contact', 'Get in touch')}</p>`, nav));
  },
  submit(game, req, action, f) {
    const o = req.ctx.org;
    if(action==='review-purchase')return {goto:o.domain+'/reviews',receipt:reviewPurchase(game,o,f)};
    if (action === 'buy') {
      const res = game.buyFromStore(o.id, f.id);
      return {goto:o.domain+'/shop',receipt:res.ok||res.err};
    }
    return { goto: o.domain };
  },
});
// A 0–1 quality/reputation score as five stars.
function stars(q) { const n = Math.round(clamp01(q) * 5); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

// ===================== online banking =====================
// Authenticated banking over the real financial subsystem. A resident signs in
// with their account number (or login) and banking password; the player signs
// in to their own bank with their handle. Everything shown — balances, history,
// loans — is read live from the ledger, so it can never contradict the economy.
// Obtaining someone else's banking password (by cracking it) lets you into
// their account; draining it is theft the bank will flag.
// Only render account-specific figures inside the holder's authenticated bank.
function homeEstimate(game,bank,req){
 if(!game.s.credit||bank.id!==game.p.bank)return '';
 const score=game.creditScore(),gap=Math.max(0,MIN_MORTGAGE_SCORE-score);
 const last=game.s.credit.lastStatement;
 const history='<details class="credit-history"><summary>How your score changes</summary>'+
  (last?'<p>Last review · '+esc(C.fmt(last.minute).date)+' · +'+last.change+' points</p><p>Contracts completed '+last.jobs+' · Practice payments '+last.practice+' · Shop sales '+last.sales+' · '+(last.onTime?'Housing current':'No housing credit')+'</p>':'<p>Your first review is due at midnight.</p>')+
  '<p>Each completed contract or paid practice assignment adds two points. A day with Planner Shop sales adds two more. Work earns up to eight points daily. Keeping housing and services current earns one more each day.</p></details>';
 const heading='<h2>Civic Credit Registry score: '+score+'</h2>'+history;
 if(game.propertyOwned())return heading;
 const listings=game.propertyForSale(),listing=listings.find(q=>q.kind===req.query.property)||listings[0];
 if(!listing)return heading;
 const terms=mortgageTerms(listing);
 const days=terms.find(t=>String(t)===req.query.days)??STARTER_TERM;
 const {quote,arrears,utilities,cash,shortfall}=propertyCosts(game,listing,true,days);
 const compare=terms.map(t=>{
  const q=propertyCosts(game,listing,true,t).quote;
  const label=t+' days · '+money(q.payment)+'/day · '+money(scheduledTotal(q))+' total';
  return t===days?'<strong aria-current="page">'+label+'</strong>':link(bank.domain+'/loans?property='+listing.kind+'&days='+t,label);
 }).join('');
 const balance=game.p.money-cash;
 const choices=listings.map(q=>q===listing?'<strong aria-current="page">'+esc(q.name)+'</strong>':
   link(bank.domain+'/loans?property='+encodeURIComponent(q.kind),q.name)).join('');
 const item=(name,value)=>'<div><dt>'+name+'</dt><dd>'+money(value)+'</dd></div>';
 return '<section class="home-estimate"><header><small>HOME FINANCE</small><h2>'+esc(listing.name)+'</h2>'+
   '<div>'+money(listing.price)+' purchase · '+money(quote.payment)+'/day for '+quote.days+' days</div></header>'+
   '<nav aria-label="Compare property costs">'+choices+'</nav>'+
   '<nav class="mortgage-terms" aria-label="Mortgage terms">'+compare+'</nav>'+
   '<p>Totals include the down payment and scheduled payments at 15% annual interest. A longer term costs more in interest.</p>'+
   '<div class="estimate-pair"><article><h3>Checking</h3><strong>'+money(game.p.money)+'</strong>'+
   '<progress aria-label="Move-in funds" max="'+cash+'" value="'+Math.max(0,Math.min(cash,game.p.money))+'"></progress>'+
   (shortfall?money(shortfall)+' short of move-in costs':money(balance)+' left after moving')+'</article>'+
   '<article><h3>Civic Credit Registry score</h3><strong>'+score+'</strong>'+
   '<progress aria-label="Mortgage credit requirement" max="'+MIN_MORTGAGE_SCORE+'" value="'+Math.min(MIN_MORTGAGE_SCORE,score)+'"></progress>'+
   (gap?gap+' points below '+MIN_MORTGAGE_SCORE:'Minimum of '+MIN_MORTGAGE_SCORE+' met')+'</article></div>'+
   history+'<dl>'+item('Down payment',quote.down)+item('Outstanding rent and internet',arrears)+item('Electricity closeout',utilities)+item('Total due at purchase',cash)+'</dl>'+
   (balance>=0&&balance<quote.payment?'<p class="werr">Checking would be short '+money(quote.payment-balance)+' for the first payment at midnight.</p>':'')+
   '<p>Estimate only. Payments begin at the next midnight. Allow for electricity and internet service.</p>'+
   '<p>'+link(RENTAL_HOST,'Browse Prestige Rentals')+'</p></section>';
}
function mortgageStatement(game,m){
 if(!m)return '';
 const title='<b>'+esc(m.name)+' · '+(m.balance?'Mortgage':'Owned outright')+'</b>';
 const equity='<p>Balance '+money(m.balance)+' · Equity '+money(m.equity)+'</p>';
 if(!m.balance)return '<div class="wloan">'+title+equity+'</div>';
 const stamp=t=>esc(C.fmt(t).date+' '+C.fmt(t).time);
 const due=Math.min(m.balance,m.arrears+m.payment);
 const gap=Math.max(0,due-game.p.money);
 const recovery=m.arrears?
  '<div class="mortgage-due"><b>'+money(m.arrears)+' overdue</b><p>Clear all overdue payments before '+stamp(m.grace)+' to avoid foreclosure. A partial payment keeps the same deadline.</p>'+
  '<p>We retry the full overdue amount automatically when checking can cover it. You can also '+link(RENTAL_HOST,'review sale and rental options')+'.</p></div>':'';
 return '<section class="wloan mortgage-statement">'+title+equity+recovery+
  '<p>Next payment · '+stamp(m.next)+' · '+money(Math.min(m.payment,m.balance-m.arrears))+'</p>'+
  '<p>'+money(game.p.money)+' in checking · '+(gap?money(gap)+' short':'Funds available')+' for '+(m.arrears?'overdue and upcoming payments':'the next payment')+' before other bills.</p>'+
  '<form data-action="paymortgage" class="winline">'+
  '<input type="hidden" name="loan" value="'+esc(game.mortgage().id)+'"><input type="hidden" name="paid" value="'+game.mortgage().paid+'">'+
  '<input type="hidden" name="due" value="'+m.arrears+'">'+
  '<input name="amount" inputmode="numeric" aria-label="Payment amount" placeholder="Amount" required autocomplete="off">'+
  '<button type="submit">'+(m.arrears?'Pay overdue first':'Pay principal')+'</button></form>'+
  '<p class="wdim">Any extra goes toward principal. Early payments do not postpone the next due date.</p></section>';
}
function bankSession(req) { return req.sessions[req.host] || null; }
function sessAccounts(game, sess) {
  if (!sess) return [];
  if (sess.player) return game.playerAccounts();
  if (sess.personId != null) return game.accountsOfPerson(sess.personId);
  return [];
}
function money(n) { return '$' + Math.round(n).toLocaleString(); }
function acctLabel(game, id) { const a = game.acct(id); return a ? `${a.label || (a.type === 'savings' ? 'Savings' : 'Checking')} ${a.no}` : '—'; }
function bankLogin(req, brand, err) {
  const msg = err ? `<p class="werr">${esc(err)}</p>` : '';
  return page(req, brand, chrome(req,brand, `<div class="whome bank-entrance"><div class="bank-front"><small>PERSONAL BANKING</small><div class="wlogo">${esc(brand)}</div>${streetArt(req.host)}</div><section><h2>Online banking</h2><p class="wdim">Sign in to your account.</p>${msg}<form data-action="login" class="wform"><label>Account no. or login<input name="user" autocomplete="off"></label><label>Password<input name="pass" type="password" autocomplete="off"></label><button type="submit">Sign in</button></form></section></div>`));
}
registerSite({
  id: 'bank',
  match: (game, host) => { const o = orgForHost(game, host); return (o && o.kind === 'bank') ? { org: o } : null; },
  index: (game) => Object.values(game.world.sim.orgs).filter(o => o.kind === 'bank').map(o => ({
    url: o.domain, title: o.name, snippet: `Online banking — ${o.label} in ${game.world.sim.town}.`,
    text: `${o.name} bank banking account savings loan login online ${o.label}`,
  })),
  render(game, req) {
    const bank = req.ctx.org, brand = bank.name;
    const sess = bankSession(req);
    if (!sess) return bankLogin(req, brand, req.query.err ? 'Incorrect account or password.' : '');
    const holder = sess.player ? game.p.user : (game.world.sim.people[sess.personId] || {}).full;
    if (!holder) return bankLogin(req, brand, 'Session expired.');
    const nav = link(bank.domain, 'Accounts') + ' · ' + link(bank.domain + '/transfer', 'Transfer') + ' · ' + link(bank.domain + '/loans', 'Loans') + ' · ' + `<a role="link" tabindex="0" class="wl" data-action="logout">Sign out</a>`;
    const accts = sessAccounts(game, sess);
    // Single account statement
    const am = req.path.match(/^\/acct\/(a\d+)/);
    if (am) {
      if (!accts.includes(am[1])) return page(req, brand, chrome(req,brand, `<p class="werr">Not authorised for that account.</p>`, nav), { bookmarkable: false });
      const a = game.acct(am[1]);
      const hist = a.history.slice().reverse();
      const rows = hist.length ? hist.map(h => { const f = C.fmt(h.t); return `<tr><td class="wdim">${esc(f.date)}</td><td>${esc(h.desc)}</td><td class="wdim">${esc(h.other)}</td><td class="wnum ${h.amt < 0 ? 'wneg' : 'wpos'}">${h.amt < 0 ? '−' : '+'}${money(Math.abs(h.amt))}</td></tr>`; }).join('') : `<tr><td colspan="4" class="wdim">No transactions yet.</td></tr>`;
      return page(req, `${brand} — ${a.no}`, chrome(req,brand, `<h1>${esc(a.label || (a.type === 'savings' ? 'Savings' : 'Checking'))} · ${esc(a.no)}</h1><p class="wbal">Balance ${money(game.acctBalance(a.id))}</p><table class="wtable"><tr><th>Date</th><th>Description</th><th>Counterparty</th><th>Amount</th></tr>${rows}</table>`, nav), { bookmarkable: false });
    }
    // Transfer
    if (req.path === '/transfer') {
      const opts = accts.map(id => `<option value="${id}">${esc(acctLabel(game, id))} — ${money(game.acctBalance(id))}</option>`).join('');
      const note = req.query.ok ? `<p class="wok">Transfer complete.</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
      return page(req, brand + ' — Transfer', chrome(req,brand, `<h1>Move money</h1>${note}<form data-action="transfer" class="wform"><label>From<select name="from">${opts}</select></label><label>To account no.<input name="to" autocomplete="off" placeholder="ACC…"></label><label>Amount<input name="amount" autocomplete="off" inputmode="numeric"></label><label>Memo<input name="memo" autocomplete="off" placeholder="optional"></label><button type="submit">Send</button></form><p class="wdim">Transfers between accounts are immediate and final.</p>`, nav), { bookmarkable: false });
    }
    // Loans
    if (req.path === '/loans') {
      const loans = sess.personId != null ? game.loansOf(sess.personId) : [];
      const chk = accts.find(id => game.acct(id).type === 'checking');
      const note = req.query.paid ? `<p class="wok">Payment applied.</p>` : (req.query.lerr ? `<p class="werr">${esc(req.query.lerr)}</p>` : '');
      const mortgage=sess.player&&bank.id===game.p.bank?game.mortgageView?.():null;
      const mortgageRow=mortgageStatement(game,mortgage);
       const rows = loans.length ? loans.map(l => { const f = C.fmt(l.nextDue); return `<div class="wloan"><div><b>${esc(l.no)}</b> · ${esc(bank.name)}${l.status === 'default' ? ' · <span class="wneg">in default</span>' : ''}</div><div>Outstanding ${money(l.balance)} · ${(l.rate * 100).toFixed(1)}% APR · payment ${money(l.payment)} due ${esc(f.date)}</div><form data-action="payloan" class="winline"><input type="hidden" name="loan" value="${esc(l.id)}"><input name="amount" placeholder="${Math.round(l.payment)}" inputmode="numeric" autocomplete="off"><button type="submit">Pay</button></form></div>`; }).join('') : mortgage?.balance?'':'<p class="wdim">No outstanding loans.</p>';
      return page(req, brand + ' — Loans', chrome(req,brand, `<h1>Loans</h1>${sess.player?homeEstimate(game,bank,req):''}${note}${chk ? '' : '<p class="wdim">No checking account to pay from.</p>'}${mortgageRow}${rows}`, nav), { bookmarkable: false });
    }
    // Dashboard
    const cards = accts.map(id => { const a = game.acct(id); return `<div class="wacct">${link(bank.domain + '/acct/' + id, (a.label || (a.type === 'savings' ? 'Savings' : 'Checking')) + ' · ' + a.no, 'wrtitle')}<div class="wbal">${money(game.acctBalance(id))}</div></div>`; }).join('');
    const bills=sess.player?game.livingBills():null;
    const budget=bills?`<div class="wacct"><b>Daily housing &amp; internet</b><div>${money(bills.rate)} per day · outstanding ${money(bills.arrears)}</div><div class="wdim">${bills.runway==null?'No active recurring housing or internet charges':bills.runway.toFixed(1)+' days of checking reserves, excluding compute expenses'}</div></div>`:'';
    return page(req, brand, chrome(req,brand, `<h1>${esc(bank.name)}</h1><p class="wdim">Signed in as ${esc(holder)}. Savings rate: ${(game.bankRates().savings * 100).toFixed(2)}% annually · central bank benchmark: ${(game.bankRates().base * 100).toFixed(2)}%.</p><div class="waccts">${cards || '<p class="wdim">No accounts.</p>'}</div>${budget}<p>${link(bank.domain + '/transfer', 'Move money')} · ${link(bank.domain + '/loans', 'Loans')}</p>`, nav), { bookmarkable: false });
  },
  submit(game, req, action, f) {
    const host = req.host, bank = req.ctx.org;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim(), pass = f.pass || '';
      // Player's own bank.
      if (bank.id === game.p.bank && user.toLowerCase() === (game.p.user || '').toLowerCase() && pass === game.p.bankPw) {
        return { setSession: { host, data: { player: true } }, goto: host };
      }
      if(game.livingRestricted?.())return {goto:host+'/?err=1'};
      // A resident who banks here, by account number, login or email.
      const sim = game.world.sim;
      const ul = user.toLowerCase();
      const person = sim.order.map(id => sim.people[id]).find(p => p.bank === bank.id && p.bankPw === pass && (p.acct === user || p.login === ul || p.email === ul));
      if (person) return { setSession: { host, data: { personId: person.id } }, goto: host };
      return { goto: host + '/?err=1' };
    }
    const sess = req.sessions[host];
    if (!sess) return { goto: host + '/?err=1' };
    const accts = sessAccounts(game, sess);
    if (action === 'transfer') {
      if (!accts.includes(f.from)) return { goto: host + '/transfer?err=' + encodeURIComponent('Pick one of your accounts.') };
      const amt = Math.round(parseFloat(f.amount));
      const res = game.transfer(f.from, f.to, amt, (f.memo || '').slice(0, 40) || 'Transfer', !!sess.player);
      if (res.error) return { goto: host + '/transfer?err=' + encodeURIComponent(res.error) };
      return { goto: host + '/transfer?ok=1' };
    }
    if(action==='paymortgage'){
      if(!sess.player||bank.id!==game.p.bank)return {goto:host+'/loans'};
      const m=game.mortgage();
      if(!m||f.loan!==m.id||String(m.paid)!==f.paid||String(game.mortgageView().arrears)!==f.due)
        return {goto:host+'/loans?lerr='+encodeURIComponent('Mortgage changed. Review the latest statement before paying.')};
      const r=game.mortgagePay(Number(f.amount));
      return {goto:host+'/loans?'+(r.err?'lerr='+encodeURIComponent(r.err):'paid=1')};
    }
    if (action === 'payloan') {
      const chk = accts.find(id => game.acct(id).type === 'checking');
      const amt = Math.round(parseFloat(f.amount));
      if (!chk) return { goto: host + '/loans?lerr=' + encodeURIComponent('No checking account.') };
      const res = game.payLoanFrom(f.loan, chk, amt);
      if (res.error) return { goto: host + '/loans?lerr=' + encodeURIComponent(res.error) };
      return { goto: host + '/loans?paid=1' };
    }
    return { goto: host };
  },
});

// ===================== HushX crypto exchange =====================
// A functional exchange over the HushCoin market. Fiat moves through the ledger;
// crypto balances live in wallets. Every order previews its fee and the final
// amount before the player confirms.
function nulSpark(hist) {
  if (!hist || hist.length < 2) return '<p class="wdim">Not enough history yet.</p>';
  const pts = hist.slice(-60), ps = pts.map(h => h.p), min = Math.min(...ps), max = Math.max(...ps);
  const W = 520, H = 120, pad = 6;
  const x = i => pad + i * (W - 2 * pad) / (pts.length - 1);
  const y = p => H - pad - (max === min ? 0.5 : (p - min) / (max - min)) * (H - 2 * pad);
  const d = pts.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h.p).toFixed(1)}`).join(' ');
  return `<svg class="nulchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}"/></svg><div class="wdim" style="display:flex;justify-content:space-between"><span>$${min.toFixed(2)}</span><span>last ${pts.length} days</span><span>$${max.toFixed(2)}</span></div>`;
}
function nulLogin(req, err) {
  const msg = err ? `<p class="werr">${esc(err)}</p>` : '';
  return page(req, 'HushX', chrome(req,'HushX', `<div class="whome"><div class="wlogo">HushX</div><p class="wdim">The HushCoin exchange. Sign in to trade.</p>${msg}<form data-action="login" class="wform"><label>Username<input name="user" autocomplete="off"></label><label>Password<input name="pass" type="password" autocomplete="off"></label><button type="submit">Sign in</button></form></div>`));
}
registerSite({
  id: 'exchange',
  match: (game, host) => host === CRYPTO.exHost ? {} : null,
  index: (game) => [{ url: CRYPTO.exHost, title: 'HushX — HushCoin exchange', snippet: `Buy and sell HushCoin (HUSH). Last $${game.s.crypto ? game.s.crypto.price.toFixed(2) : CRYPTO.initPrice}.`, text: 'hushx hushcoin hush crypto cryptocurrency exchange buy sell trade market' }],
  render(game, req) {
    const host = req.host, cr = game.s.crypto;
    if (!req.sessions[host] || !req.sessions[host].player) return nulLogin(req, req.query.err ? 'Incorrect username or password.' : '');
    const price = cr.price;
    const nav = link(host, 'Trade') + ' · ' + link(host + '/chart', 'Chart') + ' · ' + `<a role="link" tabindex="0" class="wl" data-action="logout">Sign out</a>`;
    const ex = game.wallet(cr.player.exWallet);
    const banner = `<div class="nulticker"><span class="wlogo" style="font-size:20px">HUSH</span> <b>$${price.toFixed(2)}</b> <span class="wdim">· your exchange balance ${game.fmtNul(ex.balance)} (~$${Math.round(game.fiatOf(ex.balance)).toLocaleString()})</span></div>`;
    if (req.path === '/chart') return page(req, 'HushX — Chart', chrome(req,'HushX', `${banner}<h2>HushCoin price</h2>${nulSpark(cr.history)}`, nav), { bookmarkable: false });
    // Buy preview + confirm
    if (req.path === '/buy') {
      const amt = Math.max(0, Math.round(+req.query.amt || 0));
      const q = game.quoteBuy(amt);
      return page(req, 'HushX — Buy', chrome(req,'HushX', `${banner}<h2>Buy HUSH</h2><table class="wtable"><tr><th>Spend</th><td class="wnum">$${q.fiat.toLocaleString()}</td></tr><tr><th>Fee (${Math.round(CRYPTO.buyFee * 100)}%)</th><td class="wnum">$${q.fee.toLocaleString()}</td></tr><tr><th>Fill price</th><td class="wnum">$${q.execPrice.toFixed(2)}</td></tr><tr><th>You receive</th><td class="wnum wpos">${game.fmtNul(q.nulOut)} HUSH</td></tr></table><form data-action="buy" class="winline"><input type="hidden" name="amt" value="${q.fiat}"><button type="submit">Confirm purchase</button></form><div style="margin-top:8px">${link(host, '← Back')}</div>`, nav), { bookmarkable: false });
    }
    // Sell preview + confirm
    if (req.path === '/sell') {
      const nul = Math.max(0, +req.query.amt || 0);
      const nits = game._nits(nul);
      const q = game.quoteSell(nits);
      return page(req, 'HushX — Sell', chrome(req,'HushX', `${banner}<h2>Sell HUSH</h2><table class="wtable"><tr><th>Sell</th><td class="wnum">${game.fmtNul(nits)} HUSH</td></tr><tr><th>Fill price</th><td class="wnum">$${q.execPrice.toFixed(2)}</td></tr><tr><th>Gross</th><td class="wnum">$${q.gross.toLocaleString()}</td></tr><tr><th>Fee (${Math.round(CRYPTO.sellFee * 100)}%)</th><td class="wnum">$${q.fee.toLocaleString()}</td></tr><tr><th>You receive</th><td class="wnum wpos">$${q.net.toLocaleString()}</td></tr></table><form data-action="sell" class="winline"><input type="hidden" name="amt" value="${nul}"><button type="submit">Confirm sale</button></form><div style="margin-top:8px">${link(host, '← Back')}</div>`, nav), { bookmarkable: false });
    }
    // Dashboard
    const note = req.query.ok ? `<p class="wok">${esc(req.query.ok)}</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
    const wopts = game.playerWallets().map(w => `<option value="${w.id}">${esc(w.label)} · ${esc(w.addr)} (${game.fmtNul(w.balance)})</option>`).join('');
    const hist = ex.history.slice().reverse().slice(0, 12).map(h => { const f = C.fmt(h.t); return `<tr><td class="wdim">${esc(f.date)}</td><td>${esc(h.desc)}</td><td class="wnum ${h.amt < 0 ? 'wneg' : 'wpos'}">${h.amt < 0 ? '−' : '+'}${game.fmtNul(Math.abs(h.amt))}</td></tr>`; }).join('') || `<tr><td colspan="3" class="wdim">No activity yet.</td></tr>`;
    const body = `${banner}${note}
      <div class="nulgrid">
        <div class="nulcard"><h3>Buy HUSH</h3><form data-action="buyq" class="wform"><label>Spend (USD)<input name="amt" inputmode="numeric" placeholder="e.g. 500"></label><button type="submit">Preview</button></form></div>
        <div class="nulcard"><h3>Sell HUSH</h3><form data-action="sellq" class="wform"><label>Sell (HUSH)<input name="amt" inputmode="decimal" placeholder="e.g. 5"></label><button type="submit">Preview</button></form></div>
      </div>
      <h3>Move HUSH between your wallets</h3>
      <form data-action="move" class="wform"><label>From<select name="from">${wopts}</select></label><label>To address<input name="to" autocomplete="off" placeholder="HUSH1…"></label><label>Amount (HUSH)<input name="amt" inputmode="decimal"></label><button type="submit">Send (${Math.round(CRYPTO.transferFee * 100)}% fee)</button></form>
      <p class="wdim">Deposit to the exchange by sending to ${esc(ex.addr)}. Withdraw by sending from here to one of your wallets.</p>
      <h3>Recent exchange activity</h3><table class="wtable"><tr><th>Date</th><th>Detail</th><th>Amount</th></tr>${hist}</table>
      <p class="wdim">Exchange reserves: ${game.fmtNul(cr.exchange.nulReserve)} HUSH · $${Math.round(game.acctBalance(cr.fiatAcct)).toLocaleString()} cash.</p>`;
    return page(req, 'HushX', chrome(req,'HushX', body, nav), { bookmarkable: false });
  },
  submit(game, req, action, f) {
    const host = req.host, cr = game.s.crypto;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim().toLowerCase(), pass = f.pass || '';
      if (user === (game.p.user || '').toLowerCase() && pass === game.p.exPw) return { setSession: { host, data: { player: true } }, goto: host };
      return { goto: host + '/?err=1' };
    }
    if (!req.sessions[host] || !req.sessions[host].player) return { goto: host + '/?err=1' };
    if (action === 'buyq') return { goto: host + '/buy?amt=' + encodeURIComponent(Math.max(0, Math.round(+f.amt || 0))) };
    if (action === 'sellq') return { goto: host + '/sell?amt=' + encodeURIComponent(Math.max(0, +f.amt || 0)) };
    if (action === 'buy') { const res = game.buyCrypto(Math.round(+f.amt || 0)); return { goto: host + '/?' + (res.ok ? 'ok=' + encodeURIComponent(`Bought ${game.fmtNul(res.nulOut)} HUSH.`) : 'err=' + encodeURIComponent(res.err)) }; }
    if (action === 'sell') { const res = game.sellCrypto(game._nits(+f.amt || 0)); return { goto: host + '/?' + (res.ok ? 'ok=' + encodeURIComponent(`Sold for $${res.net.toLocaleString()}.`) : 'err=' + encodeURIComponent(res.err)) }; }
    if (action === 'move') { const res = game.cryptoTransfer(f.from, (f.to || '').trim(), game._nits(+f.amt || 0)); return { goto: host + '/?' + (res.ok ? 'ok=' + encodeURIComponent(`Sent ${game.fmtNul(res.recv)} HUSH (fee ${game.fmtNul(res.fee)}).`) : 'err=' + encodeURIComponent(res.err)) }; }
    return { goto: host };
  },
});

// ===================== webmail providers =====================
registerSite({
  id: 'mail',
  match: (game, host) => D.MAIL_PROVIDERS.includes(host) ? { provider: host } : null,
  index: (game) => D.MAIL_PROVIDERS.map(h => ({ url: h, title: h + ' webmail', snippet: 'Web-based email. Sign in to read your mail.', text: `${h} webmail email mail login inbox` })),
  render(game, req) {
    const host = req.host;
    const sess = req.sessions[host];
    const brand = host + ' mail';
    const who = mailWho(game, sess);
    if (!who) return loginPage(req, host, req.query.err ? 'Incorrect email or password.' : '');
    const nav = link(host + '/inbox', 'Inbox') + ' · ' + link(host + '/sent', 'Sent') + ' · ' + link(host + '/compose', 'Compose') + ' · ' + `<a role="link" tabindex="0" class="wl" data-action="logout">Sign out</a>`;
    // Compose
    if (req.path === '/compose') {
      const to = req.query.to || '', subj = req.query.subj || '';
      const note = req.query.sent ? `<p class="wok">${esc(req.query.notice||"Message sent.")}</p>` : (req.query.err ? `<p class="werr">${esc(req.query.err)}</p>` : '');
      if(who.player)return page(req,brand+' — compose',chrome(req,brand,`<h2>New message</h2>${note}<form data-action="compose" data-mail-compose class="wform wcompose">${composeMarkup(game,{to,subj})}<button type="submit">Send</button></form>`,nav),{bookmarkable:false});
      return page(req, brand + ' — compose', chrome(req,brand, `<h2>New message</h2>${note}<form data-action="compose" class="wform wcompose"><label>To<input name="to" value="${esc(to)}" autocomplete="off" placeholder="name@provider"></label><label>Subject<input name="subj" value="${esc(subj)}" autocomplete="off"></label><label>Message<textarea name="body" rows="7"></textarea></label><button type="submit">Send</button></form>`, nav), { bookmarkable: false });
    }
    // Sent box
    if (req.path === '/sent') {
      const box = (who.sent || []).slice().reverse();
      const rows = box.length ? box.map((msg,i) => `<tr class="wmrow"><td class="wdim">${esc(mailDate(msg))}</td><td>${esc(msg.to || '')}</td><td>${link(host+'/sent/'+(box.length-1-i),msg.subj)}</td></tr>`).join('') : `<tr><td colspan="3" class="wdim">No sent mail.</td></tr>`;
      return page(req, who.email + ' — sent', chrome(req,brand, `<h2>Sent</h2><table class="wtable wmtable"><tr><th>Date</th><th>To</th><th>Subject</th></tr>${rows}</table>`, nav), { bookmarkable: false });
    }
    // Single message (mark read)
    const mm = req.path.match(/^\/(inbox|sent)\/(\d+)$/);
    if (mm) {
      const msg = (who[mm[1]] || [])[+mm[2]];
      if (!msg) return page(req, brand, chrome(req,brand, `<p class="wdim">Message not found.</p>${link(host + '/inbox', 'Back to inbox')}`, nav));
      msg.read = true;
      const reviewStatus=who.player&&mm[1]==='sent'?mailReviewStatus(game,msg):null;
      const requestStatus=reviewStatus?'<p class="wdim">'+esc(reviewStatus)+'</p>':'';
      const attachments=(msg.attachments||[]).map((a,i)=>'<div class="wloan">'+esc(a.name)+' · '+(a.executable?'Binary file':a.content.length+' characters')+(who.player?'<form data-action="save-attachment" class="wform"><input type="hidden" name="box" value="'+mm[1]+'"><input type="hidden" name="index" value="'+mm[2]+'"><input type="hidden" name="attachment" value="'+i+'"><button type="submit">Save attachment</button></form>':'')+'</div>').join('');
      const reply = mm[1]==='sent'?'': `<form data-action="compose" class="wform wreply"><input type="hidden" name="to" value="${esc(msg.from)}"><input type="hidden" name="subj" value="re: ${esc(msg.subj)}"><label>Reply<textarea name="body" rows="4"></textarea></label><button type="submit">Send reply</button></form>`;
      return page(req, msg.subj, chrome(req,brand, `<div class="wmsg"><div class="wmhead"><b>${esc(msg.subj)}</b><br><span class="wdim">From ${esc(msg.from)} · To ${esc(msg.to||who.email)} · ${esc(mailDate(msg))}</span></div><div class="wmbody">${esc(msg.body)}</div></div>${requestStatus}${attachments}${reply}<div style="margin-top:10px">${link(host + '/inbox', '← Inbox')}</div>`, nav), { bookmarkable: false });
    }
    // Inbox (newest first; links use the real array index)
    const mail = who.inbox || [];
    const rows = mail.length ? mail.map((msg, i) => ({ msg, i })).reverse().map(({ msg, i }) =>
      `<tr class="wmrow"><td>${msg.read ? '' : '<span class="wunread">●</span>'}</td><td>${link(host + '/inbox/' + i, msg.from)}</td><td>${link(host + '/inbox/' + i, msg.subj)}</td><td class="wdim">${esc(mailDate(msg))}</td></tr>`).join('') : `<tr><td colspan="4" class="wdim">Inbox empty.</td></tr>`;
    return page(req, who.email + ' — inbox', chrome(req,brand, `<h2>${esc(who.email)}</h2><table class="wtable wmtable"><tr><th></th><th>From</th><th>Subject</th><th>Date</th></tr>${rows}</table>`, nav), { bookmarkable: false });
  },
  submit(game, req, action, f) {
    const host = req.host;
    if (action === 'logout') return { clearSession: host, goto: host };
    if (action === 'login') {
      const user = (f.user || '').trim().toLowerCase();
      const pass = f.pass || '';
      const email = user.includes('@') ? user : `${user}@${host}`;
      // The player's own webmail, then any resident's.
      if (game.p.email && game.p.email.toLowerCase() === email && game.p.emailPw === pass) return { setSession: { host, data: { player: true } }, goto: host + '/inbox' };
      if(game.livingRestricted?.())return {goto:host+'/?err=1'};
      const sim = game.world.sim;
      const person = sim.order.map(id => sim.people[id]).find(p => p.email === email && p.emailPw === pass);
      if (person) return { setSession: { host, data: { personId: person.id } }, goto: host + '/inbox' };
      return { goto: host + '/?err=1' };
    }
    if(action==='save-attachment'){
      const who=mailWho(game,req.sessions[host]);
      if(!who?.player||!['inbox','sent'].includes(f.box))return {goto:host};
      const msg=who[f.box]?.[Number(f.index)],a=msg?.attachments?.[Number(f.attachment)];
      const r=saveMailAttachment(game,a);return r.ok?{goto:host+'/'+f.box+'/'+Number(f.index)}:{mailError:r.err};
    }
    if (action === 'compose') {
      const sess = req.sessions[host];
      const who = mailWho(game, sess);
      if (!who) return { goto: host + '/?err=1' };
      if(who.player){const r=sendPlayerMail(game,f);return r.ok?{goto:host+'/compose?sent=1&notice='+encodeURIComponent(r.message)}:{mailError:r.err};}
      if(f.intent&&f.intent!=='general')return {mailError:'Actionable requests must originate from your own mailbox.'};
      const to = (f.to || '').trim(), subj = (f.subj || '').slice(0, 80), body = (f.body || '').slice(0, 2000);
      if (!to) return { goto: host + '/compose?err=' + encodeURIComponent('Enter a recipient.') };
      // Player sends (and may get a reply); a cracked NPC account sends as them.
      const res = who.player ? game.playerSendEmail(to, subj, body) : game.sendEmail(who.email, to, subj, body);
      if (!res || !res.ok) return { goto: host + '/compose?err=' + encodeURIComponent('No account at that address.') + '&to=' + encodeURIComponent(to) };
      return { goto: host + '/compose?sent=1' };
    }
    return { goto: host };
  },
});
// Resolve the mailbox for a session: the player's own, or a resident's.
function mailWho(game, sess) {
  if (!sess) return null;
  if (sess.player) return { player: true, email: game.p.email, inbox: game.s.player.mail, sent: game.s.player.sent };
  if (sess.personId != null) { const p = game.world.sim.people[sess.personId]; return p ? { personId: p.id, email: p.email, inbox: p.mail, sent: p.sent } : null; }
  return null;
}
function mailDate(msg) { if (msg.t == null) return ''; const f = C.fmt(msg.t); return f.date; }
function loginPage(req, host, err) {
  const brand = host + ' mail';
  const msg = err ? `<p class="werr">${esc(err)}</p>` : '';
  return { ok: true, title: brand, bookmarkable: true, body: chrome(req,brand,
    `<div class="whome"><div class="wlogo">${esc(host)}</div><p class="wdim">Sign in to your mailbox.</p>${msg}<form data-action="login" class="wform"><label>Email<input name="user" placeholder="name@${esc(host)}" autocomplete="off"></label><label>Password<input name="pass" type="password" autocomplete="off"></label><button type="submit">Sign in</button></form></div>`) };
}

// ===================== newspaper =====================
registerSite({
  id: 'news',
  match: (game, host) => host === newsHost(game) ? {} : null,
  index: (game) => [{ url: newsHost(game), title: `The ${game.world.sim.town} Dispatch`, snippet: 'Daily news for ' + game.world.sim.town + '.', text: `news newspaper dispatch ${game.world.sim.town}` }, ...(game.s.news||[]).map(e=>({url:newsHost(game)+'/ed/'+e.idx,title:'The '+game.world.sim.town+' Dispatch — '+e.date,text:e.items.map(i=>i.h+' '+i.b).join(' '),snippet:e.items[0]?.b||'',minute:e.idx*C.DAY+C.PAPER_MIN}))],
  render(game, req) {
    const sim = game.world.sim;
    const brand = `The ${sim.town} Dispatch`;
    const eds = game.s.news || [];
    if(req.path==='/incidents'){
      const reports=dispatchArchive(game);
      const rows=reports.map(c=>'<article class="wart"><small>'+esc(C.fmt(c.minute).long+' '+C.fmt(c.minute).time)+'</small><p>'+link(newsHost(game)+'/event/'+c.id,c.report)+'</p></article>').join('');
      return page(req,brand+' — Incident archive',chrome(req,brand,'<h1>Incident archive</h1>'+(rows||'<p>No recent reports.</p>')+link(DIR_HOST+'/police','Police evidence requests')));
    }
    if(req.path.startsWith('/event/')){
      const id=req.path.slice(7),event=publicEvent(game,id);
      const archived=eds.flatMap(e=>e.items).find(it=>it.eventId===id);
      const text=event?.text||archived?.b||retainedPublicReport(game,id)?.text;
      if(!text)return offline(req);
      const reportMinute=event?.m??retainedPublicReport(game,id)?.m;
      const stamp=Number.isFinite(reportMinute)?'<p>'+esc(C.fmt(reportMinute).long+' '+C.fmt(reportMinute).time)+'</p>':'';
      observePublicReport(game,id,text);
      return page(req,brand+' — '+id,chrome(req,brand,'<h2>Public event report</h2>'+stamp+'<p>'+esc(text)+'</p><p class="wdim">Event reference: '+esc(id)+'</p><p class="wdim">Use the reference when submitting independent findings through Mail; public reports alone may not establish a conclusion.</p><p>'+link(newsHost(game),'Recent editions')+' · '+link(DIR_HOST+'/police','Police evidence requests')+'</p>'));
    }
    const m = req.path.match(/^\/ed\/(\d+)/);
    const ed = m ? eds.find(e => e.idx === +m[1]) : eds[0];
    if (!ed) return page(req, brand, chrome(req,brand, `<div class="wlogo">${esc(brand)}</div><p class="wdim">This edition is unavailable. New editions arrive daily at 5 a.m.</p>`));
    for(const it of ed.items)if(it.eventId)observePublicReport(game,it.eventId,it.b);
    if(!ed.read){ed.read=true;game.save?.();}
    const archive = eds.slice(0, 8).map(e => link(newsHost(game) + '/ed/' + e.idx, e.date)).join(' · ');
    const items = ed.items.map(it => `<div class="wart"><div class="warth">${esc(it.h)}</div><div class="wartb">${esc(it.b)}</div>${it.eventId?'<p class="wdim">Event reference: '+link(newsHost(game)+'/event/'+it.eventId,it.eventId)+'</p>':''}</div>`).join('');
    return page(req, brand + ' — ' + ed.date, chrome(req,brand, `<div class="wmast">${esc(brand)}</div><div class="edition-date">${esc(ed.date)} · Morning edition</div><div class="dispatch-stories">${items}</div><div class="warch">Recent editions · ${archive}</div>`));
  },
});

// ---- small shared derivations (public info only) ----
function employerName(sim, p) { const o = p.employer != null ? sim.orgs[p.employer] : null; return o ? o.name : null; }
function roleName(p) { return (p.role || 'staff').replace(/_/g, ' '); }
function mailUrl(email) { const at = email.indexOf('@'); return at >= 0 ? email.slice(at + 1) : email; }
function aboutBlurb(o, town) {
  const by = {
    bank: 'offering savings and lending to the people of', clinic: 'providing care to', school: 'educating the young people of',
    retail: 'serving shoppers in', tech: 'building software from', law: 'advising clients across', news: 'reporting on',
    logistics: 'moving freight through', utility: 'keeping the lights on in',
  }[o.kind] || 'doing business in';
  return `${o.name} is a ${o.label.toLowerCase()} ${by} ${town}.`;
}


// ===================== Accomplice: private fictional underground =====================
registerSite({
  id:'relay', match:(game,host)=>(host===UNDERGROUND.host||host===UNDERGROUND.legacyHost)?{}:null,
  // Intentionally omitted from public search indexing.
  render(game,req){
    const u=game.s.underground,p=u.player,host=UNDERGROUND.host;
    const notice=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':req.query.ok?'<p class="wpos">'+esc(req.query.ok)+'</p>':'';
    if(!p.invited)return page(req,'Accomplice',chrome(req,'ACCOMPLICE / PRIVATE', '<p class="wdim">Invitation required. No public registration.</p>'));
    if(!p.joined)return page(req,'Accomplice',chrome(req,'ACCOMPLICE / PRIVATE',notice+'<h2>Choose an alias</h2><p class="wdim">Your invitation is valid. This is your persistent identity within Accomplice.</p><form class="wform" data-action="join"><label>Alias<input name="alias" maxlength="16" autocomplete="off"></label><button type="submit">Join Accomplice</button></form>'));
    const nav=[link(host,'Forum'),link(host+'/market','Market'),link(host+'/members','Members'),link(host+'/factions','Factions'),link(host+'/work','Contracts'),link(host+'/tools','Tools'),...(u.mentor?.invitation?[link(host+'/signal','Sealed signal')]:[])].join(' · ');
    let body='<p class="wdim">Signed in as '+esc(p.alias)+' · reputation '+p.rep+'</p>'+notice;
    if(req.path==='/signal'){
      const m=u.mentor;
      body+='<h2>Sealed communications exercise</h2><p class="wdim">Accomplice records only. Private, optional, independent of your contracts.</p>';
      if(!m?.invitation)body+='<p class="wdim">No sealed signal available.</p>';
      else if(m.revealed){
        const h=game.mentorActor(),person=game.world.sim.people[h?.personId];
        body+='<div class="nulcard"><h3>Verified identity</h3><p>'+esc(h?.alias||'')+' · '+esc(person?.full||'')+'</p><p class="wpos">Anonymous contact verified. This identity is known only to you.</p></div>';
      }else if(!game.mentorAccess())body+='<p class="werr">Use your assembled desktop with personal wired internet to continue.</p>';
      else {
        const q=game.mentorPuzzle();
        if(!q)body+='<p class="werr">Signal record unavailable.</p>';
        else if(m.stage===0){
          body+='<h3>1. Correlate the anonymous signal</h3><p>These three receipts arrived out of order. Put their two-symbol fragments in sequence 1, 2, 3, then find the matching relay seal in the directory.</p><table class="wtable"><tr><th>Receipt sequence</th><th>Fragment</th></tr>'+q.slips.map(s=>'<tr><td>'+s.order+'</td><td>'+esc(s.fragment)+'</td></tr>').join('')+'</table><table class="wtable"><tr><th>Accomplice alias</th><th>Seal</th></tr>'+q.routes.map(r=>'<tr><td>'+esc(r.alias)+'</td><td>'+esc(r.seal)+'</td></tr>').join('')+'</table><form class="wform" data-action="mentor-route"><label>Matching alias<select name="answer"><option value="">Select a route</option>'+q.routes.map(r=>'<option>'+esc(r.alias)+'</option>').join('')+'</select></label><button type="submit">Verify route</button></form>';
        }else{
          body+='<h3>2. Verify the sealed resident record</h3><p>Correlated alias: '+esc(q.route.alias)+'</p><p>Sealed response: <b>'+esc(q.encoded)+'</b></p><p>The invented seal codec alternates symbols from two halves. Read positions 1, 3, 5 followed by 2, 4, 6 to recover the original seal. Compare it with these local resident records.</p><table class="wtable"><tr><th>Resident</th><th>Record seal</th></tr>'+q.records.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.seal)+'</td></tr>').join('')+'</table><form class="wform" data-action="mentor-identity"><label>Reconstructed seal<input name="answer" maxlength="6" autocomplete="off"></label><button type="submit">Verify identity</button></form>';
        }
      }
    }else if(req.path==='/work'){
      body+='<h2>Contract exchange</h2><p>Accept up to three contracts. The terminal jobs and submit commands use this same board. '+link(host+'/tools','Basic tools')+' · '+link(host+'/market','Accomplice market')+'</p>';
      const form=(action,j,label,extra='')=>'<form class="wform" data-stage="'+(j.stage??0)+'" data-action="contract-'+action+'"><input type="hidden" name="id" value="'+j.id+'">'+extra+'<button type="submit">'+esc(label)+'</button></form>';
      const card=(j,active)=>{
        let html='<div class="nulcard"><h3>#'+j.id+' '+esc(j.title)+'</h3><p>'+esc(game.rewardText(j))+' · security '+j.sec+'/5 · '+esc(j.where)+'</p>';
        if(game.beginnerContract(j))html+='<p class="wpos">Beginner · direct route · starter tools</p>';
        if(j.sponsor)html+='<p class="wpos">Switchboard · private referral</p>';
        if(game.advancedJob(j))html+='<p class="wdim">'+esc(game.operationTime(j))+(active?' · Stage '+(j.stage+1):' · '+Math.round(j.duration/60)+' hours after acceptance')+'</p>';
        html+='<p style="white-space:pre-wrap">'+esc(j.desc)+'</p>';
        if(isWorldReview(j))html+='<p>'+link(newsHost(game)+'/event/'+j.eventId,'Public event report')+'</p>';
        if(active){
          if(isWorldReview(j))html+=form('submit',j,'Submit finding',j.stage<2?'<label>Local record path or public event reference<input name="answer" maxlength="256" autocomplete="off"></label>':'<label>Conclusion<select name="answer"><option value="">Select a conclusion</option>'+worldReviewChoices(j).map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label>');
          else if(j.type==='creds'||game.advancedJob(j)&&j.stage===0)html+=form('submit',j,'Submit','<label>'+esc(j.type==='creds'?'Password':'Observed service version')+'<input name="answer" maxlength="256" autocomplete="off"></label>');
          if(isWorldReview(j)&&(j.verified||[]).some(v=>v.kind!=='public report'))html+=form('submit',j,'Close with limited findings (reduced pay)','<input type="hidden" name="answer" value="inconclusive">');
          if(isWorldReview(j)&&j.stage<2&&!j.requestedRecord)html+=form('request-record',j,'Ask client for a retained record');
          if(j.type==='audit'&&j.stage===1)html+=form('remediate',j,'Complete remediation');
          html+=form('drop',j,'Drop contract');
        }else{
          html+=form('accept',j,'Accept contract');
          if(game.advancedJob(j)&&j.currency==='fiat'&&!j.negotiated)html+=form('negotiate',j,'Request +15%');
        }
        return html+'</div>';
      };
      const J=game.s.jobs;
      body+='<div data-live-contract-board><h2>Active ('+J.active.length+'/3)</h2>'+(J.active.map(j=>card(j,true)).join('')||'<p class="wdim">No active contracts.</p>')+'<h2>Open</h2>'+(J.open.map(j=>card(j,false)).join('')||'<p class="wdim">No offers available.</p>');
      if(J.history?.length)body+='<h2>Recent operations</h2>'+J.history.slice(0,8).map(h=>'<p>'+esc(h.title)+' · '+esc(h.outcome==='partial'?'limited findings':h.status)+'</p>').join('');
      body+='</div>';
    }else if(req.path==='/tools'){
      body+='<h2>Basic software tools</h2><p>Checking: $'+game.p.money.toLocaleString()+' · '+link(host+'/work','Contracts')+'</p>';
      for(const it of game.softwareCatalog())body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p>'+esc(it.desc)+'</p>'+(it.installed?'<p class="wpos">Installed</p>':'<form class="wform" data-action="tool-buy"><input type="hidden" name="id" value="'+esc(it.id)+'"><button type="submit">Buy $'+it.price+'</button></form>')+'</div>';
    }else if(req.path==='/market'){
      const wallets=game.playerWallets().filter(w=>w.type!=='cold').map(w=>'<option value="'+esc(w.id)+'">'+esc(w.label)+' · '+game.fmtNul(w.balance)+' HUSH</option>').join('');
      body+='<h2>Software market</h2><p class="wdim">Fixed HUSH prices. No additional merchant payment fee. Licences are installed immediately.</p>';
      for(const it of game.undergroundListings()){
        body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p>Seller: '+esc(it.alias)+' · '+it.price+' HUSH</p>'+(game.hasItem(it.id)?'<p class="wpos">Installed</p>':'<form class="wform" data-action="purchase"><input type="hidden" name="item" value="'+esc(it.id)+'"><label>Pay from<select name="wallet">'+wallets+'</select></label><button type="submit">Buy for '+it.price+' HUSH</button></form>')+'</div>';
      }
      body+='<h2>Intelligence reports</h2><p class="wdim">Reports are dated observations of networks and may become outdated.</p>';
      const reports=game.undergroundIntelListings();
      if(!reports.length)body+='<p class="wdim">No current reports available.</p>';
      for(const it of reports){
        const h=u.actors[it.seller];
        body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p>'+esc(h.alias)+' · '+it.price+' HUSH · '+esc(C.fmt(it.day*C.DAY).date)+'</p><form class="wform" data-action="intel"><input type="hidden" name="item" value="'+esc(it.id)+'"><label>Pay from<select name="wallet">'+wallets+'</select></label><button type="submit">Buy report</button></form></div>';
      }
      body+='<h2>Purchased reports</h2>';
      for(const it of p.intel){
        body+='<div class="nulcard"><h3>'+esc(it.name)+'</h3><p class="wdim">'+esc(it.alias)+' · '+esc(C.fmt(it.day*C.DAY).date)+'</p><p>'+esc(it.note)+'</p><p>Observed address: '+esc(it.target)+' · Security '+it.security+' · Exposed services '+it.ports+'</p>';
        if(it.review)body+='<p>Reviewed: '+esc(it.review.conclusion)+' service count · '+it.review.observedCount+' services in later observation.</p>';
        else if(it.observationFormat===1){
          const observations=game.undergroundIntelObservations(it.id);
          body+='<p class="wdim">Optional private review: compare this dated report with a later observation of the same network. A difference does not establish dishonesty.</p>';
          if(observations.length)body+='<form class="wform" data-action="intel-review"><input type="hidden" name="item" value="'+esc(it.id)+'"><label>Later observation<select name="observation">'+observations.map(r=>'<option value="'+r.id+'">'+esc(C.fmt(r.minute).date+' '+C.fmt(r.minute).time+' · '+r.total+' services')+'</option>').join('')+'</select></label><label>Conclusion<select name="conclusion"><option value="">Select a conclusion</option><option value="changed">Service count changed</option><option value="unchanged">Service count unchanged</option></select></label><label>Rebate wallet<select name="wallet">'+wallets+'</select></label><button type="submit">Submit private review</button></form>';
          else body+='<p class="wdim">No later recorded observation available. A later public-address service observation can be compared here.</p>';
        }
        body+='</div>';
      }
      body+='<p>'+link(CRYPTO.exHost,'Open HushX exchange')+'</p>';
    }else if(req.path==='/factions'){
      const f=game.s.factions;
      body+='<h2>Collectives &amp; standing</h2><p class="wdim">Independent relationships, not a universal score. No required membership or exclusive allegiance. Basic contracts and security remain available regardless of standing.</p>';
      const form=(action,label,extra='')=>'<form class="wform" data-action="'+action+'">'+extra+'<button type="submit">'+label+'</button></form>';
      for(const [id,spec] of Object.entries(FACTIONS)){
        const score=game.factionStanding(id),members=Object.values(u.actors).filter(h=>game.factionOf(h)===id).map(h=>esc(h.alias)).join(', ');
        body+='<div class="nulcard"><h3>'+esc(spec.name)+'</h3><p>'+esc(spec.focus)+' · '+esc(standingLabel(score))+' ('+score+'/100)</p><p class="wdim">'+esc(spec.description)+' Members: '+members+'</p>';
        if(id==='cipher'){
          const shareable=game.factionShareable();
          if(shareable.length)body+=form('share-reference','Contribute reference','<label>Verified library reference<select name="key">'+shareable.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('')+'</select></label>');
          else body+='<p class="wdim">Discover a new library reference through gameplay or background research to contribute.</p>';
          body+='<p class="wdim">Known (15): request an undiscovered reference every 14 days.</p>';
          if(score>=15)body+=form('request-reference','Request research reference');
        }else if(id==='switchboard'){
          body+='<p class="wdim">Deliver commissions to gain standing. Known (15): one extra client-backed referral every seven days. Dropping an accepted referral damages trust.</p>';
          if(score>=15)body+=form('request-referral','Request private referral');
        }else{
          body+='<p class="wdim">Earn standing for distinct hardened devices, backup and containment milestones, or stopping detected rival operations. Known (15): apply a convenient protective preset (all underlying controls are already free).</p>'+form('certify-security','Submit security review');
          if(score>=15)body+=form('apply-hardening','Apply protection preset');
        }
        body+='</div>';
      }
      body+='<h2>Relations between collectives</h2><table class="wtable"><tr><th>Collectives</th><th>Relationship</th></tr>';
      const ids=Object.keys(FACTIONS);
      for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
        const a=ids[i],b=ids[j],n=game.factionRelation(a,b);
        body+='<tr><td>'+esc(FACTIONS[a].name)+' / '+esc(FACTIONS[b].name)+'</td><td>'+(n< -5?'Strained':n<0?'Uneasy':'Neutral')+'</td></tr>';
      }
      body+='</table><h2>Recent standing changes</h2>';
      for(const event of f.events.slice(0,12))body+='<p class="wdim">'+esc(FACTIONS[event.id].name)+' · '+(event.delta>0?'+':'')+event.delta+' · '+esc(event.reason)+'</p>';
    }else if(req.path==='/members'){
      body+='<h2>Known aliases</h2><table class="wtable"><tr><th>Alias</th><th>Specialty</th><th>Collective</th><th>Reputation</th></tr>'+Object.values(u.actors).map(h=>'<tr><td>'+esc(h.alias)+'</td><td>'+esc(h.specialty)+'</td><td>'+esc(FACTIONS[game.factionOf(h)]?.name||'Independent')+'</td><td>'+h.reputation+'</td></tr>').join('')+'</table><p class="wdim">Real identities and private capabilities are not public.</p>';
    }else{
      body+='<h2>Accomplice discussion</h2><form class="wform" data-action="post"><label>Topic<input name="topic" maxlength="60"></label><label>Message<textarea name="body" maxlength="300" rows="3"></textarea></label><button type="submit">Post</button></form>';
      body+=u.posts.map(x=>'<div class="wart"><div class="warth">'+esc(x.topic)+'</div><p class="wdim">'+esc(x.alias)+' · '+esc(C.fmt(x.day*C.DAY).date)+'</p><div class="wartb">'+esc(x.body)+'</div></div>').join('');
    }
    return page(req,'Accomplice',chrome(req,'ACCOMPLICE / PRIVATE',body,nav));
  },
  submit(game,req,action,f){
    const host=UNDERGROUND.host;
    if(game.s.busted)return {goto:host+'/?err='+encodeURIComponent('This profile has ended.')};
    let result,path='/';
    if(action==='join')result=game.undergroundJoin(f.alias);
    else if(action==='post')result=game.undergroundPlayerPost(f.topic,f.body);
    else if(action.startsWith('contract-')){result=game.contractBoardAction(action.slice(9),Number(f.id),String(f.answer||''));path='/work';}
    else if(action==='tool-buy'){result=game.buySoftware(f.id);path='/tools';}
    else if(action==='purchase'){result=game.undergroundPurchase(f.item,f.wallet);path='/market';}
    else if(action==='intel'){result=game.undergroundBuyIntel(f.item,f.wallet);path='/market';}
    else if(action==='intel-review'){result=game.undergroundReviewIntel(f.item,Number(f.observation),f.conclusion,f.wallet);path='/market';}
    else if(action==='share-reference'){result=game.factionShare(f.key);path='/factions';}
    else if(action==='request-reference'){result=game.factionRequestReference();path='/factions';}
    else if(action==='request-referral'){result=game.factionRequestReferral();path='/factions';}
    else if(action==='certify-security'){result=game.factionCertify();path='/factions';}
    else if(action==='apply-hardening'){result=game.factionHarden();path='/factions';}
    else if(action==='mentor-route'||action==='mentor-identity'){result=game.mentorSubmit(action==='mentor-route'?0:1,f.answer);path='/signal';}
    else return {goto:host};
    if(result.ok)game.save();
    return {goto:host+path+'?'+(result.err?'err='+encodeURIComponent(result.err):'ok='+encodeURIComponent(result.message||(action==='purchase'?'Licence installed.':action==='intel'?'Report added to purchased reports.':action==='join'?'Welcome to Accomplice.':'Posted.')))};
  }
});


// Fictional hardware marketplaces, using authoritative player inventory.
for(const [host,used,name] of [['rebyte.market',true,'ReByte'],['circuitdirect.shop',false,'CircuitDirect']]){
  registerSite({
    id:host,match:(game,h)=>h===host?{}:null,
    index:()=>[{url:host,title:name+' computer parts',text:used?'used discounted PC components buy sell':'new PC parts motherboard RAM CPU GPU power supply'}],
    render(game,req){
      let body='<h2>'+esc(name)+'</h2><p class="wdim">'+(used?'Daily resident listings. Actual condition shown. Uninstalled parts can be resold below.':'New components at 100% condition.')+' Assemble purchased parts in Hardware.</p>';
      if(req.query.err)body+='<p class="werr">'+esc(req.query.err)+'</p>';
      if(req.query.ok)body+='<p class="wpos">'+esc(req.query.ok)+'</p>';
      body+='<p>Checking: $'+game.p.money.toLocaleString()+'</p>';
      const listings=game.rigListings(used);
      for(const slot of SLOTS){
        body+='<h3>'+esc(slot.toUpperCase())+'</h3><div class="parts-shelf">';
        for(const p of listings.filter(p=>PARTS[p.model].slot===slot)){
          const m=PARTS[p.model],seller=p.seller&&game.world.sim.people[p.seller];
          body+='<div class="nulcard"><h3>'+esc(m.name)+'</h3><p>Condition '+(p.condition/100).toFixed(1)+'% · '+(m.supply?m.supply+' W rated':m.watts+' W')+(seller?' · Seller: '+esc(seller.full):'')+'</p><form data-action="part-buy" class="wform"><input type="hidden" name="id" value="'+esc(p.id)+'"><button type="submit">Buy $'+p.price+'</button></form></div>';
        }
        body+='</div>';
      }
      if(used){
        body+='<h2>Component buyback</h2>';
        for(const p of Object.values(game.s.rig.parts).filter(p=>!Object.values(game.s.rig.installed).includes(p.id)))body+='<form data-action="part-sell" class="wform"><input type="hidden" name="id" value="'+esc(p.id)+'"><label>'+esc(PARTS[p.model].name)+' · '+(p.condition/100).toFixed(1)+'%</label><button type="submit">Sell $'+game.rigResale(p.id)+'</button></form>';
      }
      return page(req,name,chrome(req,name,body,link(used?'circuitdirect.shop':'rebyte.market',used?'New parts':'Used parts')));
    },
    submit(game,req,action,f){
      const result=action==='part-buy'?game.rigBuy(used,f.id):used&&action==='part-sell'?game.rigSell(f.id):{err:'Unknown action.'};
      if(result.ok)game.save();
      return {goto:host+'?'+(result.err?'err='+encodeURIComponent(result.err):'ok='+encodeURIComponent(result.message||'Completed.'))};
    }
  });
}

 // ===================== Statusphere =====================
registerSite({
  id:'consensus',match:(game,host)=>host===SOCIAL_HOST?{}:null,
  index(game){
    return [{url:SOCIAL_HOST,title:'Statusphere',text:'social network community profiles posts '+SOCIAL_TAGLINE,snippet:SOCIAL_TAGLINE},
      ...[...socialProfiles(game),...(socialProfile(game,'self')?[socialProfile(game,'self')]:[])].map(p=>({url:SOCIAL_HOST+'/profile/'+p.id,title:p.name+' — Statusphere',text:p.bio+' '+(p.employer?.name||''),snippet:p.bio})),
      ...(game.s.social?.posts||[]).map(p=>({url:SOCIAL_HOST+'/post/'+p.id,title:(socialProfile(game,p.author)?.name||'Member')+' — Statusphere post',text:p.body+' '+(p.reference?.title||'')+' '+p.comments.map(c=>(socialProfile(game,c.author)?.name||'Member')+' '+c.body).join(' '),snippet:p.body.slice(0,140),minute:p.minute}))];
  },
  render(game,req){
    const s=game.s.social||{posts:[],following:[],playerJoined:false};
    const nav=link(SOCIAL_HOST,'Feed')+' · '+link(SOCIAL_HOST+'/people','People')+' · '+link(SOCIAL_HOST+'/following','Following')+' · '+link(SOCIAL_HOST+'/profile/self','My profile');
    const header='<div class="whero"><p class="wtag">'+esc(SOCIAL_TAGLINE)+'</p></div>';
    const notice=req.query.err?'<p class="werr">'+esc(req.query.err)+'</p>':'';
    const form=(action,label,id,extra='')=>'<form class="wform" data-action="'+action+'">'+(id==null?'':'<input type="hidden" name="id" value="'+esc(id)+'">')+extra+'<button type="submit">'+esc(label)+'</button></form>';
    const textfield=(name,label,max,value='')=>'<label>'+esc(label)+'<textarea name="'+name+'" maxlength="'+max+'" rows="3">'+esc(value)+'</textarea></label>';
    const who=id=>{const p=socialProfile(game,id);return p?link(SOCIAL_HOST+'/profile/'+p.id,p.name):'Member';};
    const stamp=m=>esc(C.fmt(m).date+' '+C.fmt(m).time);
    const join=(ref=null)=>form('join','Create profile',null,(ref?'<p>Join to share '+link(ref.url,ref.title)+'</p><input type="hidden" name="reference" value="'+esc(ref.url)+'">':'')+textfield('bio','Public bio (optional)',160));
    const postCard=(p,detail=false)=>{
      const org=p.orgId&&game.world.sim.orgs[p.orgId];
      const name=socialProfile(game,p.author)?.name||'Member';
      const initials=name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
      let html='<div class="wart"><p class="post-author"><span aria-hidden="true" class="author-mark tone-'+hashStr(String(p.author))%4+'">'+esc(initials)+'</span>'+who(p.author)+' <span class="wdim">· '+stamp(p.minute)+'</span></p><p style="white-space:pre-wrap">'+esc(p.body)+'</p>';
      if(org)html+='<p>'+link(org.domain,org.name)+'</p>';
      if(p.reference){const ref=publicReference(game,p.reference.url);html+='<p>'+(ref?link(ref.url,ref.title):esc(p.reference.title)+' (currently unavailable)')+'</p>';}
      if(p.eventKey)html+='<p>'+link(newsHost(game),'The Dispatch')+'</p>';
      html+='<p class="wdim"><span data-like-count>'+p.likes.length+' likes</span> · '+link(SOCIAL_HOST+'/post/'+p.id,p.comments.length+' comments')+'</p>';
      if(s.playerJoined)html+=form('like',p.likes.includes('self')?'Unlike':'Like',p.id);
      if(detail){
        html+=p.comments.map(c=>'<div class="wresult"><p>'+who(c.author)+' <span class="wdim">· '+stamp(c.minute)+'</span></p><p style="white-space:pre-wrap">'+esc(c.body)+'</p></div>').join('');
        if(s.playerJoined&&p.comments.length<12)html+=form('comment','Comment',p.id,textfield('body','Comment',400));
      }
      return html+'</div>';
    };
    let body='';
    if(req.path==='/people'){
      const q=(req.query.q||'').trim().toLowerCase();
      const profiles=socialProfiles(game).filter(p=>!q||(p.name+' '+p.bio).toLowerCase().includes(q));
      body='<h2>People</h2><form class="wsearch" data-action="find"><input name="q" value="'+esc(q)+'" placeholder="Find people"><button type="submit">Search</button></form>'+profiles.slice(0,60).map(p=>'<div class="wresult">'+who(p.id)+'<p class="wdim">'+esc(p.bio)+'</p></div>').join('')+(profiles.length>60?'<p class="wdim">Showing 60 of '+profiles.length+' — search to narrow.</p>':'');
    }else if(req.path.startsWith('/profile/')){
      const id=req.path.slice(9),p=socialProfile(game,id);
      if(id==='self'&&!p)body='<h2>Join Statusphere</h2>'+join();
      else if(!p)return offline(req);
      else{
        body='<h2>'+esc(p.name)+'</h2><p>'+esc(p.bio)+'</p>';
        if(p.employer)body+='<p>Works at '+link(p.employer.domain,p.employer.name)+'</p>';
        if(p.player)body+=form('bio','Save profile',null,'<label>Public display name<input name="displayName" maxlength="32" value="'+esc(s.playerName||'')+'" placeholder="'+esc(game.p.user)+'"></label><p class="wdim">Optional display name for Statusphere. Your civilian reputation is shared across ordinary services; your Accomplice identity remains separate.</p>'+textfield('bio','Public bio',160,p.bio));
        else{
          body+='<p>'+link(DIR_HOST+'/person/'+p.id,'City Directory listing')+'</p>';
          const updates=s.profiles[id]?.updates||[];
          if(updates.length)body+='<section class="provider-history"><h3>Work updates</h3>'+
            updates.map(x=>{
              const available=s.posts.some(post=>post.id===x.post&&post.author===id&&post.workUpdate);
              return '<p>'+esc(C.fmt(x.minute).long)+' · Joined '+(available?link(SOCIAL_HOST+'/post/'+x.post,x.name):esc(x.name))+'</p>';
            }).join('')+'</section>';
          if(s.playerJoined)body+=form('follow',s.following.includes(id)?'Unfollow':'Follow',id);
        }
        body+='<h2>Recent posts</h2>'+s.posts.filter(x=>x.author===id).slice(0,30).map(x=>postCard(x)).join('');
      }
    }else if(req.path.startsWith('/post/')){
      const p=s.posts.find(x=>String(x.id)===req.path.slice(6));
      if(!p)return offline(req);
      body=postCard(p,true);
    }else if(req.path==='/'||req.path==='/following'){
      const following=req.path==='/following';
      const posts=s.posts.filter(p=>!following||s.following.includes(p.author)||p.author==='self');
      const shared=publicReference(game,req.query.share);
      const shareFields=req.query.share&&!shared?'<p class="wdim">The shared page is currently unavailable.</p>':shared?'<p>Sharing: '+link(shared.url,shared.title)+'</p><input type="hidden" name="reference" value="'+esc(shared.url)+'">':'';
      body='<h2>'+(following?'Following':'Public feed')+'</h2>'+(s.playerJoined?form('post','Publish',null,shareFields+textfield('body','Share an update',400)):join(shared))+(posts.slice(0,40).map(p=>postCard(p)).join('')||'<p class="wdim">No posts here yet.</p>');
    }else return offline(req);
    return page(req,'Statusphere',chrome(req,'Statusphere',header+notice+body,nav));
  },
  submit(game,req,action,f){
    if(action==='find')return {goto:SOCIAL_HOST+'/people?q='+encodeURIComponent(String(f.q||'').slice(0,100))};
    const result=socialAction(game,action,f);
    if(action==='like'){
      if(!result.ok)return {reactionError:result.err,goto:SOCIAL_HOST+'?err='+encodeURIComponent(result.err)};
      const post=game.s.social.posts.find(p=>String(p.id)===String(f.id));
      game.save();return {reaction:{count:post.likes.length,liked:post.likes.includes('self')},goto:SOCIAL_HOST+result.path};
    }
    if(result.ok){game.save();return {goto:SOCIAL_HOST+result.path};}
    return {goto:SOCIAL_HOST+'?err='+encodeURIComponent(result.err)};
  }
});

registerSite({
 id:'packages',match:(game,host)=>host===REPOSITORY_HOST?{}:null,
 index(game){return [{url:REPOSITORY_HOST,title:'Software Depot — Official release archive',text:'software packages libraries historical versions download installation'},{url:REPOSITORY_HOST+'/investigations',title:'Investigation and Mail guide — Software Depot',text:'How to submit evidence reports by Mail, event reference, attachments, investigation contracts',category:'technical'},{url:REPOSITORY_HOST+'/reference',title:'Method language reference — Software Depot',text:glsReference(),category:'technical'},{url:REPOSITORY_HOST+'/examples',title:'MAD Studio examples — Software Depot',text:madReference(),category:'technical'},...Object.entries(SYSTEM_INSTRUCTIONS).map(([id,item])=>({url:REPOSITORY_HOST+'/reference/'+id,title:item.label+' — Software Depot',text:item.description+' '+item.fields,category:'technical'})),...packageVersions(game).map(p=>({url:REPOSITORY_HOST+'/package/'+p.name,title:p.library+' — Software Depot',text:p.versions.join(' ')+' '+p.notes.map(n=>n.kind+' '+n.version+' '+n.text).join(' ')})),...communityReleases(game).map(p=>({url:REPOSITORY_HOST+'/community?id='+encodeURIComponent(p.id),title:p.title+' by '+p.author,text:'Community utility '+(p.description||'application')}))];},
 render(game,req){
  let body='<h1>Software Depot</h1><p>Official release archive. Downloaded packages are saved to your Prestige OS Downloads folder. Install them using Software Center on your own computers.</p>';
  if(req.query.message)body+='<p>'+esc(req.query.message)+'</p>';
  const catalog=packageVersions(game);
  if(req.path==='/'){
   body+='<div class="package-shelf">'+catalog.map(p=>'<div class="wresult">'+link(REPOSITORY_HOST+'/package/'+p.name,p.library,'wrtitle')+'<p>'+p.versions.length+' releases</p></div>').join('')+'</div>';
  }else if(req.path==='/investigations'){
   body='<h1>Investigation and Mail guide</h1><p>Read The Dispatch for public event references. Discover the appropriate client using ordinary research. Preserve supporting records as readable local text files in your home folder. Notes and hypotheses are not evidence unless they contain the actual supporting record.</p><h2>Independent findings</h2><p>Open Mail or sign into your own webmail. Enter the client email, select Investigation findings under Subject type, enter the event reference and conclusion, attach the relevant local files, and add any visited public event references. Optional comments do not determine the result. Send and wait for a reply; nothing is paid at send time.</p><h2>Accepted contracts</h2><p>Choose Investigation contract submission, enter the contract number and the client email from the contract description. Select supporting evidence, final findings, or limited findings. Request supporting documentation is available to trusted clients. Limited findings close the review at reduced pay. The board remains available for direct submissions near a deadline.</p><h2>Timing and attachments</h2><p>Allow 1–2 hours for residents and businesses during working hours; outside default weekday 08:00–17:00 hours, business replies arrive at the next opening. Attach up to six readable local files. Each is copied at send time. The optional Notebook can prefill a draft, but is never required.</p>';
  }else if(req.path==='/reference'){
   body='<h1>Method language reference</h1><pre style="white-space:pre-wrap">'+esc(glsReference())+'</pre><h2>System instructions</h2>'+Object.entries(SYSTEM_GROUPS).map(([group,ids])=>'<h3>'+esc(group)+'</h3>'+ids.filter(id=>Object.hasOwn(SYSTEM_INSTRUCTIONS,id)).map(id=>'<p>'+link(REPOSITORY_HOST+'/reference/'+id,SYSTEM_INSTRUCTIONS[id].label)+'</p>').join('')).join('');
  }else if(req.path.startsWith('/reference/')){
   const id=req.path.slice(11);if(!Object.hasOwn(SYSTEM_INSTRUCTIONS,id))return offline(req);const item=SYSTEM_INSTRUCTIONS[id];
   body='<h1>'+esc(item.label)+'</h1><p>'+esc(item.description)+'</p><p>Instruction ID: '+esc(id)+'</p><h2>Inputs</h2>'+(item.args.length?'<table class="wtable"><tr><th>Input</th><th>Default</th></tr>'+item.args.map(([label,value])=>'<tr><td>'+esc(label)+'</td><td>'+esc(value)+'</td></tr>').join('')+'</table>':'<p>No inputs.</p>')+'<h2>Result fields</h2><p>'+esc(item.fields)+'</p>';
  }else if(req.path==='/examples'){
   body='<h1>MAD Studio starter projects</h1><pre style="white-space:pre-wrap">'+esc(madReference())+'</pre>'+Object.values(EXAMPLES).map(name=>'<h3>'+esc(name)+'</h3>').join('')+'<p>'+link(REPOSITORY_HOST+'/community','Download available utility source')+'</p>';
  }else if(req.path==='/community'){
   const rows=communityReleases(game).map(p=>({p,info:releaseFilter(game,p)}));
   const filters=rows.filter(x=>x.info),apps=rows.filter(x=>!x.info);
   const shelf=items=>'<div class="depot-grid">'+items.map(({p,info})=>{
    const id='<input type="hidden" name="id" value="'+esc(p.id)+'">';
    const form=(action,label,extra='')=>'<form class="wform" data-action="'+action+'">'+id+extra+'<button type="submit">'+label+'</button></form>';
    const name=info&&esc(info.suggested);
    const install=!info?'':info.problem?'<p>'+esc(info.problem)+'</p>':form('getfilter','Install filter','<input name="name" aria-label="Command name for '+esc(p.title)+'" required maxlength="32" value="'+name+'">');
    return '<article class="depot-entry"><small>'+esc(p.author)+' · '+(p.source?'Open source':'Executable only')+'</small>'+
      '<h3>'+esc(p.title)+' <small>r'+esc(p.revision||1)+'</small></h3><p>'+esc(p.description||'')+'</p>'+
      (info?'<code>'+esc('commands get '+info.suggested+' '+p.id+'\necho coffee | '+info.suggested)+(info.defaults?'\n'+esc('Defaults · '+info.defaults):'')+'</code>':'')+
      '<div class="depot-actions">'+install+form('utility','Download utility')+(p.source?form('utilitysource','Download source'):'')+'</div></article>';
   }).join('')+'</div>';
   const chosen=rows.find(x=>x.p.id===req.query.id);
   body='<h1>Community utilities</h1><p>Install a filter under a name of your choice or download a copy for later. Nothing runs on download.</p>'+
    (req.query.message?'<p role="status">'+esc(req.query.message)+'</p>':'')+
    (chosen?shelf([chosen])+link(REPOSITORY_HOST+'/community','Browse all releases'):
     '<h2>Terminal filters · '+filters.length+'</h2>'+shelf(filters)+(apps.length?'<h2>Applications · '+apps.length+'</h2>'+shelf(apps):''));
  }else if(req.path.startsWith('/package/')){
   const p=catalog.find(x=>x.name===req.path.slice(9));if(!p)return offline(req);
   body+='<h2>'+esc(p.library)+'</h2>'+p.notes.map(n=>'<div class="wart"><h3>'+esc(n.kind+' '+n.version)+'</h3><p>Day '+Math.floor(n.minute/1440)+' · '+esc(n.text)+'</p></div>').join('')+p.versions.slice().reverse().map(v=>'<div class="wart"><h3>'+esc(v)+'</h3><form class="wform" data-action="download"><input type="hidden" name="name" value="'+esc(p.name)+'"><input type="hidden" name="version" value="'+esc(v)+'"><button type="submit">Download package</button></form></div>').join('');
  }else return offline(req);
  return page(req,'Software Depot',chrome(req,'Software Depot',body,link(REPOSITORY_HOST,'Catalogue')+' · '+link(REPOSITORY_HOST+'/community','Community utilities')+' · '+link(REPOSITORY_HOST+'/reference','Method reference')+' · '+link(REPOSITORY_HOST+'/examples','MAD Studio examples')+' · '+link(REPOSITORY_HOST+'/investigations','Investigation guide')));
 },
 submit(game,req,action,f){
  if(action==='getfilter'){
   const r=installDepotFilter(game,f.name,f.id);
   if(r.ok)game.save();
   return {goto:REPOSITORY_HOST+'/community?message='+encodeURIComponent(r.err||r.message)};
  }
  if(action==='utilitysource'){const r=downloadUtilitySource(game,f.id);if(r.ok)game.save();return {goto:REPOSITORY_HOST+'/community?message='+encodeURIComponent(r.err||r.message)};}
  if(action==='utility'){const r=downloadUtility(game,f.id);if(r.ok)game.save();return {goto:REPOSITORY_HOST+'/community?message='+encodeURIComponent(r.err||r.message)};}
  if(action!=='download')return {goto:REPOSITORY_HOST};
  const r=downloadRelease(game,f.name,f.version);if(r.ok)game.save();
  const item=release(f.name,f.version);
  return {goto:REPOSITORY_HOST+(item?'/package/'+item.name:'')+'?message='+encodeURIComponent(r.err||r.message)};
 }
});
