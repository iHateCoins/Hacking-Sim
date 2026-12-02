# AGENTS.md — Greyline development guide

## Project and design direction

Greyline is a single-player, browser-based, fictional hacking simulation inspired by Grey Hack, with emergent world simulation in the spirit of RimWorld. The player operates inside GreyOS, a simulated desktop and internet. The goal is a believable, interconnected world that supports many hours of play, not simply a sequence of hacking contracts or a number-go-up economy.

- Make opportunities emerge from actual NPC circumstances, relationships, businesses, finances and events.
- Long-term progression should expand capabilities, information, contacts and meaningful choices while increasing exposure, responsibilities and risks. Wealth should be useful and worth protecting, not the sole measure of progress.
- Preserve economic diversity: struggling residents, ordinary earners, successful owners, business failures and occasional exceptional wealth. Prefer natural feedback loops and genuine expenses over hard wealth caps or arbitrary balance resets.
- All hacking, credentials, networks, exploits, financial activity and underground services are fictional in-memory game mechanics. Never connect them to real targets, real financial systems, real cryptocurrency networks or actual attack tools. Development tools may access the local project and its Git repository.

## Scope and working agreement

The project owner sets priorities. Implement the requested task or milestone, not the entire roadmap.

- Player-owned businesses are explicitly out of scope for now. NPC-owned businesses remain part of the simulation.
- Expanded tutorial/onboarding is deferred until primary gameplay is mature.
- Do not undertake major unrelated refactors, add dependencies, change frameworks or expand testing infrastructure without approval.
- Keep the existing regression suite; run relevant checks where practical. Do not spend disproportionate time or tokens building new test systems. A targeted economic simulation is often more useful for economy changes.
- Preserve existing saves whenever feasible. Do not bump the save version, silently erase worlds, or reset player/NPC balances merely to make implementation easier.
- Avoid repeatedly reading or rewriting the entire repository. Start with the relevant modules and their callers; inspect adjacent systems when needed to preserve invariants.
- Keep changes small, coherent and reviewable. If a design decision is not specified, choose a conservative implementation and report the assumption. Ask before expanding the task substantially.
- GitHub is the shared source of truth. Inspect status and the current branch/head before editing, preserve unrelated local changes, and avoid destructive Git operations or force-pushing. Commit focused changes with descriptive messages; push only as authorized by the owner/workflow.

## Architecture and conventions

Vanilla JavaScript ES modules, HTML and CSS. No build step, runtime package dependencies or backend. Keep GitHub Pages deployment working. Serve locally with `python -m http.server 8000` (ES modules require HTTP); do not open index.html via file://.

| Module | Responsibility |
| --- | --- |
| `js/data.js`, `rng.js` | World/configuration tables and seeded random generation |
| `js/sim.js` | People, organizations, households, employment, relationships and bank allocation |
| `js/world.js`, `netgen.js`, `fs.js` | World assembly, simulated networks, machines and virtual filesystems |
| `js/game.js` | Authoritative game state, subsystem initialization, save/load, game clock integration |
| `js/economy.js`, `finance.js` | Money flows, economic tuning, ledger, banking, loans and central bank |
| `js/commerce.js`, `npc.js`, `society.js`, `lifecycle.js` | Commerce, NPC decisions/mail, employment and business lifecycle |
| `js/crypto.js` | NullCoin market, wallets, exchange, transfers and crypto escrow |
| `js/contracts.js`, `security.js` | Emergent contracts and reactive administrators |
| `js/clock.js`, `news.js` | Simulated time and event-derived newspaper |
| `js/web.js` | Fictional browser site registry and handlers |
| `js/shell.js`, `commands.js`, `terminal.js` | Independent terminal sessions, simulated commands, terminal UI |
| `js/apps.js`, `wm.js`, `map.js`, `main.js` | Desktop apps, window manager, map, login/start menu and UI wiring |
| `index.html`, `css/style.css` | GreyOS presentation |

