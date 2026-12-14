# Bad Connection — Consolidated development roadmap

**Active — [M44 alpha freeze and hands-on review](M44-REVIEW.md)** · Game build `b9ff359` passed [full regression](https://github.com/iHateCoins/Hacking-Sim/actions/runs/49185964251) and [production](https://github.com/iHateCoins/Hacking-Sim/actions/runs/49185964226) with 404 browser checks, offline saves, scenarios and five 120-day endurance runs. See [M43 results](ROADMAP.md#m43-financing-and-recovery-results). Human opening, desktop and physical phone checks remain open. After M44 review, compare PC engines, frameworks and web shells with the owner. No runtime selection, permanent fork or beta release yet.

The browser tab count opens a searchable list of open tabs, recently closed tabs and the current tab’s history. Reopening resolves addresses with the current session. Up to eight closed tabs stay in memory. Ctrl-click or Command-click a page link to open a new tab. In Files, use the arrow keys to browse, F2 to rename and Escape to cancel. Creation, rename, copy, move and upload fields stay inside the window.

## Living city and terminal depth

The player should be able to spend a day pursuing a self-chosen lead and see the results tomorrow. Each milestone should add a playable example of this, with matching desktop and terminal behavior where appropriate.

| Milestone | Approved direction | First verification target |
|---|---|---|
| M28.3 | Finish immersion and integration alongside terminal work. | Open a prior save and a new profile, check the offline desktop and complete a physical phone pass. |
| M29 | Composable local shell, text utilities, history, personal commands, editor and process management. | Save a report from real city data. Reuse it after a reload and compare it with the next report. |
| M30 | Method programs with input and output streams, editable utilities, custom shell presentation and publication. | Modify a small utility in MAD Studio, package it and run it in the same pipeline as a native utility. |
| M31 | Trace causes across business disruptions, competition, recovery and new work. | Follow a documented disruption through lost business, a repair request and recovery. Check an alternate outcome without intervention. |
| M32 | Resident memory, relationships, device personalities and personal histories. | A real change in employment or household produces private correspondence, a changed routine and a purchase decision. |
| M33 | Living internet, public services, classifieds, business pages and player websites. | A resident discovers a player listing and buys an actual product with ledger-backed payment. |
| M34 | Legitimate careers, repeat clients, referrals, hiring and business ownership. | Grow from a solo service job to a repeat client and a paid employee. |
| M35 | Property and infrastructure progression. | A move changes real capacity, recurring expenses and the work the player can accept. |
| M36 | Opportunities, rival activity and branching outcomes. | A rival can take a real opportunity left unattended. The client, payment and public outcome agree. |
| M36.5 | Integration and opening progression. | Require browser and native checks before publication. Verify a paid civilian opening without Accomplice, the independent contract opening, and a later opportunity across reloads. |
| M37 | Terminal workflows. | Complete a multi-step investigation in Terminal, inspect and filter evidence, resume after a disconnect, and verify the same outcome in Mail and the browser. Extend command discovery, file handling and process control where the route exposes friction. |
| M38 | Depth and consequences in the simulated city. | Provide different approaches to a single fictional objective. A decision changes the records, NPC response and later opportunity. Only show consequences the player can discover. |
| M39 | Practical Method programs. | Author, run and revise a useful utility in MAD Studio. Reuse its output on another case. Preserve permissions, costs and error recovery. |
| M40 | People with histories. | Follow a resident across home, work, Mail and Statusphere. Life changes leave consistent evidence and reactions, including when local writing is disabled. |
| M41 | Career progression. | Build repeat work through private clients, police evidence, corporate or underground contacts. Reputation and rivals affect who calls next. Keep routes optional. |
| M42 | Desktop and internet immersion. | Give key services distinctive designs and usable histories. Review navigation, window state, focus, keyboard use, narrow screens and in-world language on the actual routes. |
| M43 | Economy and recovery. | Test multiple seeds through lease renewal, setback, recovery and a home purchase. Use roughly 12 hours to a house as a pacing hypothesis. Measure time spent waiting and viable alternate incomes. |
| M44 | Alpha integration and feature freeze. | Complete the beta checks below. Resolve blockers and record remaining issues with reproducible steps. |
| M45 | Closed beta. | Begin after human playtesting and a release decision. Collect route, seed, build, difficulty, confusion and reproducibility feedback. |

### Before closed beta

Use the [M44 review guide](M44-REVIEW.md) to record hands-on results. Revisit the PC edition together after M44, before deciding on beta distribution.

- On fresh profiles, observe whether first-time players can find and finish meaningful paid work in 10–15 minutes on either route. Time the next interesting choice as well. Automated availability alone cannot demonstrate this.
- Verify the full endurance matrix and multiple long-running seeds. Exercise ordinary reloads, export/restore, offline launch and PWA updates. Confirm balances, deadlines, permissions and previously discovered records survive.
- Run hands-on desktop and physical phone sessions, including touch, thermal behavior and optional writing disabled. Resolve critical blockers, list known issues and keep a tested rollback revision.
- Carry remaining M28.1–M28.3 issues into the relevant passes. After feature freeze prioritize reliability, comprehension and tuning. These milestones describe goals, not completed features.

### M43 financing and recovery results

The original $100,000 starter house still requires $20,000 down and a credit score of 620. The 120-day mortgage remains the default. A second starter-only term trades lower daily payments for more interest. The lender and Prestige Rentals show the same quote. Scheduling tests include fractional interest, a smaller last payment and the down payment.

| Term | Daily payment | Total on schedule | Interest |
|---|---:|---:|---:|
| 120 days | $684 | $102,003 | $2,003 |
| 600 days | $151 | $110,242 | $10,242 |

Existing loans retain their terms. Checking must cover the full overdue amount for automatic recovery. A manual partial payment reduces it without changing the foreclosure deadline. A stale payment form must be reviewed again. The bank offers a route to compare sale and relocation before foreclosure.

Run `node scripts/lease-pacing.mjs` with one of the flags below and optional seed names. The scenarios use disposable worlds, immediate correct filings and assumed successful board work when available. No balance or credit injections are used in the pacing script. A separate deterministic recovery test uses fixture capital and losses.

- `--clients` and `--extended` compare standard and longer terms after the first payment. Each forks a civilian-only week, a week with paid broadband and initial monitoring clients, and an attempt to resume available contracts when overdue. The standard term left north two payments behind even with clients. Trade caught up with a $1,650 job in the recovery fork. North could not find a qualifying job during the sampled overdue periods. The extended term stayed current in all three first weeks, though north still drew $139 from reserves with clients.
- `--daily` allows one standard fiat job per 24 normal-speed minutes before purchase, then uses civilian filings and shop sales. All three bought at minute 576 on the short term and lost the home within six payment dates. One payment in reserve is a weak test of affordability.
- `--month` and `--month-daily` use the longer term. After purchase the player stops taking contracts, subscribes to gigabit service after the first payment, files available civilian work, keeps the four checklists on sale and checks for vacant monitoring slots daily. Reloads occur every seven days. Day one checking is measured after the first payment and before the $15 subscription. The two cadences describe assumed pre-purchase opportunities, not human solve times.

| Seed | Minutes per opportunity | Purchase minute | First payment closing cash | Payment 30 closing cash | Misses |
|---|---:|---:|---:|---:|---:|
| pi | 12 | 402 | $10,627 | $13,706 | 0 |
| north | 12 | 426 | $2,871 | $4,607 | 0 |
| trade | 12 | 378 | $3,444 | $6,822 | 0 |
| pi | 24 | 552 | $280 | $3,599 | 0 |
| north | 24 | 552 | $476 | $1,986 | 0 |
| trade | 24 | 576 | $1,204 | $4,776 | 0 |

**Open balance question.** The `--studio` route moves from a garage to the cheapest available studio when it can afford four days plus a $40 cushion. It fills a monitoring slot, runs the shop and files reviews without contracts. At 12 hours, pi had $2,692 and 702 credit, north $2,570 and 700, trade $2,234 and 690. All stayed housed. None reached the down payment. The six successful owner runs above used mixed income to purchase and civilian income to maintain ownership. Human playtesting should check whether the long civilian path is enjoyable and whether people discover monitoring agreements. No general payout increase was applied.

### M43 mixed income and mortgage settlement

Run `node scripts/lease-pacing.mjs --mixed` for paired runs or `--contracts` for the second route alone. Append seed names to narrow the sample. Each route adds four $5 Planner Shop checklists and eligible police filings to deposit reviews. The second route assumes a successful standard fiat contract every 12 normal-speed minutes when available. It uses board eligibility, acceptance and settlement, including repayment of the advance, but skips the work between acceptance and completion. Both routes file immediately. The minutes below measure simulated time and cannot predict human completion times.

Before the change, all three civilian runs ended at 512. Adding contracts yielded $31,759, $23,945 and $36,620 respectively after 12 hours, with scores of 574, 568 and 592. None qualified. Daily review now recognizes settled civilian assignments and days with shop sales within the same eight-point work cap. Existing saves start with their current totals. Prices, fees, contract payouts and underwriting thresholds stayed fixed.

| Seed | Civilian checking at 12h | Score | Minute reaching 620 | Longest gap without net checking growth (min) | Moves |
|---|---:|---:|---:|---:|---:|
| pi | $2,286 | 646 | 618 | 28 | 2 |
| north | $2,066 | 644 | 618 | 24 | 0 |
| trade | $1,944 | 632 | 666 | 36 | 2 |

| With contracts | Jobs | Moves | Minute reaching $20k | Purchase minute | Score at purchase | Checking before purchase | After first payment |
|---|---:|---:|---:|---:|---:|---:|---:|
| pi | 31 | 1 | 282 | 402 | 625 | $30,754 | $10,094 |
| north | 28 | 0 | 312 | 426 | 624 | $22,978 | $2,338 |
| trade | 31 | 1 | 324 | 378 | 620 | $23,546 | $2,911 |

All three contract runs went at most 12 minutes without a net checking increase. Each bought a starter house when credit reached 620 or more, with enough for move-in costs and one payment. Each reloaded with ownership intact and paid $684 at midnight with zero missed payments. Balances include other activity during the move and through midnight. Checking gaps measure income frequency, not idle time.

Run `node scripts/lease-pacing.mjs --week` to stop contracts at purchase and resume civilian filings after the first payment. At the seventh midnight, pi had $6,433 with no missed payments. North first missed payment five and ended with $114 and two payments outstanding. Trade first missed payment six and ended with $700 and two outstanding. Even pi drew down its reserve. This tests one civilian mix, not the full set of careers.

The subsequent financing and recovery runs above extend this baseline. The 12-hour target remains provisional.

### M43 initial lease and income experiment (before work credit)

Run `node scripts/lease-pacing.mjs` or pass space-separated seeds. Each pair starts from the same saved state after the $18 rental review. No extra money, credit or work is injected. One observation per in-game hour corresponds to one minute at normal speed. The active route files every available deposit review immediately and moves to another garage on notice when affordable. The comparison route stops working, waits for eviction and tests rehousing after a reload.

| Seed | First deposit fee at minute | Reviews after opening | Total fees | Cash at first renewal | Moves | Cash after 12 hours | Credit |
|---|---:|---:|---:|---:|---:|---:|---:|
| pi | 66 | 38 | $1,386 | $308 | 2 | $1,166 | 512 |
| north | 42 | 37 | $1,350 | $272 | 0 | $1,126 | 512 |
| trade | 42 | 36 | $1,314 | $272 | 2 | $1,094 | 512 |

With no further work, all three runs had $56 at the first renewal. Housing ended at minutes 336, 378 and 336 respectively. Each player could rent again with $83–84 left after the move. Reloading did not issue a second recovery advance.

All three active runs stayed housed. Their longest gaps between payments, including the initial wait and final interval, were 66, 48 and 48 minutes. These gaps leave time for other work. Immediate scripted filings omit human reading and decision time. This route alone reached under 6% of the $20,000 down payment and missed the 620 credit threshold. At the time, only completed jobs and current housing contributed to the daily review.

### M42 employer comparison and practice payments

- Employment Desk and Terminal share search across names, domains and roles. The desk shows 12 listings per page and keeps two comparison selections in the address. Search and history preserve them, subject to current listings. Sending a lead still requires an explicit action and a fresh eligibility check.
- Employer Team pages support role filters. Public staff and review references match the records used in dated client briefs. Preserve the original snapshots for settlement even when the current staff or ratings change.
- Practice Books filters the latest 40 entries by day or category without changing the seven-day or lifetime totals. New private fees and associated lead wages carry the exact inquiry ID. The private case links back to its retained income transfers. Keep entries without a case ID unlinked.
- Retain hands-on M42 review at phone size and with enlarged text.

### M42 private inquiry correspondence

- The private inquiry page and native Mail now link in both directions. An exact case reference on the player's copy connects requests, documents, leads, check-ins, briefs and receipts. Earlier cases with the same client stay separate. A new link is never inferred from the subject or quoted text.
- The view uses the existing bounded Inbox and Sent histories. Previously delivered messages without a reference remain available through ordinary Mail search. Opening a list leaves read flags alone. Text previews render as plain text. Binary attachments keep their existing save behavior.
- Check a first deposit review and a returning client. Enter a partial finding, switch to case mail, preview both records and return to the same browser tab. Confirm that the current form and case still match. A changed or expired case must still pass the existing submission checks.
- Keep the public listings separate from private client records when testing navigation from Mail through employer pages.

### M40–M42 client follow-ups and employer work

- Residents remember a vacancy, placement, check-in and outcome privately. An outstanding message makes home Mail use more likely for up to one day. Keep correspondence, case details and financial records out of public social updates. Check-ins are optional and explicitly authorize sharing the business address.
- A settled first-paycheck comparison can lead to a trusted introduction. The resident answers after the hiring round based on employment, existing providers and actual records. A company can request a fixed ratings sample ($42) or a comparison of two public Team listings ($34). The latter relies on reachable public pages before and after hiring. It excludes private employment data. Banks are excluded from these briefs.
- Pay once from the company account, record income in practice books and keep the offer window to two days. Signing a monitoring agreement closes a competing request. For seven days after a successful brief, qualified monitoring offers can appear directly even outside the public shortlist. Capacity, funding and rival contracts still apply.
- City Directory now highlights pending follow-ups and the selected case. Terminal lists requests and supports read-only sample filtering. The browser smoke test checks the opt-in action. Continue M42 with keyboard navigation, narrow window usability and comparison readability in actual play.
- Compare `node scripts/civilian-pacing.mjs --contacts` with `node scripts/civilian-pacing.mjs --late-contacts`. The first two matching employers in five seeds yielded two ratings briefs and eight staff comparisons after 66 minutes of simulated normal-speed play with immediate actions. Waiting two in-game days before checking in yielded nine briefs after 114 minutes, with one provider already selected. These are scripted routes. Include timing and variety in M43 before drawing conclusions about player experience.
- Still open for M40–M41 are longer-term personal routines, optional local-writing verification and broader paths through police and underground work. Do not count a single career chain as completion of every path.

### M38–M39 integration and first M40 work histories

- A monitored page outage now creates a same-day decision. Use the client’s live page when it returns or send an explicitly dated summary for half pay. The summary contains only aggregate public ratings. It lasts less than 24 in-game hours and is consumed on fallback. Both routes require capacity, share the same payout record, and remain available on the final day until midnight. An outage never pays twice. Coverage expiry, stale submissions, practice income, Mail and reload are tested.
- MAD Studio lesson 14 and POS Wiki support editing, testing and rebuilding DeskBrief. The lesson is checked against the example source. Regression covers result rows separately from debug variables, a failed compile, command upgrades, a second batch, protected output paths, resource cleanup and reload.
- Statusphere compares daily public employer listings. Existing adult members can announce a change. The last three voluntary announcements remain after older posts disappear. Membership alone, private records, unchanged employment and title changes do not generate announcements. The Employment Desk links to the resident after a response. Current listings remain distinct from earlier announcements.
- Run `node scripts/work-history.mjs` to exercise daily employment and social updates over 21 days with a reload on day ten. Five seeds produced 98 employer changes among existing profiles and 51 announcements. The probe checks present employment, duplicate publication, and retained fields. It is a daily simulation check, not a timed playtest.
- Next M40 pass should give relationships and routines lasting consequences beyond a job announcement. Connect opt-in contact, voice and everyday events without leaking personal records. Verify what the player can learn through ordinary use, with optional writing off and on. Keep the remaining M28 checks and M44 human gates visible.

### M37 through early M39

- M37 at `50d1e98` passed runs 49043712214 and 49043712198. The public archive, police requests, cached reading history and citations use the same facts and settlement rules across Terminal and Browser. Read and write actions require direct commands. Lists support filtering. Disconnected players retain their reading history.
- The Employment Desk now offers an optional unpaid introduction after rental reconciliation when a resident and two employers qualify. A successful placement can lead to a $24 comparison of two actual credits. The resident may find other work, an offer can close, and insufficient funds can prevent a request.
- Run `node scripts/civilian-pacing.mjs --leads pi north trade m25-garage quartz sage ferry lakeside ember silver` to replay the first two choices per seed. All 20 immediate introductions produced a $24 review after 42 minutes in this sample. Tests cover a lost vacancy and expiry. This provides an early decision but leaves a predictable wait. Test actual play before changing the payroll cadence.
- First M38 branch at `5d752da`. A correct chronology earns $55 either way. It stays with the desk unless the player explicitly chooses anonymous publication. The next edition prints only the public timeline. A working reporter can sign the story and reply to the player. The original finding stays unchanged.
- Continue M38 with alternate approaches and consequences for a technical objective inside the simulated city. Keep player knowledge separate from internal state. M39 has a working repository example in `examples/DeskBrief.meth` with `node scripts/check-deskbrief.mjs`. Next integrate an editable project into MAD Studio and verify revision, reinstallation, error handling and reuse on a second case. Keep full endurance outside routine iteration.

### M36.5 integration checkpoint

- Production builds can run alongside the reusable regression workflow. Pages deployment depends on both. Standard checks include the browser and offline save jobs. Endurance remains separately selectable.
- The first qualifying garage payment supplies a single, time-limited optional review. Use the recorded amount, reference and rate. A landlord authorizes the extracts and transfers $18 once on a correct report. The request stays separate from employment referrals. Practice income completes introductory guidance, and paid reviews have their own count. Contract unlocks and benefactor repayment retain their existing rules.
- Run `node scripts/civilian-pacing.mjs` for two independent trials per seed. Supply seed names as arguments for targeted runs. This optional check uses 15-second steps at normal speed and observes up to seven in-game days after immediate move-in. It measures availability, not human completion time.
- Baseline at `2c04ad5` for pi, north, trade, m25-garage and quartz. Retail work first appeared at 18 minutes in every run. The first private deposit appeared at 42 minutes in four runs and 66 minutes in pi. Police work first appeared at 118 minutes in north and 143 in quartz. The other three had no police request within seven days. The rent and deposit cases paid $54 combined per seed and survived a reload without joining Accomplice.
- M37 should make police records and filing usable from Terminal, and give players a reason to investigate an existing lead while waiting for payroll. Favor evidence from real resident and institutional history over more checkout puzzles. Keep attribution and access limits intact.

### M29 implementation checkpoint

- Local text pipelines support up to eight stages, 128K characters per stage, quoted literals, and final home-folder overwrite or append. Operators require surrounding spaces. Dispatch checks the installed utility on each stage. Keep money, service changes and arbitrary programs out of text pipelines.
- `receipts`, `agenda` and `bulletin following` read recorded payments, the billing calendar and public City Directory updates. Personal read-only aliases persist per profile. Command history search stays within the current terminal.
- Existing disks get missing text and disk utilities once per migration. Preserve deleted tools on later loads and never replace custom files. Test coverage lives in `tests/m29-desktop.mjs` and the offline browser runner.
- M29 editor and shell work in `659a01c` passed regression 48910250299 and publish 48910250363. The live monitor followed in `6855667`. Use `edit` for home-folder text, `export` and `unset` for per-terminal variables, `cut` and `nl` for fields and numbering, and `output` for a completed local Method run. Values expand after tokenization. They never create syntax.
- `free`, `ps`, `top` and `top -w` read Resource Monitor data. The live view uses the existing visible desktop update loop, refreshes at most once a second and can pause or resume active local Method jobs. The offline browser test exercises editing, finding, saving, selecting columns, reopening and returning from the monitor.
- Loading a version 2 utility save installs missing version 3 tools without replacing files. A previous-build city retained a custom file, deleted utility, checking balance and receipts after upgrade. Three initial city samples (west, central, east) grew 5.57–5.59% by serialized section size, with no changed sections on the next load. Watch the cost of adding utilities to every disk, especially on mobile.

### M30 implementation checkpoint

- `6a23183` introduced local Method filters, editable lesson 13, filter discovery and completion, Terminal builds and source reconstruction. Standard regression 48914154070 passed. The offline browser case edits the lesson in Studio, packages it, installs it, pipes its output through sort and reads back the saved file.
- `b27cf17` adds per-terminal compact and city clock prompts and saved aliases for compatible filters. Keep prompts explicit on remote and privileged shells. Validate aliases again after command changes.
- Method stages run sequentially through the existing scheduler. Validate all stages before launch, check executable snapshots, and commit redirected output only after success in the original session. Keep destination conflicts, permission changes, cancellation and runtime failure covered in `tests/m30-filters.mjs`. Test the full offline interaction in `tests/browser-runner.mjs`.
- `528fb46` adds Software Depot community filter discovery, direct installation and deliberate upgrades. Depot Workshop provides editable Tidy and Swap examples even in a new city. These catalogue examples are independent of the resident publication ledger. Filter compatibility comes from the executable. The in-game website, Software Center and Terminal share install checks. Tests exercise connectivity, both source options, revision pinning, dependency failures, name collisions and offline execution.

### M36 first competing providers

- Monitoring offers now attract residents with suitable home access, Browser and Mail. At most three proposals and resident agreements combined, with one new proposal per economic day. Each proposal gets a two-day decision window. The current fee holds during that window.
- Signing first removes the proposal. Otherwise the provider can win the seven-day term. Both routes use the same public ratings, owner delivery and client checking rules. Rival income never enters practice books. The Directory, business news and Following display public results only.
- Two consecutive observed provider-side misses before the final day can end a rival term. Client outages, skipped clock days and funding issues do not count as consecutive provider misses. Reopened work must still meet eligibility criteria.
- Tested both outcomes from the same save, including delivery, payment, private data boundaries, reload, missed service, early release and player takeover. Further opportunities include more varied bidding schedules and competition outside monitoring.

### M35 first property and service progression

- Seven-day monitoring agreements are tied to published customer reviews, the owner's in-game mailbox and the client's operating account. Fees are posted to practice books on successful delivery. No physical repair or servicing jobs.
- Each 25 Mbps of wired service qualifies for one agreement up to eight. This is a service eligibility rule. The contracts do not consume transfer bandwidth. Lower capacity pauses lower priorities, with no retroactive reports or payments. Players can reorder clients or end agreements.
- Rental comparisons include current offer estimates, move-in costs and pause warnings. Living & Network and the desktop connection label reflect the included rental speed. Owner internet plans show monitoring capacity.
- Five seeded cities per speed, seven days of high-rate offers from day one. Mean fees were $162.40, $322 and $616 at 25, 50 and 100 Mbps respectively. Seven times the listed daily rent averaged $203, $525 and $1,225. These economy-only comparisons exclude utilities, actual billing timing and lease changes. Test longer-term balance before changing rates.
- Further work can address commercial progression, delayed renewals and competition for open offers under M36.

### M34 first returning clients

- A paid PI client who received assistance can ask for employment leads. A successful placement uses the ordinary hiring operation, updates employment records and increases trust. Employers can fill positions before a lead is reviewed.
- A placement can produce one return request after a matching payroll credit. The original fee is retained. The client must have funds plus a reserve and must authorize the new records. The player compares both net payments. The browser and terminal share the same records.
- In five 18-day economy trials with immediate successful reports and the first matching lead selected, 24 leads produced 22 placements and 20 return requests by the cutoff. This is an optimistic scenario. Review frequency and difficulty during longer play.
### M34 recommendations and part-time staffing

- A settled review can generate one recommendation over the next 30 days. The prospect must be a current contact, the prior client must still trust the player, and the agreed fee must fit the prospect's budget. The public intake slot remains separate.
- The first hire is an on-call assistant. The practice pays $8 from checking to the resident's account per delivered opening. Each contract allows one to five deliveries, one per day and one per case. The assistant researches a role. The practice routes the result to the requesting client. This does not change the assistant's primary employer.
- In five 30-day economic trials with immediate successful reports and staffing renewed at each limit, 38 of 231 paid reviews came from recommendations. Assistants delivered 67 leads for $536. There were 61 placements and 58 paid return reviews by the cutoff. These are optimistic balance probes.
### M34 practice books and coordination

- Practice books capture successful PI, police and staff transfers, with separate entries for reserving and returning funds. Track recorded totals, seven calendar days and the 40 most recent entries. The browser and Terminal share the same figures.
- A seven-day part-time coordinator works alongside the on-call researcher. Reserve $21, release $3 per shift, and return unused funds on cancellation. The shift adds one active private case slot and a deadline summary. Existing work survives cancellation. Neither role replaces a resident's primary job.
- Five 30-day economy trials with both roles and one-day report delays reached three concurrent cases on 13–17 days per city. Recorded receipts and wages reconciled in every trial. The sample does not establish final pricing.
- Open work includes full-time employment, automatic renewals if desired, and broader business ownership.

### M33 first storefront and service classifieds

- Players can publish and withdraw priced Planner checklists. Home browsing connects residents' goals to live listings. Purchases debit checking, preserve a cash reserve and deliver a private copy. The seller sees payments through `sales` and totals in the shop.
- Classifieds also accepts a PI service ad. The public queue has first claim on qualifying employment transitions. Additional residents can request a review through Mail based on trust, frugality, price and funds. A request preserves its quote and discloses records only on acceptance.
- Automated checks cover discovery, buying, continued use after withdrawal, persistence, privacy, quote retention and single settlement. Browser checks cover editing and publishing both types of listing.
- City Directory now hosts a player-authored business page with a stable address, live preview, three designs and optional sections. Publishing updates WebSeek, Businesses and Directory search. Only live offers are linked. Taking the page offline leaves those offers intact.
- Statusphere posts can reference a live page. Registered residents with matching goals may arrive through recent public posts during ordinary home browsing. The existing once-per-day consideration, pricing, copy ownership and checking account rules apply across routes. Public posts retain a historical title when the link goes offline. No private case data travels with the link.
- The Employment Desk adds public listings, role and employer search and a pipeable `openings` command. Private leads are sent through the paid case only. Keep price and conversion tuning provisional. In a single `pi` seed trial sampling home browser routines every 15 game minutes, the first direct request arrived on day 3 at $20 and day 4 at $36. At $60 there were 27 visits and no requests in 12 days. That top rate requires prior trust.

### M32 employment and evidence

- `696e5b7` ties actual employment departures to payroll, routines and private correspondence. Residents looking for work favor Mail, Browser and Personal Planner at home and defer major discretionary purchases for up to 14 days. They can ask an existing contact for leads. A new job ends the change in behavior.
- Civilian PI listings compare real income postings around a recorded departure. The player receives two extracts after acceptance. The client pays $36 from checking after verification. Private case history retains at most ten entries. Three 14-day economic samples with immediate acceptance and correct submission settled 37 inquiries, including 21 new-employer payments and 16 assistance payments.
- `66194d6` adds police requests on closed civic incidents. A matching visited Dispatch report and correct chronology earn a $55 civic payment through the existing external account. An accepted citation leaves the original finding and anonymity intact. No police action against a person is inferred. The desk lists up to twelve closed cases from the last ten days.
- Tests cover both income sources, private records, expiry, reloading, single settlement, and public citation checks. Continue with varied evidence work, resident histories and the M33 living internet. Keep physical hardware work outside the career scope.

### M32 first playable scenario

- `a41dfec` adds returning clients, optional introductions, shopping preferences and customer posts to the M31 scenario. A successful repair enters the existing civilian relationship system. The same owner can send an offer after four new settled sales. A paid follow-up unlocks one introduction to a different owner whose store actually received diverted business. A referral only produces a request after its own new batch clears.
- Keep offers on the six retained cases. Check owner identity, deadlines, connectivity, funds and settlement on submission. Mail uses the civilian address. Public stories require an affected Statusphere member and omit contractor identity, private correspondence and receipts. Positive substitute experiences add up to 16% to the base vendor weight, fading over 30 days. Poor later experiences end the bonus.
- `tests/m32-clients.mjs` exercises the staff alternative, client mail, settlement, repeated submissions, expiry, referral eligibility, customer memory and public evidence. The browser suite submits both checks and requests an introduction. Three 20-day economic samples with prompt repairs and introductions produced 13 repairs, 12 repeat checks, 6 referral checks and 6 customer posts. These samples skip other daily systems and are separate from endurance testing.
- Employment changes are covered above. Household changes, longer personal histories and device-specific behavior remain open.


### M31 first playable scenario

- `0472045` connects actual retail orders to a duplicate register export, lost purchases, competing stores, paid reconciliation and staff recovery. Only settled individual purchases are eligible. The duplicate is an export fault and never duplicates a charge. Keep aggregate revenue, other sectors and the shared random sequence separate from the alternative seller draw.
- `dffaaa0` varies subsequent incidents by demand and staffing. After a repair the same shop gets 14 days of protection for contractor work or seven for staff work. The first settled purchase after reopening is reported separately. Three 28-day economic simulations produced 7, 4 and 6 cases in west, central and east. These are tuning samples. They do not cover long-duration whole-game performance.
- `tests/m31-checkout.mjs` branches the same seeded city. Pine Outfitters redirected one purchase with early repair versus seven without it. It checks payment, repeat submissions, save restoration, competition, staff resolution, resumed purchases and repeat pressure. The browser suite submits the form through City Directory.
- Follow-up opportunities include more causes for business interruptions and owner decisions after losing customers. Keep the distinctions between actual redirects, estimated trade, and sales after recovery. Earlier M30 items still open include larger streams and concurrent stages. The current `diff` compares corresponding line numbers.

- Keep gameplay inside Prestige OS. Use real state changes as the source of consequential events, with no invented transactions or private information in public feeds. Optional local writing supplies voice only.

## Historical milestone baseline

M27 was the last complete pre-integration milestone. Current M28 integration and M29 progress are tracked above.

## Baseline status

| Milestone | Scope | Status |
|---|---|---|
| M17 | Advanced computing environment | Completed baseline |
| M18 | Software development and visual programming | Completed baseline |
| M19 | Living Internet | Completed baseline |
| M20 | Advanced NPC autonomy | Completed baseline |
| M20.5 | [Network mapping and connection management](M20.5-ROADMAP.md) | Completed baseline |
| M21.7 | [Desktop interaction and network proximity](M21.7-ROADMAP.md) | Completed baseline |
| M21 | [Relationships and digital identity](M21-ROADMAP.md) | Completed baseline |
| M22 | [Independent software ecosystem](M22-ROADMAP.md) | Completed baseline |
| M21.5 | [Mobile usability](M21.5-ROADMAP.md) | Automated baseline complete; physical iOS check open |
| M21.6 | [Performance and thermal management](M21.6-ROADMAP.md) | Automated baseline complete; physical thermal check open |
| M23 | Programming, Hacking & Evolving Technology | Completed; final regression passed per owner |
| M23.5 | Rebranding & Internet Consolidation | Completed; regression and publication passed |
| M24 | Emergent Investigations & Opportunities | Complete — regression and production passed at `3687aeb` |
| M24.5 | [Technical Remediation & Gameplay Refinement](M24.5-ROADMAP.md) | Complete; follow-up blockers addressed in M24.6 |
| M24.6 | [Closeout corrective pass](M24.6-ROADMAP.md) | Complete; regression, deployment and owner live save/reload passed |
| M25 | [Property & Infrastructure](M25-ROADMAP.md) | A–H, M25.1 and M25.2 verified |
| M25.3 | [Computer & Authentication Foundations](M25.3-ROADMAP.md) | Full native/browser regression passed at `57b3081`; production not separately verified |
| M25.4 | [Connected Simulation Foundations](M25.3-ROADMAP.md#phase-ii--m254-connected-simulation-foundations-owner-approved-december-8-2026) | Complete; all 8 regression jobs passed at `15f8198`, production 48169896581 passed |
| M26 | [Advanced Defense & Adversaries](M26-ROADMAP.md) | Development complete; all 8 regression jobs passed; publication pending |
| M27 | [Tutorial, UX & Polish](M27-ROADMAP.md) | Complete — full regression and production verified |
| M28 | Final Integration & Beta Readiness | In progress — [playtest corrections](M28-PLAYTEST.md) |

M23 has joined the completed baseline milestones per owner confirmation. M22 regression [47690637001](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47690637001) and publishing [47690636971](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47690636971) passed. M21.5 regression [47695947889](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47695947889) and publishing [47695947905](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47695947905) passed. M21.6 regression [47698557115](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47698557115) and publishing [47698557116](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47698557116) passed. Physical iOS and extended gameplay validation are still open.

## Design constraints

- Persistent, seeded living world; facts and consequences arise from actual simulated state.
- Player agency and expression, no classes or mandatory social progression. Reward ingenuity and preparation rather than grind.
- Realistic-adjacent fidelity; immediate dependency failure is intentional. No loaded-memory simulation.
- Unified civilian identity across ordinary services; underground alias identity is independent unless connected by legitimate in-world evidence.
- NPC local model supplies voice, not authoritative facts or decisions. PC inference performance takes precedence over phone coverage. Mobile maximum 25% duty, 20-second minimum rest, two CPU threads; physical thermal behavior unverified.
- All networking, code execution, software and financial mechanisms are simulated. No real targets, native execution or host API access.
- No player-owned businesses or software monetization without explicit approval. Free authored publishing is approved within M23.
- Preserve v4 saves where practical, bounded resources, offline operation and existing architecture. Avoid unnecessary dependencies and refactors.
- Work directly on main per owner direction, inspect current head/CI first, use substantial coherent blocks, focused checks during development and full regression at midpoint and end. Record actual test status and remaining limitations. Do not wait for intermediate player testing unless a material decision depends on it.

## M23 — Programming, Hacking & Evolving Technology

**Owner approved December 6, 2026.** Establish Greyline Script (GLS), a GreyScript-inspired virtual language, as a central feature. Preserve M18 visual programs and use one validated representation and runtime.

| Package | Approved scope |
|---|---|
| M23.01 | Shared terminal/program instruction architecture |
| M23.02 | Standard library namespaces and catalog |
| M23.03 | Explicit execution and permission context |
| M23.04 | Lexer, parser and compiler |
| M23.05 | Core language features |
| M23.06 | Interactive execution |
| M23.07 | Bidirectional visual/text interoperability |
| M23.08 | Integrated code editor |
| M23.09 | Source-level debugging |
| M23.10 | Libraries and imports |
| M23.11 | Expanded virtual system instruction library |
| M23.12 | Computer-independent execution |
| M23.13 | Installable player terminal commands |
| M23.14 | Source and executable formats |
| M23.15 | Software versioning and dependencies |
| M23.16 | Software portability |
| M23.17 | Inspectable working software source |
| M23.18 | Free player software publishing |
| M23.19 | Bounded NPC software adoption |
| M23.20 | Dynamic software versions |
| M23.21 | Simulated vulnerability lifecycle |
| M23.22 | Expanded NPC software development |
| M23.23 | Programming documentation |
| M23.24 | Final integration, balance and regression |

Blocks A .01–03, B .04–07, C .08–10, D .11–13, E .14–16, F .17–19, G .20–22, H .23–24. Full regression after D and H; focused checks between. Work directly on main in coherent blocks.

GLS uses explicit block endings, variables, scalar values, lists/records, arithmetic, logical operators, conditions, loops, functions, exceptions, interactive input, arguments and cancellation. String interpolation is provisional. Compile to the existing validated representation; source locations, readable errors, debugger and lossless behavioral visual/text conversion. Never silently drop unsupported constructs. Preserve custom GUIs and schedules. No native execution, host APIs, classes, multithreading or second runtime.

Standard library namespaces include system, fs, net, session, process, software, math, text, time and ui. Share underlying virtual operations with terminal where practical; retain existing syntax and IDs. Explicit computer, user, working folder and resource context; no special privileges or hidden knowledge. Remote execution must respect live authenticated virtual sessions and per-device capacity. Power, required dependency and connection failures remain immediate where applicable. No real attack tooling.

Provisional extensions .gls, .glib, existing .gex, and visual source extension subject to compatibility. Validated virtual imports, cycle checks, versioned dependencies, computer-specific install/uninstall, protected built-in command names. Portable executables need no original source. Selected open-source utilities must have real working editable source; closed-source and core components need not expose source. Free distribution through existing catalogue, bounded recognized NPC adoption, separate civilian and Relay identities. No paid marketplace or player businesses.

Persistent seeded releases, gradual adoption, fictional version-specific weaknesses, documentation and corrective updates. NPC software uses validated templates, not arbitrary LLM code. LLM remains voice only. Preserve v4 saves, offline operation, desktop priority and mobile protections; no new dependencies or unrelated refactors. M26 adversarial consequences and M27 interactive tutorial remain deferred.

Acceptance: existing M18 programs, behavioral roundtrip, input/debug/cancel, source errors, permission and resource boundaries, libraries, packages, adoption, persistent evolution, v4 saves, offline/mobile baseline, native/browser regression and verified publication.

Status: Block A initial shared identity/context and system/pure namespace foundations implemented; Block B compiler subset underway. Previous c664e42 native regression passed, browser and publish blocked by missing program-context.js in offline manifest; corrected in 9570a16. Compiler subset supports functions, direct call assignment, variables, lists/records, arithmetic, conditionals, loops, errors, print and wait. Canonical visual/text conversion now covers existing M18 statement and expression types, preserving launch inputs and interfaces in explicit project metadata; all three existing sample projects and synthetic cases round-tripped in focused checks. b87af12 regression and publication passed. Interactive input is implemented in the shared runtime and visual Studio, with idle CPU while waiting and deterministic unattended failure. Focused tests passed. Developer Studio text mode, syntax checks, .gls persistence with explicit GUI/inputs metadata, mode switching and source-location display implemented. Existing .gvs preserved. f930e5d regression and publication passed. Nested function expressions, recursive calls and boolean values implemented in the yielding shared interpreter with visual/text roundtrip; focused checks passed. Source-line breakpoints, find/replace and indentation added; bounded .glib imports link functions from Projects, with missing/duplicate/cycle checks, and retain source-file locations. Imports use a flat shared function namespace, compiled snapshots, no library entry point. Terminal package launch/input, remote authenticated execution and actual per-machine resource accounting implemented; remote catalog restricts local-only information. D private per-user command installation, direct invocation, built-in protection, help/completion/uninstall and own simulated financial read views implemented. Syntax highlighting and bounded independent project tabs implemented. A–D midpoint: 79e2bd9 production published, browser stopped at outdated fixed instruction-group count; assertion updated to check catalogue groups and exact membership, with final diagnostic output published before status. Corrected midpoint regression 47734807614 passed. E extends existing .gex with optional min-revision requirements, bounded transitive validation and same-computer launch/live dependency checks. Studio build-with-dependencies and terminal package inspection implemented. Legacy packages remain valid. Focused dependency checks passed. F free civilian publishing, immutable revision history, optional matching canonical GLS source downloads, four actual editable utility examples, and bounded NPC adoption of exact checklist template implemented. G seeded staggered service release/advisory/corrective timeline implemented; start day persisted, public catalogue shows only due events, initial versions unchanged, available upgrades wired to existing admin and owned maintenance. NPC developers now build an actual Task Board revision 2 with review output, update exact prior source/executable only, and publish later revisions; contact adoption updates gradually. H generated offline GLS reference and packaged GUI interactive input added. Intermediate M22 fixture failure (saveDisabled) corrected by isolating persistence. Final integration audit completed with atomic command updates, publication draft preservation, resident release attribution, bounded NPC update slots and evolving catalogue integration for contract feasibility/authorized remediation. Final full regression and production verification pending; physical iOS/thermal and extended playtesting remain open. UI namespace reserved. Focused compiler execution/rejection checks passed against actual interpreter; CI pending.

## M23.5 — Rebranding & Internet Consolidation

**Owner approved December 6, 2026.** M23 final regression passed per owner report at baseline `40d70c1`. Implement M23.5 before M24. Full regression once at the end; use focused checks during implementation. Do not disable or remove regression coverage. No new gameplay mechanics.

### Permanent design principles

- Intuitiveness before cleverness.
- Depth before breadth.
- Function before fluff.
- Satire without sacrificing immersion.

### Approved branding

| Existing | Player-facing replacement |
|---|---|
| Greyline | Bad Connection |
| GreyOS | Prestige OS (POS) |
| Consensus | Statusphere |
| Greyline Script / .gls | Method / .meth |
| Developer Studio / .gvs | MAD Studio / .mad |
| .glib function libraries | .mlib Method libraries |
| .gex executable files | .pex Prestige OS executables |
| NullCoin / NUL | HushCoin / HUSH |
| NullX | HushX |
| Relay | Accomplice |
| GreyOS Packages | Software Depot |
| Greple | WebSeek |
| GreyPages | City Directory |

Exact approved slogans: Bad Connection — It's not who you know. It's who you can access. Prestige OS — A superior computing experience. Statusphere — Be Seen. Other slogans remain unapproved. Keep Web Browser, Mail, The Dispatch, ReByte and CircuitDirect. Cities and banks remain procedurally generated.

Remove OpenPages, LocalPost, TownSquare and Stackline as standalone services. Retain useful Stackline instruction references and example projects in Method/MAD Studio documentation and Software Depot where appropriate; preserve unique meaningful functionality and avoid new filler. Audit simulation hooks, hosting, search, references, NPC activities, correspondence, tutorials, and tests. Owner clarification: old game/save compatibility is not required for M23.5. Remove support for .gls, .gvs, .glib and .gex; use .meth, .mad, .mlib and .pex throughout runtime, examples, NPC-generated files and tests. .mlib and .pex are implementation defaults. Do not spend effort on legacy domain aliases or save migrations solely for old games; do not intentionally erase existing profiles. Preserve offline shell/model behavior. New domains must remain virtual-only.

| Package | Scope |
|---|---|
| M23.5.01 | Game title, tagline and presentation |
| M23.5.02 | Prestige OS branding |
| M23.5.03 | Method language and .meth files |
| M23.5.04 | MAD Studio and .mad files |
| M23.5.05 | Website branding and domain updates |
| M23.5.06 | HushCoin and HushX integration |
| M23.5.07 | Remove four redundant sites |
| M23.5.08 | Redistribute technical documentation |
| M23.5.09 | Simulation cleanup and dependency audit |
| M23.5.10 | Final extension cutover and fresh-game verification |
| M23.5.11 | Documentation, roadmap and AGENTS.md |
| M23.5.12 | Final integration, full regression and publication |

Implementation: entry shell and PWA branding; runtime and extension cutovers; domain changes; four redundant sites removed from active hosting, search, NPC objectives and simulation; programming documentation consolidated; resident-authored Statusphere posts retain optional civilian referrals; revised fixtures for active features; retired modules removed from offline shell. Final integration source audit complete; obsolete source modules deleted. Full regression and publication verification pending on the final integration commit. Preserve historical milestone records as historical records.

## M24 — Emergent Investigations & Opportunities

**Goal:** Make the living world itself a source of unscripted gameplay and meaningful opportunities, including outside accepted contracts.

Owner approved December 6, 2026. Blocks A (.01–.02) and B (.03–.05) precede midpoint regression; C (.06–.08), D (.09–.10) precede final regression. Retain beginner contracts and existing services; no new websites, mandatory social progression or model-authored facts. Use actual client funding for new opportunities, distinguish claims from established observations, allow uncertainty. Notebook optional; no hidden discovery. Initial A/B slice adds stable bounded event IDs, linked actual incident/response observations, Dispatch references and fully funded staged incident reviews using existing contract escrow and local file checks. B2 adds actual financial-event records for business cash recovery and emergency bank recapitalization, public Dispatch detail pages and viewed-report references, either-order evidence collection, duplicate rejection, and bounded fully funded financial reviews. B3 adds optional trusted-client delivery of one retained record, case-linked history, source-hook and escrow lifecycle fixtures, and bounded public report retention. A/B midpoint regression and publication passed at 098ada9. C1 adds independent report submissions via terminal, actual client funding, visited public references, complete or explicitly inconclusive partial settlement, and duplicate/contract conflict prevention. C2 adds optional native Investigator’s Notebook: manual notes, bounded saved entries, visited public reports, and independent report submission with private notes excluded. C3 supports explicit inconclusive contract settlement after a verified internal record, with reduced pay, refunded unused escrow, no full-job progression credit, and recorded outcome. C first playable scope implemented, including all visited public reports rather than a hidden case-eligibility filter, and native/web contract submission parity; runtime fixtures pending. D1 adds bounded civilian trust/reputation effects for independent reports, private causal review receipts, follow-up simulated maintenance for full security reviews, and borrower-funded missed-payment reviews derived from actual delivered notices. No new public personal data or debt manipulation. D2 adds optional private purchased-intelligence review comparing later player-observed service counts, alias-only standing, seller-funded partial rebates and one review per purchase. M24.09 initial scope implemented; pause for Mail design approval. No Mail submission changes or full regression yet; D1/D2 runtime fixtures pending. After midpoint acceptance proceed to C and D.

| Package | Proposed scope |
|---|---|
| M24.01 | Persistent world-event records |
| M24.02 | Evidence and information relationships |
| M24.03 | NPC-generated requests and contracts |
| M24.04 | Multi-stage investigations |
| M24.05 | Information verification and corroboration |
| M24.06 | Player investigation notebook |
| M24.07 | Independent opportunity discovery |
| M24.08 | Dynamic contract outcomes |
| M24.09 | Investigation consequences |
| M24.09a | Mail-first evidence and report submission (after consequences chunk, before final regression) |
| M24.10 | Integration and regression |

Owner direction (December 7, 2026): after the next development chunk (investigation consequences and remaining case families), but before M24 completion/final regression, implement Mail as the primary intuitive investigation evidence/report submission workflow. Use existing simulated correspondence and shared evidence verification/settlement, not a new website or mandatory Notebook. Support ordinary player-authored text files and evidence references/attachments through Mail, with clear in-game submission guidance; verify native Mail and browser webmail behavior. Preserve existing submission alternatives unless the owner later directs removal; Terminal must not be required. Owner approved a shared structured intent registry, subject selector/dynamic fields, free-form comments, immutable virtual attachments, and delayed responses: 1–2 game hours or next business opening. E1 implements the shared Mail engine and evidence snapshot verifier; E2 connects both Mail interfaces through one dynamic schema-driven composer, file attachment picker/snapshot saving, and Notebook-to-Mail draft handoff. E3 adds shared registry templates/validation, dynamic preview, deferred terminal report compatibility, in-game guidance, and timing/snapshot/authorization/UI fixtures. M24.10 source integration fixes complete: pending evidence retention, cross-route deduplication, snapshot-age validation, chronological response processing, client-provided attachments, live preview, bounded file picker and reload/rejection fixtures. Final regression 47867784365 passed M24 and browser checks but failed M18 installed command execution because the new built-in `report` reserved a previously installable name. Corrected by renaming the optional shortcut to `mailreport`; Mail remains primary. Existing M18 regression unchanged; M24 verifies the new shortcut and free `report` name. M24 is complete. Full regression [47873614894](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47873614894) and production publication [47873615098](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47873615098) independently verified successful at `3687aeb` on December 7, 2026. Next: review M25 Property & Infrastructure with the owner before implementation.

Permanent principle: organizational aids are optional; players may use ordinary Notepad/files rather than specialized tools.

Derive cases from actual persistent events, NPC needs, relationships and organization state. Reuse existing contracts, escrow, public/private information boundaries and evidence systems. A relationship between employees of competing firms is not evidence of wrongdoing. An investigation might begin with an actual record discrepancy and discover an innocent explanation; outcomes must reflect corroborated evidence rather than assumed guilt. Avoid invented incriminating facts, automatic private-data disclosure or compulsory social progression.

## M24.5 — Technical Remediation & Gameplay Refinement

See the [dedicated 19-package plan](M24.5-ROADMAP.md) for findings traceability, scope, implementation blocks, acceptance criteria and deferrals. Independent review of e84ce53 found no P0, seven P1, seven P2 and five P3 findings; proceed after targeted correction, no rewrite. Six blocks A–F cover reliability, persistence, narrow state ownership and scheduling, investigation depth, usability and housekeeping, and end-to-end/long-run verification. Full regression at F.19 only, before independent comparative review; formal benchmarks delegated to the consulting team. Final regression and publication passed at 6128f2d; independent review findings led to M24.6, now closed. Standing early-alpha policy: no backward save compatibility or legacy migration requirement; current-schema round trips and fresh profiles required. M24.5/M24.6 acceptance gate satisfied; M25 still requires owner design review.

## M24.6 — Closeout accepted

M24.6 closeout accepted December 7, 2026. Release `9e8ec6800b84cbb410def6fd7190cae26580faaa`: [native and browser regression](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47952177831) and [production build/deploy](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47952177736) all passed. Owner confirmed live Wi-Fi progression and edited text document persisted across save/reload. Remaining measured hourly-tick target and natural shortfall case frequency were not independently rebenchmarked; broader optimization and polish remain deferred. No M24.7. Next: review M25 Property & Infrastructure scope, beginning with income/cost curve; no implementation before owner approval.

## M25 — Property, Infrastructure & Economic Progression

**Owner approved December 7, 2026.** See [M25-ROADMAP.md](M25-ROADMAP.md) for the canonical 32-package plan, economic targets and design constraints. A economic architecture; B coffee shop/garage/benefactor; C property market/leases; D permanent laptop/cloud/recovery; E ownership/mortgages/credit; F independent computers; G utilities/passive income; H integration. Full regression after D and H. Daily bills, weekly lease notices, permanent equipment loss on eviction/foreclosure, recovery via laptop and simulated cloud, actual benefactor ledger, ownership customization, mortgage equity and early payoff. First house target ~12 active hours; starter $100k reference. All values provisional. No player businesses. A foundations implemented: daily rent/internet billing, arrears, cash runway, bank dashboard, ledger diagnostics. B initial coffee shop/garage/benefactor implementation; focused native fixture pending. C initial seeded listings, daily rent, weekly leases/nonrenewal notices and relocation implemented; 34 isolated B/C assertions passed. C/D rental capacity, equipment resale, permanent loss, original laptop, cloud and benefactor recovery implemented. Midpoint native/browser regression 47977362593 passed; E property ownership and credit/mortgage implemented. F independent additional desktops, racks, power controls and owned-property trade-in implemented. G daily metered electricity, provider choices, internet plans, service suspension and electrical upgrades implemented; provisional passive income increased. E/F/G isolated model checks passed 26/24/21 assertions respectively; final native/browser tests and measured progression balance remain H.

## M25.3 / M25.4 — Foundations before expansion

Owner paused manual playtesting on December 8, 2026. Complete logging, Decipher, virtual account management and NPC login behavior, then a visual ScanLAN integrated with the observed topology. Next establish reusable identities, organization/record templates, provenance, and functional nested virtual subnets before adding major new gameplay content. See [M25.3-ROADMAP.md](M25.3-ROADMAP.md) for the active plan and proposed connected-world phase. Test through real vertical slices, not speculative abstractions.

## M26 — Advanced Defense & Adversaries

**Goal:** Make protecting accumulated assets meaningful gameplay that rewards preparation rather than constant attention.

| Package | Proposed scope |
|---|---|
| M26.01 | Expanded NPC adversary decision-making |
| M26.02 | Persistent adversary objectives |
| M26.03 | Improved security monitoring |
| M26.04 | Configurable defensive policies |
| M26.05 | Intrusion alerts and incident history |
| M26.06 | Backup management |
| M26.07 | Disaster recovery |
| M26.08 | Defensive automation |
| M26.09 | Defensive contracts |
| M26.10 | Adversary balancing |
| M26.11 | Integration and regression |

Build on existing rivals, defense controls, virtual software maintenance and M23 programmable tools. Preserve defensible simulated causes, grace periods, cooldowns and bounded consequences. Player-authored monitoring/recovery utilities should be useful. Do not increase attacker population or attack frequency arbitrarily, or punish players without a corresponding simulated weakness. All mechanisms are fictional game state only.

## M27 — Tutorial, UX & Polish

**Goal:** Make Bad Connection approachable to a new player without imposing a single career path. Owner approved December 8, 2026; [M27-ROADMAP.md](M27-ROADMAP.md) is the canonical 24-package, six-block plan. POS Wiki is the offline browser-based documentation hub, including terminal, Method and MAD Studio/Madness help. Original package outline below is historical.

| Package | Proposed scope |
|---|---|
| M27.01 | Complete introductory gameplay sequence |
| M27.02 | Mentor interactions |
| M27.03 | Progressive learning and guidance |
| M27.04 | Terminal documentation |
| M27.05 | In-game programming tutorials |
| M27.06 | Application consistency |
| M27.07 | Notifications and feedback |
| M27.08 | Accessibility |
| M27.09 | Mobile and desktop playtesting |
| M27.10 | Visual and immersion polish |
| M27.11 | Gameplay friction review |
| M27.12 | Final usability regression |

Teach the player how the world works, including discovery, virtual session boundaries, programming and progression. Reuse the established mentor, beginner contracts and technical reference systems. Include actual iPhone keyboard/orientation and desktop verification; preserve the GreyOS aesthetic and optional learning paths.

## M28 — Final Integration & Beta Readiness

**Goal:** Validate the integrated game; avoid turning this milestone into a new feature expansion.

| Package | Proposed scope |
|---|---|
| M28.01 | Comprehensive systems integration audit |
| M28.02 | Extended-duration world simulation |
| M28.03 | Economic stability testing |
| M28.04 | NPC population and relationship stability |
| M28.05 | Progression and difficulty balancing |
| M28.06 | Current-schema save recovery; reassess compatibility policy before beta |
| M28.07 | Storage consumption testing |
| M28.08 | Desktop performance validation |
| M28.09 | Mobile performance validation |
| M28.10 | Offline installation and updates |
| M28.11 | End-to-end gameplay testing |
| M28.12 | Beta release preparation |

Validate multiple seeds and long-duration runs, distinguish direct economic stepping from full gameplay, verify save/export/import/recovery and offline installation. Check actual device thermal behavior and desktop throughput rather than relying on cooldown calculations alone. Identify blocking defects and documented known limitations before beta; regression success alone is not full playtest acceptance.

## How the milestones reinforce one another

Discover opportunities (M24) -> develop tools (M23) -> complete objectives -> earn resources -> expand infrastructure (M25) -> protect assets (M26) -> pursue further opportunities in a changing world. M27 makes the loop learnable; M28 validates it.

| Milestone | Relative complexity | Gameplay impact |
|---|---|---|
| M23 | Very high | Very high |
| M24 | High | Very high |
| M25 | Moderate–high | High |
| M26 | High | High |
| M27 | Moderate | High |
| M28 | High testing effort | Essential |

## Next handoff

M25.2 verified at 42f1b10; regression 48085671299 and production 48085671545 passed. Read AGENTS.md and M25.3-ROADMAP.md; owner paused manual playtesting, M25.3 A–E implemented; F browser and new native fixtures passed; older M17 fixture corrected, combined regression pending. M25.4 approved; Block A identity and private employment facts implemented, then B–F before M26. Actual 12-hour economic progression and optional credit challenge manual validation remain pending. No M24.7. Historical milestone instructions do not supersede active plan.

Current M25.4 handoff: Verified combined M25.3/M25.4 A baseline 57b3081b35d821733c1f3a5e3afc96e0c144a341: regression 48146548752 completed successfully; owner confirmed. No separate production result available from the queried push. B–D and first E education consumer implemented; see M25.3-ROADMAP.md for exact scope, tests and remaining work. No M26 until E/F closeout.

M25.4 E/F checkpoint: Verified M25.4 B–D and initial E baseline `3976d23f0f873f3197a106e3cb0c6813a04f7084`: native/browser regression 48154484323 completed successfully, owner confirmed. M25.4 E closeout implementation: actual retained NPC incident reports and admin responses now produce civic registry claims, bounded delayed evidence review, unattributed/insufficient-evidence closure and explicit internal correction; claims never identify an anonymous NPC or invent guilt. Pilot shares the existing protected credit registry server rather than adding a new police department. Credit member file retains original text format and score behavior, with validated root edits, opening/adoption provenance, real credit payment/review updates and actual mortgage decision source/version. Existing NPC credit table remains derived projection, ledger unchanged. Wage changes and closure/merger employment facts feed institutional records; at most 256 archived records survive institutional shutdown without restoring network access. See CONNECTED-SYSTEMS.md for the revised testing levels. Final milestone regression and production verification pending; named civic adjudication, separate police staffing and dispute UI are future scope, not silently counted complete.

## Current handoff
M25.4 development accepted December 8, 2026. Tested baseline `15f819872356e5b6bd7819bb9bf2b09e1a5c9338`, regression 48160312701: all eight jobs passed (36 standard native suites, browser, full scenarios and five 120-day seeds). Standard job ~1m56s, full parallel elapsed ~5m14s versus previous sequential native tests ~25m15s. Production publication requested separately; do not claim verified until observed. Separate police staffing, named NPC adjudication, player-facing dispute UI and old random grade migration remain deferred. Owner authorized M26 immediately; no manual gate.

M26 checkpoint: M26 A/B initial implementation: single persistent rival objective, seeded existing target-selection bias, motivation label, expiry/reconsideration/actual outcome, 12-entry history, no increase to six-rival population, activity chances, cooldowns or active-play windows. Defense audit excludes powered-off or non-operational exposed services and unavailable gateway. Per-device LAN-slot policy inherit/observe/contain uses existing monitoring and containment. Observed-only timeline (120 entries) captures detected recon/intrusion, resolved outcomes and discovered compromise; no actor identity or unseen stages. Network & Security UI exposes policy and incident history. Focused retrieved-source fixture 23 assertions passed; six files parsed and new module included in offline manifest. Real Game A/B fixture added; standard native/browser integration pending. No full endurance at this checkpoint. Next C backup/recovery/automation, D incident-driven contracts and balance, E full release.

M26 C checkpoint: M26 A/B verified at `2b344f98c32fb8e23af4f449c10b3d36f0de0fba`: standard native/browser regression 48170845385 passed. M25.4 publication 48169896581 at b54e040 passed. C (M26.06–08) implemented: versioned owned-home-file snapshots (4 per device, 12 total, 64,000 serialized characters per snapshot, 512,000 total archive, identical content deduplicated); stable persisted machine identity independent of reused LAN slot; legacy single backup adopted on first access, original primary adapter compatible. Recovery selects entire home or specific relative path, missing-only with explicit separate recovery folder for earlier/conflicting copies or cross-device recovery; no overwrite, privileged files, credentials or world/ledger state. Secondary owned devices require live private-network attachment and power. Local archive retained after ordinary equipment sale, cleared on liquidation; existing cloud policy unchanged. Optional daily active-workstation backup via existing defenseStep, no repeated catch-up; existing program schedules can use backupCreate and new backupDevice/backupVersions with existing execution-context checks, no unattended restore. Network & Security version/device/file selectors added. Focused retrieved-source fixtures 38 initial and 9 follow-up assertions passed, 10 changed files parsed and new module in offline manifest. Real Game fixture tests/m26-c.mjs added, standard native/browser checkpoint pending; no endurance until E. Next D incident-driven defensive contracts and balancing.

M26 D/E checkpoint: M26 C verified at `11d0d75154e56165df3e1f5f38dc5c3752a5d412`: standard native/browser regression 48173145073 passed. D (M26.09–10) implemented: actual retained NPC incident + documented administrator response + still-outdated operational public service with known fictional issue can generate an incident follow-up audit, prioritizing existing ordinary advanced offer slot (no extra population or contract slot), fully escrow-funded by current organization's operating account. $250–800 base reward, existing negotiation, one offer per case, five-day offer/two-day work window, no overlap with other jobs on same network when offered; incident pinned while active/open, independent review deferred during assigned follow-up. Requires fresh actual manual virtual service observation after acceptance, including sequence floor for same-minute observation, then existing authorized update and one payout. Revalidate organization/admin/funding/forward/operational state/service version; changed conditions cancel and refund via existing lifecycle. Private event and history retain observation ID and from/to versions, no attribution or invented evidence. Balancing retains six rivals, existing cadence, grace/cooldowns, consequences and response timers; persistent objective multiplier cannot raise the player's absolute target weight above its pre-M26 value; primary policy clears on device switch and all policies on liquidation. Focused retrieved-source fixture passed 22 assertions using narrow ledger/software stubs; 9 changed-file source syntax checks passed, offline manifest registered. Real Game D fixture added (actual NPC incident, command observation, ledger settlement, cancellation and save roundtrip). D is last feature block; combine D integration with E full parallel endurance/native/browser checkpoint. No separate production verification yet for M26; publish only after successful checkpoint. Manual balancing remains future playtest work; no arbitrary increases to threat rates.

## M26 closeout
M26 development complete, verified December 8, 2026 at `175793bf39bb16e8f18b34a70c068592cad5fd1c`. Final regression 48175889179: all eight jobs passed (39 native suites, browser, full-duration scenarios and five 120-day seeded worlds). A–D complete; E regression complete, production publication pending separate verification. Retain existing six rivals, cooldowns, bounded local backup and fully funded incident-follow-up contracts. Manual balance and physical-device usability remain future validation, not regression claims. M27 Tutorial, UX & Polish is next; await owner scope/direction before feature implementation.


## M27 active handoff
Owner approved M27 December 8, 2026. M26 production 48177428455 passed at e091c2408133e211643c08c4072019c220308ea7. Block A source implemented including optional graphical Start guidance. Initial Block B POS Wiki local browser routing, default desktop shortcut, generated references and native fixture committed. Replacement regression pending after skip-state and old six-pin fixture failures; mentor/contextual integration remains. See M27-ROADMAP.md. Standard checkpoints after B and D; full endurance after F.


M27 active update: A verified at 64d9a59c (48213252181 passed). B source complete at ebdaaad5, standard native/browser checkpoint 48214004051 pending. Next C programming curriculum, editable examples and error explanations. See M27-ROADMAP.md.


M27 active update: B verified at ebdaaad5 (48214004051 passed, owner confirmed). C and D source complete at 3f02e59b, combined standard checkpoint 48215236507 pending. Next E accessibility, desktop/mobile and visual polish after successful checkpoint. See M27-ROADMAP.md.


M27 active update: A–D verified (C/D 48215236507 passed); E/F implemented. Final candidate 6040788e, full endurance 48216389865 and production 48216389932 pending. Do not mark accepted until verified; manual iPhone and extended playtest remain. Next M28 scope review after M27 closeout.


## M27 closeout — December 8, 2026
All 24 packages complete; full regression 48216389865 passed all eight jobs at 6040788e9425e2a42bcd346cdec8987097c5011b. Production 48216389932 passed build and deploy. Earlier active updates above are historical. M28 final integration and beta readiness is next, pending owner scope approval. Manual iPhone, extended human playtesting, balance and independent review remain.


## M28 first playtest batch
Owner approved PT-001–007 December 9, 2026; implemented, combined standard regression 48339859529 and production 48339250349 pending (initial outdated ScanLAN fixtures corrected). See M28-PLAYTEST.md. M27 remains the verified baseline until M28 corrections pass. Further natural playtesting, formal independent review, broad validation and final endurance remain.

M28 PT-001–007 verified, native/browser 48339859529 and production 48339250349 passed. Owner-approved inter-playtest polish M28.1: see [M28.1-ROADMAP.md](M28.1-ROADMAP.md) for scope and skips.

M28.1 A desktop/browser polish and B optional NPC writing retention verified: combined standard 48395754656 passed at 60e67f88; production 48395738414 pending. Read M28.1-ROADMAP.md for remaining approved B/C and exclusions.

M28.1 production 48395738414 passed. Owner approved [M28.2 additional polish](M28.2-ROADMAP.md), including 56 kbps starter-house wired gameplay change and sound tray. Remaining M28.1 work carried forward.

M28.2 first E checkpoint implemented: Mail toast and sound tray with startup/mail/warning effects. Regression 48407977687 and deployment 48407865777 pending; other approved work including starter-house network change remains.

Owner clarified C8: both starter rental garage and owned Starter House have included 56 kbps wired internet. Garage faster access is via nearby fictional Wi-Fi; owners can purchase faster personal plans. Sound checkpoint native regression failed, browser and production passed; undefined notice flag corrected at bb4d9828, replacement verification pending.

M28.2 executable-backed command/benefactor lesson/56k connectivity implemented. Native 48428742474 passed dedicated integration and broad checks; browser save-cleanup timeout, replacement combined 48429259425 and production 48429241474 pending. Sound correction 48409717820 and 48409717949 verified. Read M28.2-ROADMAP.md for implementation details and remaining scope.