Subsystem methods are mixed onto Game.prototype. Follow existing patterns instead of introducing competing state stores. Add web sites through the existing registerSite registry, commands through COMMANDS, and desktop apps through makeApps. Keep the dark, understated GreyOS desktop aesthetic and mobile layout usable.

Use persistent IDs and seeded RNG for procedural world behavior. Keep histories and generated content bounded. Distinguish simulated time (normally 1 game minute per real second) from real-time terminal delays/trace. `#dev` accelerates world time and supplies testing cash; do not let developer conveniences leak into ordinary gameplay.

## Simulation invariants

- The society is generated before networks. NPC employment, organization membership, bank references, credentials, domains, simulated files and networks must remain coherent when the world changes.
- Reuse employment and lifecycle helpers, maintain valid references and monotonic IDs. Cancel/refund contracts invalidated by disappearing targets and keep the board usable. Avoid dangling network/session references.
- Financial balances have one authoritative backing field. Use the existing `tx()` ledger primitive for fiat flows and appropriate crypto methods for coin flows. Validate amounts, ownership/authorization, available funds and reserve constraints at transaction boundaries. Do not duplicate balances or count loan proceeds as profit.
- Fund and refund escrow in the contract's actual currency. Rewards denominated in NUL are fixed at posting, not re-pegged to fiat.
- Public sites should expose public information; private information requires simulated authorization. Do not expose private state through unrelated UI shortcuts.
- Newspaper stories should describe actual simulated events. Distinguish median, mean and concentration; do not hide economic problems by changing reported statistics.

## Current balancing decisions (preserve unless asked to retune)

- NPC opening balance formula was corrected by a factor of ten; opening savings come from existing cash rather than newly created money. Expenses include fictional progressive income taxes, ordinary living costs and frugality-influenced major purchases. Discretionary purchases protect a six-month living expense buffer; future raises are bounded by occupational pay bands. Owner distributions are taxed.
- Three 20-year economic runs showed median combined checking/savings leveling near $25k–$30k rather than compounding indefinitely. This is a useful baseline, not a hardcoded target or guarantee for every seed.
- One bank per 300 NPCs or fraction thereof, minimum one at normal world sizes. Random additional banks are excluded; legacy excess banks consolidate on load, retaining the player's bank and preserving existing accounts and loans. Dynamic population growth/creation of additional banks is future work.
- Banking has a fictional benchmark (initial 4.5%, range 2–8%, review every 90 game days), reserve-aware lending/dividends, investment and regional service income, savings interest and collateral-limited central bank borrowing. Borrowing and emergency recapitalization are separate from profit. See BANKING in finance.js for authoritative tuning.
- Current NPC consumer loan demand is relatively low; purpose-driven loans for major purchases may be explored later. Do not introduce them without a requested task.
- One fictional cryptocurrency: NullCoin (NUL), starting at $10. Exchange fees: 10% fiat-to-NUL and 10% NUL-to-fiat; wallet transfers: 2.5%. Direct merchant purchases should have no additional buyer fee when implemented as a separate purchase type, not a generic transfer loophole. Ordinary bank transfers have no fee.
- NUL ordinary daily movement is approximately ±2%; occasional 5–15% swings and rare 25–60% crashes. No guaranteed appreciation, leverage or shorting. Keep liquidity/slippage and operational uses; do not turn day trading into the dominant income strategy. Use integer base units and existing wallet/escrow infrastructure. Future provenance and wallet defense are abstract simulated mechanics, not real-world evasion techniques.

## Save and session handling

The current save schema is version 4, using asynchronous IndexedDB transactions (`js/storage.js`). The owner explicitly waived compatibility with older saves - save format should never be a priority when updating; old localStorage records are left untouched but not imported or listed. New profiles use independent `greyline.slot.*` keys in IndexedDB. `Game.save`, load, listSaves, wipe and wipeSave return promises; await completion for confirmation, creation, deletion and logout. Coalesce autosaves and wait for pending writes before deleting; do not claim successful writes before transaction completion. Preserve per-profile save isolation, deletion confirmation and failure handling. The Start menu saves before logout, returns to the profile screen, and stops game-time advancement while logged out. The legacy terminal newgame command deletes only the current profile after confirmation. Never accidentally recreate a deleted profile through autosave or a pending command. Profiles are local to a browser, not cloud accounts.

## Roadmap (direction, not authorization to implement)

Completed foundations: core hacking, society, economy, modular architecture, Living Internet, banking, NPC decisions and correspondence, commerce/competition, cryptocurrency and local save profiles.

**The Underground is in progress.** Initial release: six persistent resident-backed rivals, independent activities, invitation-only Relay forum, NUL software market, reputation, limited competition for aged unaccepted personal jobs, abstract NPC-only operations. See js/underground.js. Player attacks are enabled only through the staged defensive subsystem and require reachable simulated weaknesses. Preserve asymmetrical target preferences: prefer slightly more capable or comparable targets, avoid punching down and avoid hopeless targets. Enforced seven-day grace, global 3–7 day and individual 7–21 day cooldowns, at most one active player operation; protections must block corresponding simulated threats. Never charge the player arbitrary losses without a defensible simulated weakness. The market now also sells dated intelligence from actual NPC reconnaissance; reports expire and purchased reports are bounded. Higher capability tiers require progressively more research and funds. Remaining underground depth includes unique software and deeper relationships. Player Network & Defense foundation is now implemented in js/defense.js: free default-deny firewall, real simulated port forwards, isolation, patches, credentials, local exercises, private servers and bounded home-folder backup. Player-targeted operations use 120-second active-play recon and intrusion stages; monitoring and optional free auto-containment, firewall isolation, patching and credential rotation can prevent compromise. Consequences are currently bounded service disruption and quarantine until the relevant weakness is remediated, not arbitrary financial losses. Expand consequences only when the corresponding simulated asset-access mechanics exist. Advanced Computing & Mining is implemented in js/compute.js: optional per-device six-hour prepaid workload cycles, fictional mining to NullX, regional paid work, fictional research references, bandwidth limits, desktop performance tradeoffs, condition/maintenance, and security interruption. Never connect workloads to actual computing/mining services; no player business ownership. Balance profits against operating expenses, market risk and hardware costs; preserve paid-cycle and bounded catch-up rules.

Later candidates: player network and defense; advanced computing and simulated mining; reputation and factions; advanced contracts; crime and consequences; world expansion; tutorial and polish last. These are proposed directions, not a mandate to implement them now.

## Verification and handoff

Use the smallest relevant verification for the task. The existing suite is `tests/regression.mjs` (see tests/run.sh and README for the supported invocation). For economic changes, use multiple fresh seeded worlds and compare distributions, cash/reserves, liabilities, loan activity, business counts and negative balances across short and long runs. Distinguish direct economic stepping from full clock/browser playtests. For save/UI changes, check both new and legacy profiles and isolated save/delete/logout behavior where possible.

At the end, report what changed, key files, what was actually verified, remaining risks or limitations, and commit status. Never claim a test, push, deployment or browser check that did not happen. Update README when a task materially changes documented behavior. Source code and explicit owner instructions take precedence over stale descriptions in this guide or README.

Compute automation: optional automatic maintenance below 75% condition for dedicated servers and 40% for the primary workstation and optional mining profitability guard, both off by default. The guard stops repeat mining on estimated operating loss, not a guaranteed profit forecast or automatic trading strategy. Only mining capacity contributes to mining difficulty.

Reputation & Factions foundation: js/factions.js, Relay / Factions. Cipher Guild, Switchboard and Wardens each use two existing rivals. Independent bounded standing comes from verified contributions, completed contracts and distinct security milestones, never spam or time grind. Referrals are extra client-backed contracts with normal escrow and a separate cap/cooldown. All baseline contracts/defenses remain accessible, trust only reduces hostile preference; never bypass player weakness/grace/cooldown gates. Do not add new attackers or real-world services. Advanced Contracts is the next major milestone.

Advanced Contracts: js/operations.js adds bounded staged investigations, authorized simulated service audits, game-time deadlines, one-time client-funded counteroffers, history and limited NPC competition for aged unaccepted investigations. Preserve four ordinary public slots plus one public advanced slot unlocked after four completions, at most one new advanced offer per game day, private referral cap, the three active limit, escrow in its native currency and cancellation without penalty for world-invalidated jobs. No real networks or attack procedures. Crime & Consequences is implemented in js/justice.js and Case Desk. Heat remains transient; documented evidence triggers preliminary inquiry or formal review, bounded ledger assessments/restitution and temporary bank/exchange restrictions. Preserve recovery access, the cash floor, repeat-penalty caps, native wallet assets and archived ended profiles. Never retroactively punish old heat or generate evidence from lawful audits/defense. World Expansion is next; preserve the owner's polish backlog for milestone 17.

Milestone 16 owner direction supersedes the earlier multi-town proposal: one larger city with the same systems, neighborhoods, six rivals unchanged. New profiles begin homeless with a worn laptop and no internet, learn an invented offline Wi-Fi interaction, then receive an anonymous invitation from the original elite NPC hacker. Relay uses the numeric fictional address 198.51.100.73 (legacy relay.hidden remains an alias). Rent studio/shared Wi-Fi, then personal wired internet, then component-based PC construction. CPU fits any motherboard; RAM generation must match motherboard; PSU rated watts must meet total component demand. Used parts have individual degraded condition and discounted prices, new parts full condition. Avoid extra compatibility gates unless owner approves. The owner waived backward compatibility for milestone 16's storage transition. Preserve v4 saves going forward; do not unnecessarily erase old data. Do not implement a real Wi-Fi intrusion or onion-routing system. No player businesses. Keep full tutorial/polish for milestone 17 except initial fictional connectivity tutorial.

Milestone 16 initial implementation: js/living.js + js/rig.js, Living & Network and Hardware apps, ReByte and CircuitDirect. Condition floor 20% (2000 basis points) including servers; component condition affects actual performance; no permanent hardware failure. Resale only uninstalled items, ledger-backed external refurbisher buyback below acquisition prices. Keep laptop fallback and stored equipment after eviction. Legacy saves grandfather existing housing/internet/hardware. Simulated puzzle is invented, not real wireless access. City generation now targets 400–600 residents and 72–108 organizations with scaled business caps and NPC activity sampling. IndexedDB schema v4 is in place. Browser integration and longer city simulations still need verification.

Milestone 16 balance: component servicing at 30% of new value times lost condition; distributed base yield 4.2/unit/cycle; scale firm founding probability with population without mass spawning. System tray is the primary network selector; Living & Network manages housing/subscriptions. Keep fictional Wi-Fi only, and the 20% performance floor.

Long-term city balance: nonworking-age residents (outside ages 20–67) without employment receive assistance covering simulated daily costs plus a small $2 contingency; working-age jobseekers retain normal benefit. Preserve the distinction between persistent age-related lack of employment opportunity and temporary labor-market stress.

Player progression balance: prefer proactive opt-in server maintenance (75% condition) over inflating compute payout rates. Primary workstation automatic servicing remains 40% because individual component service costs can be substantial. Baseline 20% floor unchanged. Keep housing and internet as real operating costs; a basic desktop is not intended to guarantee passive self-sufficiency.

Network Map: deterministic district/household and workplace/industry layouts in js/map.js. Districts must match living.js Wi-Fi assignment; all actual graph relationships retained, overview cross-cluster links optional, selection shows direct relationships. Refresh on open or explicit action rather than caching by seed forever. No all-pairs force simulation or changes to underlying world.

Milestone 17 beginner UX: do not equate security stars with route complexity. First three ordinary completions require starter offers with a direct, statically feasible simulated target outcome (no temporary active-user condition or pivot). Preserve accepted legacy assignments; replace unsuitable unaccepted beginner offers with escrow refund. Contextual help must explain session limitations and free ordinary abandonment. No real-world attack instructions.

Mentor: original tier-3 actor (hacker6), pinned in s.underground.mentor, never recomputed from current tiers. Mentor mail stays Unknown until optional two-stage fictional signal exercise verifies actual alias and civilian resident identity. No seventh hacker or public actor/person associations. Advice after 3 completions; signal invitation after 6, assembled wired desktop, and a computing research discovery. Preserve puzzle progress across saves; no real tracing.

Wireless onboarding uses offline LinkLab (tray and linklab command), not letter reversal. Text diagnostic reports and fictional analyzer compatibility, timed survey and CPU-dependent pass resolution; no shape/letter matching, bounded saved passes; one active session, cancel on district/housing change. Preserve original elite first-connection invitation. No host networking or real Wi-Fi techniques. Grey Hack is inspiration for tool-centric experience, not a requirement to reproduce real techniques.

Owner direction: Grey Hack is the benchmark for computer-centric immersion. Simplify or extend when it serves Greyline's own vision. Avoid detached matching puzzles and decorative obstacles; prefer credible in-world tools, readable diagnostics, hardware tradeoffs and meaningful player choices, using only invented simulation data.


Owner-approved roadmap revision: M17 computer simulation; M18 fictional scripting/software development; M19 emergent investigations; M20 tutorial/polish; M21 NPC/hacker relationships; M22 property/infrastructure; M23 advanced defense; M24 beta integration. M17 grouping: hardware/process accounting + free read-only Resource Monitor; independent machine environments; software packages; simplified filesystem metadata (no detailed disk management); network accounting + purchasable GlassWire-inspired NetScope; integration. M17 initial implementation js/resources.js is runtime-only for foreground jobs and windows, derives persisted compute/link workloads, tracks per-device capacity and shared network, applies dynamic foreground contention and RAM admission. Resource Monitor is not full Task Manager. Preserve existing workload economics, starter usability, hardware condition floor, and v4 saves. Storage display is informational for now. Player laptop/desktop separation is explicitly out of scope; the desktop replaces the laptop and retains its environment. NPC machine-local simulation is the goal; do not claim M17 complete. Avoid arbitrary minigames or decorative resource graphs.

M17 NPC environment foundation: js/npc-devices.js persists deterministic hardware and package profiles per NPC machine without touching existing files or generation randomness. Keep player rig and servers unchanged. Remote Explorer uses exact session references, shared virtual downloads and live permission checks; file-only GUI sessions are read-only. Existing terminal rules retained. Avoid independent player desktops. Metadata, live NPC process simulation and NetScope remain future work.

M17 permission rule: root file access is read-only, just like user file access. Use js/file-access.js for terminal and GUI filesystem actions, including ancestor permissions and session identity. Explorer excludes routers; terminal filesystem access to routers remains valid. LogWipe requires shell write permission; contracts must distinguish root read and root shell capabilities. No independent player desktop or new real protocols.

M17 security audit foundation: js/audit.js manages fictional tier-dependent incident generation, durable delayed review, independent high-tier evidence and bounded NPC routine/relationship/mail/rival records. Preserve ordinary NPC activity as non-player evidence, no civilian rival identity disclosure, existing justice deduplication and shared file permissions. Reviews persist at event creation, not merely disconnect. Level 3 detection is probabilistic; 4–5 retain active monitoring. Timing/probabilities provisional; no real network or system log access.

M17 NPC activity: js/npc-activity.js derives deterministic scheduled activity and read-only process snapshots from existing NPC device packages, occupation, current ownership, services and game time. Shared correlation IDs connect fictional application/service/mail events across relevant devices. Do not expose rival civilian identities or generate player evidence from ordinary NPC activity. Keep existing logs and v4 saves; step once per 15 game minutes, cap catch-up at one day; no real host/network activity. Preserve starter route guarantees and service reachability. Resource values provisional.

M17 metadata: game-minute created/modified values on virtual nodes, no fabricated legacy dates. Use shared filesystem helpers for mutations and metadata, preserve move timestamps, reset copied/downloaded dates, enforce existing session permissions. NPC journal writes correlate with legitimate simulated application events and are bounded; do not overwrite contracts or create missing user folders. No detailed storage management or host I/O.

NPC documents must contain distinct useful content rather than copies of system logs. Current generated documents are role/application-specific notes with real fictional world references; timestamps connect them to save records, which must not duplicate contents. Do not rewrite identical content or overwrite user-edited/unrelated files; legacy journals are no longer generated or updated.

M17 NetScope: js/traffic.js, one-time $650 purchase, read-only owned-device monitoring; use existing resource allocations (not measured throughput), bounded persistent samples/events, known virtual payload bytes only, unknown sizes explicit. NPC gateway network.log describes simulated endpoint/service events, not duplicate system/application logs. Do not reveal rival identities or unseen remote network activity; no real networking. Preserve existing economics, defense controls, session rules and v4 saves. Broader packages, uploads, full integration and balancing remain outstanding.

M17 software foundation: js/software.js defines NPC package purpose/cost and current-machine inventory; Software Center is a local launcher/license catalog using the existing purchase ledger. Preserve p.items, starter tools, hardware, and v4 saves. NPC Browser and Media Studio use fictional world content only. No new economy, external installations, scripting or redundant logs. No uninstall/resale or recurring licenses without owner approval.

M17.13 Explorer: session-pinned virtual navigation/filter, shared single-file upload/download, no host files or execution. Upload requires shell and writable existing folder, no overwrite, exact session/source/destination rechecks after timed progress. Preserve file-only read/download, router terminal-only, timestamps and audit/traffic accounting. Notepad protects concurrent edits. Integration and balancing pending.

M17.14: preserve existing tests/regression.mjs; tests/m17.mjs covers shared virtual filesystem/traffic/software/resources/NPC document interactions. Recursive mutations must not bypass descendant ownership; LAN transfers are local traffic; NPC active-user snapshot must not overwrite machine state; package status derives from running processes. Full native suite and browser verification remain required before milestone closure.

M17.14 native verification: use the existing regression suite, focused M17 tests, and dependency-free real-browser smoke page. Keep disposable profile isolated, never wipe existing saves. Native workflow results and actual desktop playthrough must be distinguished from fixture-level coverage. Do not claim completion without verified results.

Regression follow-up: preserve contract-pinned former employee accounts, reconcile released desks before new contracts and on daily migration cleanup. Do not weaken occupant/employee invariants. Browser runner uses Node 22 and installed Chrome with real-time completion and exception diagnostics; no production dependencies.

M17.15: preserve 15-minute activity cursor and full live process snapshots; runtime hourly cache is only active/app and must invalidate on relevant state changes. NetScope shared bandwidth computed once. Use tests/balance.mjs deterministic cached/uncached equality, call counts, contention and progression fixtures; do not weaken regression gates. No speculative economy/security retuning without evidence; manual playtesting remains valuable.

M17 reopened from playtest: separate owned machine/session filesystem identity from derived borrowed Wi-Fi attachment. Never insert player device into NPC machines or alter p.ip/homeNet ownership; terminal network view resolves selected LAN while remote shell uses its own network. Keep existing virtual audit attribution, permissions and economic identity; no real networking. NPC user activity is not power state. tests/wifi.mjs and full CI required; rental shared model and bandwidth simplification retained.
