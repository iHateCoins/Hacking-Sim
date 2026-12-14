# Bad Connection

**Active — [M44 alpha freeze and hands-on review](M44-REVIEW.md)** · Game build `b9ff359` passed [full regression](https://github.com/iHateCoins/Hacking-Sim/actions/runs/49185964251) and [production](https://github.com/iHateCoins/Hacking-Sim/actions/runs/49185964226) with 404 browser checks, offline saves, scenarios and five 120-day endurance runs. See [M43 results](ROADMAP.md#m43-financing-and-recovery-results). Human opening, desktop and physical phone checks remain open. After M44 review, compare PC engines, frameworks and web shells with the owner. No runtime selection, permanent fork or beta release yet.

Sign in at your bank and open **Loans** to compare properties before buying. The estimate includes the down payment, unpaid bills, your credit score and the first midnight payment. Open **How your score changes** to see the latest review. Completed contracts and paid practice assignments each earn two points. A day with Planner Shop sales earns two more. Work is capped at eight points per day, with another point for keeping housing and services current.

The starter house offers a 120-day mortgage at $684 per day or a 600-day mortgage at $151 per day. Compare total costs before applying at Prestige Rentals. If you fall behind, Loans shows the overdue amount and deadline. Partial payments reduce the amount owed without extending the deadline.

The browser tab count opens a searchable list of open tabs, recently closed tabs and the current tab’s history. Reopening resolves addresses with the current session. Up to eight closed tabs stay in memory. Ctrl-click or Command-click a page link to open a new tab. In Files, use the arrow keys to browse, F2 to rename and Escape to cancel. Creation, rename, copy, move and upload fields stay inside the window.

*It's not who you know. It's who you can access.*

A single-player hacking sim in the spirit of Grey Hack. Runs in the browser; the normal game shell can be served directly. V15 adds optional, entirely local NPC writing via a verified model pack.

## Try the city and terminal update

A new profile starts with a packing list and budget in Documents, recent sites and an earlier reply from Prestige Rentals. Existing saves keep their own files. Rent a garage to receive a payment record, then click the desktop clock to see bills and lease dates. Select a date entry to open Living & Network.

For civilian work, choose Start → Getting started → Open private inquiries after moving into a garage. Your landlord offers $18 to reconcile the advance before the next charge. Accept to receive two records in Mail. Compare them and file at City Directory. You can also type `inquiries`, `inquiries accept ID`, `inquiries ID` and `inquiries file ID REF DAYS` in Terminal. Replace the capitals with values from your case. For employment deposits use `inquiries file ID REF new NET` or substitute `assistance` for `new`. Add the signed difference for a returning client. The invitation in Mail remains available if you want Accomplice contracts.

**Following an inquiry in Mail** — Select **Open in Mail** on a private inquiry to see its incoming and sent messages together. Use **Has attachments** to find the authorized records and **Preview** to compare the text without saving a copy. **Open inquiry** returns to the existing report tab when available. In the inbox, open a linked message and select **Case mail** to see the rest of the exchange. Use arrow keys to move between messages, Enter to read one and Escape to return to the list.

For employment leads, type `inquiries leads` or open City Directory → Employment Desk. Use `inquiries refer ID DOMAIN` to send one public vacancy. The resident replies after the hiring round. An introduction is unpaid. A successful hire can bring a paid comparison when the first paycheck posts.

After helping a resident find work and checking their first paycheck, look for an invitation in Mail or use `inquiries contacts`. If you want the resident to pass along your business email, use `inquiries checkin ID` within seven days. Check Mail the next day. The contact may have moved on or the employer may already have a provider.

Open the paid case in City Directory → Private inquiries, or use `inquiries brief ID` to inspect an employer’s request. Submit with `inquiries brief ID REF COUNT`. A ratings brief asks for the first lowest-rated entry and the number at two stars or less. A staffing brief asks for the first addition in the newer listing and the total additions. Match staff by reference, since two residents can have the same name. Check `coverage offers` after payment for any direct invitation.

For police work, run `inquiries docket`, then filter `inquiries archive` with `| grep WORD`. Use `inquiries read REF` to read the article and `inquiries police` to review it offline. File with `inquiries cite DOCKET REF MINUTES unattributed`. Use `none` if there is no response. Append `dispatch` only if you want the public chronology printed anonymously in the next edition. Check Mail and `news 1` after 5 a.m.

### Try a Method filter

In MAD Studio, open lesson 14, Police desk digest. Run the sample and choose Build app. You can also open the editable lesson through POS Wiki. Then run these commands in Terminal.

```text
commands install deskbrief ~/Applications/DeskBrief.pex
inquiries docket | deskbrief | sort > ~/digest
cat ~/digest
```

The digest lists open requests grouped by whether a response was recorded. An empty docket produces an empty digest. The filter reads the current English docket format and leaves filing to you.

Change the TIMED label in the [source](examples/DeskBrief.meth), choose Rebuild app, then run `commands update deskbrief ~/Applications/DeskBrief.pex`. Run the filter again to compare against your saved digest.

### Keep a client through an outage

On a wired monitoring agreement, run `coverage` to find the client domain. Use `coverage save DOMAIN` while its review page is available. If the page is offline at delivery, you have until midnight to retry with `coverage retry DOMAIN` for full payment or use `coverage send DOMAIN` for half payment. A saved summary expires after 24 in-game hours. Both options also appear at City Directory → Review desk.

### Follow a resident

After a job application gets a reply, follow the resident link from the Employment Desk. City Directory lists their current employer. Some Statusphere members announce a move and keep their three most recent announcements under Work updates. These remain dated even after someone changes jobs again.

### More to explore

Open City Directory → Businesses → Follow. The Following page and `bulletin following` show up to 30 published updates from the past seven days. A completed tool purchase from a local tech business also unlocks a public review. Each rating contributes once to customer satisfaction, which feeds the daily reputation update.

Run these one at a time in your desktop Terminal. The first shortcut looks for rent payments. The second report uses an active internet connection.

```sh
alias rent="receipts | grep -i rent"
rent > ~/rent.txt
cat ~/rent.txt | wc -l
bulletin following > ~/city.txt
agenda
```

Open the reports in Files. After another day, run `bulletin following > ~/today.txt` and `diff ~/city.txt ~/today.txt`. Type `pipes` or browse the Terminal reference in POS Wiki for details. Use new filenames if you want to keep earlier reports. The `>` operator replaces existing text and `>>` appends.

### Edit and filter a report

Try these in your own Terminal. Choose unused filenames to keep earlier reports.

```sh
export DIR="$HOME"
edit "$DIR/stock.txt"
```

Enter two lines, `oats,5` and `coffee,2`. Press Ctrl+S and Escape, or use Save and Close. If another window changed your file, Save a copy lets you continue in a fresh file.

```sh
cat "$DIR/stock.txt" | cut -d , -f 1 | sort | nl > "$DIR/list.txt"
edit "$DIR/list.txt"
```

The list should show coffee first and oats second. Variables belong to this terminal and user. Use `env` to check them and `unset DIR` to remove one. Single quotes preserve literal dollar signs.

### Watch a Method run

Open `top -w` in a second Terminal while a local Method program runs. Pause or resume it there. Press Q to return to the prompt. Use `programs` to find the run ID. If run 3 finished successfully, `output 3 | sort > ~/results.txt` saves a sorted copy while its result is still available. The runtime retains the last eight finished runs in memory. Save reports before signing out.

### Grow a private practice

After you settle a private inquiry, a satisfied client can pass your name to a contact who needs a deposit review. Watch Mail and **City Directory → Private inquiries** for a referral. The quoted fee follows your current ad or, without one, the previous client's fee. You have three days to accept. The referrer stays private.

Open **Private inquiries → Staffing and payroll** to hire a resident for one to five leads at $8 each. Starting the next day, the assistant researches openings for clients who asked for help. The practice forwards a match from your Mail account. A single delivery uses one authorization, even if the position later fills. The assistant receives no financial records. You can still send leads yourself.

Idle days cost nothing. An underfunded contract waits for money in checking. End the contract to prevent further charges. Run `payroll` to see the latest 30 payments or `payroll | grep PI-103` to find a specific case. The assistant works on call and may also hold a regular job.

### Compete for monitoring work

City Directory → Monitoring marks competing proposals and names the provider. Sign before the displayed decision date to secure a contested client. Follow a business to receive in-game Mail about proposals, awards, first delivery and completion. A provider's Directory profile lists current and recent work.

If you wait, the resident can receive a seven-day agreement. Their first report is due the following day. The client pays for delivered reports only. Two consecutive provider-side misses can end a rival agreement early. Check for a new offer while the client still qualifies. Your signed agreements retain their existing terms.

- `coverage rivals` lists bids, term end dates or deadlines, and report progress.
- `coverage rivals | grep bid` narrows the list to pending decisions.
- `bulletin following | grep Monitoring` shows recent updates from businesses you follow.

### Compare housing and take monitoring contracts

Open **City Directory → Monitoring** after customers have started publishing reviews. Visit a business's reviews from its offer. A seven-day agreement sends the owner a daily in-game Mail summary of the last seven days of public ratings. It contains the count, average and number of low scores. Payment comes from that business on delivery, beginning the next day. The rate stays fixed until the agreement ends.

The Review Desk requires 25 Mbps of wired service per client, capped at eight. The garage and starter house included line do not qualify. A 25 Mbps studio supports one, a 50 Mbps apartment two, and 100 Mbps service four. Prestige Rentals estimates potential fees at current offers, rent and outstanding move-in costs. Higher rent can exceed the income from monitoring.

Use **Make first** to decide which clients keep service after a downgrade. Missed deliveries are unpaid and the term still runs. Restoring service resumes delivery without back pay. Review totals under **Practice books**. In Terminal try `coverage`, `coverage offers | sort` or `books | grep Monitoring`.

### Manage deadlines and check the books

In **Staffing and payroll**, you can also hire a part-time case coordinator. The practice reserves $21 from checking. Starting the next day the coordinator earns $3 per day for seven days, even when the desk is quiet. The two staff roles can run together with different residents.

On a paid shift you can carry three active private reviews. Mail lists deadlines for open cases in order. The coordinator sees no financial extracts. When the term ends the limit returns to two, and you can finish any work you already accepted. End early to return unused funds to checking. Terms do not renew automatically.

**Private inquiries → Practice books** shows the last seven calendar days, recorded totals and money still reserved. Fees include private reviews, police citations and review monitoring. Net is fees less wages earned by both staff roles. The reserve and refunds move cash without changing net earnings. The statement excludes personal spending and Planner Shop sales. Select a date and an entry type to narrow the journal. The summary always covers the same seven days. Select a linked fee to reopen the inquiry, then select the transfer number on the case to return to that payment. Links stay available while both records are retained. Older entries without a case reference remain in the journal until they age out.

- `books` lists up to 40 recent entries and totals.
- `books week` shows daily fees, wages and net earnings.
- `books | grep wages` filters the journal. Use `payroll` for the people paid.

### Help a client find work

Search **City Directory → Openings** by employer, domain or role. Select **Compare** on two listings to see their roles and links to public staff and customer reviews. You can change the search between selections and use Back to revisit the comparison. Closed listings drop out when the page reloads. Comparing employers leaves the decision to send a lead with you.

On an employer’s Team page, choose a role to narrow the list. Staff names and customer ratings have references you can match against dated copies in a brief. Use the copies for the requested dates if the live listing has changed.

In Terminal, try `openings nurse` or `openings | grep nurse`. The desk lists employers with positive cash and fewer staff than their current target. The roles describe work at each employer. Listings can change at the next hiring round.

After a successful deposit investigation, a client still looking for work may ask for a lead in Mail. Open their paid case in **Private inquiries** within seven days. Compare employers, then send one matching lead. Your client gets the employer name and website. Their financial records stay private. Check Mail after the next hiring round. If a position closes, you can try again while the request is open.

A client you helped place can return once their first pay arrives. Accept the new case to get both records. Report the new payment reference, source and take-home amount. Subtract the previous net assistance payment from the new net paycheck and include a minus sign for a decrease. This pays the same fee as the original case.

### Publish a business page

Open **City Directory → Classifieds → Create business page**. Pick a permanent address, choose Grove, Press or Dusk, and write an introduction. The preview updates as you type. Add a short public notice and feature the shop, investigation practice, both or neither. Publish to appear in Businesses, City Directory search and WebSeek.

Open your published page and choose **Share on Statusphere** to write a post. Residents with matching goals can follow a link in the first 40 public posts for up to three days. They still decide whether to buy. In the editor, compare visits, Statusphere referrals, sales and investigation requests. Each publication starts fresh counters. Use `sales | grep statusphere` for recent payments from that route.

Taking the page offline removes its search result and disables shared links. The address stays yours. Your shop listings, active investigation ad, accepted work and customers’ copies remain independent. To stop taking new orders, withdraw the individual listings too.

### Open a shop or advertise a practice

Open **City Directory → Classifieds**. Choose **Sell a checklist** to publish a three-step plan for saving, paying down debt, finding work or preparing for promotion. Set a whole-dollar price from $1 to $20. Residents can discover it through WebSeek or City Directory while pursuing a matching goal. Each buyer keeps a desktop copy that Personal Planner can use even after you withdraw the listing. Run `sales` on your own terminal for the latest 30 payments.

Choose **Advertise your services** to name an investigative practice and quote $20–$60 per deposit review. The default fee is $36. The highest rate requires a resident who already trusts you. Check the ad for views and requests. A resident who can afford the fee may contact you through Mail. Open **Private inquiries** within three game days to accept a direct request and receive the authorized records. The quoted fee stays fixed if you edit or withdraw the ad. Public reviews still pay $36 and require no ad.

### Take an investigation through City Directory

These civilian contracts require full internet access. They run independently of Accomplice. Availability depends on what happens in your city.

**Private inquiries** at `citydirectory.net/inquiries` offer $36 to document a deposit following an employment change. Accept to receive two client-authorized extracts in Mail. Open either copy in the case, match the first credit after separation to a sender, then report the posting reference, source and amount after that posting’s tax. You have three game days from acceptance. Use `inquiries` in your desktop Terminal to find your case ID. For example, `inquiries PI-77 | sort` lists the records if PI-77 is active.

**Police evidence** at `citydirectory.net/police` offers $55 to document an incident timeline. Follow the Dispatch archive link and open the article matching the reported place and time. Return to the desk with its event reference. Compare the displayed times across calendar dates. Use `none` if there is no administrative response. Report only what the records support. `inquiries police` lists incident reports you have read. Filing attaches a citation to the closed civic record and leaves its original finding intact.

### Reopen a shop’s checkout

After the daily shopping round, look in **City Directory → Work orders** at `citydirectory.net/work`. A busy retailer can pause checkout when its register exports a duplicate order slip. Residents who can afford another seller may switch shops. The order lists the businesses that actually received those purchases. Following the retailer also puts its checkout notices on your bulletin.

Use the Directory form or type `tickets` on a desktop with full internet access. If your open order is Q1, inspect its batch with the following command.

```sh
tickets Q1 | sort | uniq -c
```

The first column is the number of copies. Find the reference with a count of two and add the dollar amounts once per distinct reference. Two different orders can have the same amount. Enter the repeated reference and corrected total in the form, or use `reconcile <order ID> <reference> <total>` with your actual values.

A correct submission reopens checkout immediately and transfers $24 from the shop to checking. The shop keeps the expanded batch setting for 14 game days. If you leave it alone, staff reopen at the posted deadline with a seven-day fix. The next settled individual purchase confirms that orders are moving again. The Directory keeps the latest six cases.

### Turn a repair into a client relationship

After a successful checkout repair, check Mail and **City Directory → Work orders → Private requests**. If the owner stays in place and four more individual sales clear within five game days, the owner can offer a $12 batch check. Submit the largest dollar amount and the sum of all four sales within three days. Equal amounts still represent separate sales.

You can also use `tickets` in Terminal. For example, if `tickets Q1A` lists $42, $60, $42 and $42, enter `reconcile Q1A 60 186`. Use your actual ID and amounts. This extends the original shop’s protection from 14 to 21 days after the repair.

After payment, open the completed private request within three days. If another retailer picked up diverted purchases, choose one eligible shop and select **Request introduction**. The original client shares your in-game civilian address with that owner. If four new sales clear, you can earn $18 checking the new shop’s batch. That shop receives seven days of preventive cover. Each repair allows one introduction.

A resident who had a good experience at a substitute shop can return there more often. Check the original order for a Statusphere discussion when a shopper posts about switching stores.

### Try a filter from Software Depot

With full internet access, visit `softwaredepot.net/community` in the Prestige OS browser or open **Software Center → Community**. Choose a short command name and click **Install filter**. In a fresh city you can also use the desktop Terminal.

```sh
commands depot
commands get tidy tidy
commands get swap swap
echo coffee | tidy | swap find=coffee with=tea
```

The result is `tea`. The first argument after `get` is your command name and the second is the release ID. Tidy trims rows and removes empty ones. Swap replaces text. Both remain available after disconnecting. Download source to explore their Method projects in MAD Studio.

To publish, build an app and select its executable in Software Center → Community. Add a description, choose whether to include a ready-to-edit project and confirm publication. Compiled programs can still be inspected. Releases are immutable and belong to the current save. A new revision leaves existing installations unchanged. Run `commands depot` to find the new release ID and `commands upgrade mytool player-utility-2` if that ID corresponds to the newer release of your installed tool. Upgrades check the current published copy, author, title and revision. Standalone applications remain available as downloads.

### Build a Terminal filter in MAD Studio

In POS Wiki, open Method lesson 13. Open the editable example in MAD Studio and choose **Build app**. In your desktop Terminal, enter these commands.

```sh
commands install taglines ~/Applications/TagLines.pex
commands filters
echo coffee | taglines prefix=order- | sort
alias report="receipts | head -n 5 | taglines"
report > ~/report.txt
```

The first pipeline prints `order-COFFEE`. The shortcut reads the current receipts each time. Try replacing `text.upper` with `text.lower` in Studio, choose **Rebuild app**, then run `commands update taglines ~/Applications/TagLines.pex`. Rerun the coffee example to see the change. A shortcut that needs a missing or incompatible filter stays inactive until the filter is available again. Use `unalias report` to remove it.

For a Terminal-only project, use `edit ~/upper.meth`, type `print(text.upper(stdin))`, save and close the editor. Run `commands build Upper ~/upper.meth`, then `commands install upper ~/Applications/Upper.pex`. Plain source with no declared inputs gets a text input called `stdin`. Use `commands source upper` to inspect the reconstructed program or `commands source upper ~/copy.meth` to save a new copy. Original comments and formatting may differ.

Start a pipeline with a native text command. Each Method filter receives the previous stage’s finished text, up to 4,096 characters, and can print up to 100 times within the usual Method limits. Filters run on the active desktop and consume CPU and RAM. Use Ctrl+C to cancel. Programs with windows, prompts, waits or system instructions run separately.

Try `export PROMPT=compact` on a narrow screen or `export PROMPT=clock` to include city time. Use `unset PROMPT` to restore the original prompt. Each window keeps its own setting for the session. Remote and privileged prompts retain their full identity.

## Previous development checkpoints

**Current tested and published baseline: M27 complete.** Verified December 8, 2026 at `6040788e9425e2a42bcd346cdec8987097c5011b`. All 24 packages implemented; final regression 48216389865 passed all eight jobs, including native, browser, scenarios and long-duration seeded simulations. Production 48216389932 passed build and deployment. Includes optional onboarding, offline POS Wiki, twelve editable Method lessons, notice center, presentation/accessibility settings and usability polish. Physical iPhone testing, extended human playtesting, progression balance and independent review remain manual validation.

**Earlier M28 checkpoint — Final Integration & Beta Readiness.** First seven owner playtest corrections verified; [batch details and verification](M28-PLAYTEST.md). Combined regression 48339859529 and publication 48339250349 passed. [M28.1 approved polish](M28.1-ROADMAP.md): desktop/browser and optional NPC writing retention verified by standard regression 48395754656; production 48395738414 passed. Remaining B/C approved; [M28.2 additional approved polish](M28.2-ROADMAP.md): first Mail toast/sound tray checkpoint implemented; sound correction verified 48409717820 and production 48409717949. Executable-backed commands, benefactor installation lesson and 56 kbps starter garage/house implemented; owner upgrades available. Combined candidate regression 48429259425 and production 48429241474 pending verification. See [M27 closeout](M27-ROADMAP.md), [ROADMAP.md](ROADMAP.md), [M26 roadmap](M26-ROADMAP.md), [connected systems guide](CONNECTED-SYSTEMS.md) and [AGENTS.md](AGENTS.md). Earlier milestone notes are historical.

## Play on GitHub Pages

1. Set Settings → Pages → Build and deployment → Source to **GitHub Actions** for the production repository.
2. Publish from `main` using the **Publish Greyline production** workflow. It builds the static site with the pinned, verified local model assets; it does not put the large model binaries in Git.
3. Open `https://<you>.github.io/<repo>/`. Reload once after the offline shell is installed, then use the login-screen model installer. The game can be played without the model. Early alpha intentionally does not guarantee old-save compatibility; start a fresh profile for testing. Existing profile records are not intentionally deleted.

See [V15 integration notes](research/llm/V15.md) for local builds, model licensing, isolated preview saves, and release validation.

To run locally, serve the folder (ES modules don't load from `file://`):

```
python3 -m http.server 8000
```

## Current identity

Prestige OS — A superior computing experience. Statusphere — Be Seen. WebSeek, City Directory, Software Depot, HushCoin (HUSH), HushX and Accomplice. Method source `.meth`, MAD Studio projects `.mad`, Method libraries `.mlib`, Prestige executables `.pex`. OpenPages, LocalPost, TownSquare and Stackline are retired; useful programming references are in MAD Studio and Software Depot. Historical sections below may mention retired names, domains and extensions.

## How it plays

- A seeded internet of ~36 networks (homes, businesses, universities, banks). Each has a router and a LAN of machines with real-ish filesystems, users and services.
- `nmap` shows open ports. Each forwards to a LAN machine.
- `scan` finds memory holes in a service library. Holes belong to a library *version*, so what you learn carries over to every machine running it (`exploits` lists your notes).
- `exploit` fires one: root/user/guest shell or read-only file access. Some holes need conditions (registered users, an active user, port forwards).
- From inside, `arp` and pivot to LAN machines; `scan local` to escalate through the box's own libraries.
- `decipher` cracks `/etc/passwd` hashes. `get` pulls files home.
- Logs record your IP. Admins may review them after you leave → heat. Security 3+ networks trace you live. Heat 10 disconnects remote sessions. Documented incidents can trigger a recoverable civic case review, not instant game over.
- Contracts (`jobs`) pay money; spend it in the `shop` on better tools.
- A desktop with icons and windows: Terminal, Files, Notepad (edit files you have write access to), Mail, Contracts, Shop, Exploit DB and a **Network Map** (the `map` command or its icon) that draws the current save's whole society — people, homes and organizations and how they link. Drag windows by the title bar, resize from the corner, double-click to maximize. On phones each window fills the screen and the taskbar switches between them.
- **Your rig has upgradeable hardware** (`rig`, or the Hardware app): CPU speeds up scan/exploit, GPU speeds up password cracking, Network speeds up nmap and transfers, and RAM sets how many terminal windows you can run at once.
- **Multiple terminals**: open more with the taskbar `+` button or the Terminal icon (up to your RAM limit). Each window is an independent shell with its own connection chain and its own trace meter, so you can hold several hacks at once.
- Files and Notepad follow your terminal: when you're in a remote shell, they browse that machine with that user's permissions.

## The world is a simulation

A new game builds a town before it builds a single machine (`js/sim.js`):

1. **Organizations** — banks, a school, clinics, law firms, logistics, shops, etc. Each has a security level and a set of roles to fill.
2. **People** — 400–600 residents, each with an age and a security *habit* (careless -> paranoid) that sets how strong their passwords are and whether they reuse them or leave them in a text file.
3. **Households** — people grouped into homes, sharing a surname and a network.
4. **Jobs** — residents are hired into the organizations' roles. A network's admin is a real employee who works there.
5. **Accounts** — everyone gets an email address at a provider and a bank account at one of the generated banks; balances follow their salary.
6. **Relationships** — family, coworkers and a few friendships become each person's contacts and their email history.

Only then does `js/netgen.js` build the internet *from* that model. A workstation belongs to an employee and holds that employee's files; the bank's server lists the accounts of people who actually bank there; a home PC's login password is that resident's real password. Because careless people reuse passwords, cracking someone's home PC can unlock their work login or email.

Contracts emerge from the simulation's real structure — a corporate rivalry between two firms in the same trade, a resident in debt to a real bank, or a grudge between two people who actually know each other. The client is a real person, the target's machine holds the real data, and the motive matches; espionage and debt jobs pay more and point at the bigger systems. Everything is keyed by internal id (`p#`, `o#`, `h#`) and rebuilds identically from the seed, ready for later systems (web browser, bank sites and the civic case system) to read the same data. World size lives in one table (`WORLD_SIZE` in `js/data.js`).

## A living world (in progress)

The town now runs on a clock and keeps turning while you play.

- **In-game clock** (`time`, shown in the status bar): one in-game minute per real second, so a day is 24 real minutes.
- **Economy**: each in-game day, residents earn their salary, pay for living costs and their wealth drifts; employers take in revenue and pay wages, and a business crossing into the red (or into a strong run) is a real event. Add `#dev` to the URL to run time ~90x and start with cash for testing.
- **Event log**: the simulation records what actually happens — break-ins that get detected, business troubles, contracts you finish — with in-game timestamps.
- **Newspaper** (`news`, or the News app): every morning at 5am the town Dispatch compiles the previous day's *real* events into a dated edition. Stay undetected and the crime page stays empty; get traced and you make the headlines.

- **Reactive administrators**: when a break-in is *detected* (you got traced and your IP was in the logs), the target's admin responds after a delay that shrinks with the network's security. They rotate the machine's passwords (anything you cracked stops working, but the new one is crackable again), patch the software you likely came through (that exploit is gone), close an exposed port (forcing a router pivot), and — at banks and the like — lock down the whole LAN and go on alert so traces run faster for a day. Serious lockdowns make the papers. Stay clean and nothing changes; get sloppy and the town hardens against you.

- **A moving labour market**: each day people are hired, laid off by struggling firms, poached between firms and given raises, and acquaintances form and fade. Network boxes stay put, but who-works-where and who-knows-whom drift, which keeps the emergent contracts fresh. When a firm's admin leaves, the role is reassigned and `whois`/the map update to match.

- **Business lifecycle**: firms live and die. One that stays deep in the red for several days goes out of business — everyone is laid off (and may be hired elsewhere later), its network goes offline for good, contracts against it are cancelled, and the town reads about it. New firms are founded over time, hiring from the unemployed and coming online with their own network. And your own espionage/sabotage contracts drain a target firm's finances, so hitting the same company repeatedly can be what pushes it under — your actions permanently reshape the town.

- **A coherent money economy**: residents earn wages and spend on cost of living; a share of that spending is local business revenue. Firms also earn external/B2B income, pay wages and overhead, and net slightly profitable on average — with enough variance that weak ones slip into the red and can fail. Owners draw the surplus as personal income (so business owners become the town's wealthy, and runaway firm cash is capped). Employed residents accumulate wealth slowly; the unemployed draw down savings. Balances are written live into the simulated bank ledgers and home `bank.txt` files, so the money is something you *read by hacking*, not a free readout — break into a mark's home PC to see their real worth, or a bank's server to see the whole town's accounts.
- **Banking you can use and abuse**: every account is a real ledger account and every flow of money is a recorded transaction (see Money & banking, below). Each bank has an **online-banking site** — sign in to your own with your handle to check balances, read statements and move money between checking and savings; or crack a target's banking password, sign in as them, and drain their account (flagged as fraud). Banks also issue real **loans** that NPCs take out, repay, and sometimes default on — and a debt contract now erases an actual loan from the books.
- **Living NPCs**: residents have persistent personalities (ambition, sociability, frugality, risk tolerance, honesty, loyalty) and dynamic circumstances (financial stress, job satisfaction, personal goals), and make their own utility-based decisions each day — saving, cutting back, borrowing, changing jobs, chasing goals — that read from and feed back into the real economy and labour market. They correspond by **email** about their actual lives, you have your own webmail account to write to them (and they write back), and cracking a mailbox is intel. See Living NPCs, below.
- **A competitive marketplace**: businesses sell procedurally-generated products and services to identifiable customers, residents buy by need and preference, and firms build reputation, compete for market share, adjust prices and trade with each other. Corporate contracts arise from real competitive pressure, and you can shop at a firm's storefront — buying hardware and tools from a tech business funds it directly. See Commerce & competition, below.
- **Cryptocurrency**: a fictional coin, NullCoin (NUL), runs alongside the banks with a live volatile market (swings and crashes that make the news), multiple wallets (software, cold, exchange-held) with recovery phrases, a working exchange with fees, slippage and confirmations, and some contracts that pay in crypto. It's an underground resource and an asset worth protecting, not a get-rich button — two 10% fees make day-trading a loser. See Cryptocurrency, below.

This is the foundation for the larger vision: contracts that emerge from simulated events, administrators that react to incidents, NPCs that change jobs and relationships, and businesses that open and fail — all reading and writing the same clock, event log and economy.

## Code map

| File | What lives there |
| --- | --- |
| `js/data.js` | Tables: names, org kinds, roles, traits, services, versions, world size. Most expansion starts here. |
| `js/rng.js` | Seeded RNG and fake password hashing. |
| `js/fs.js` | Virtual filesystem and permissions. |
| `js/sim.js` | The society model: people, orgs, jobs, accounts, relationships. |
| `js/netgen.js` | Builds networks and filesystems from the society. |
| `js/world.js` | Assembles sim + networks; vulnerabilities; address lookups; player box. |
| `js/game.js` | The simulation hub: state, save/load, clock, heat/trace, exploit knowledge, messaging. Subsystem methods are mixed onto `Game.prototype` from the modules below. |
| `js/economy.js` | The money loop: wages, spending, business books, owner draws, live ledgers (`ECON` tuning). All flows route through the ledger in `finance.js`. |
| `js/finance.js` | The financial subsystem: uniquely-identified accounts, the central transaction ledger, and loans. One authoritative balance per entity, bounded history. |
| `js/society.js` | Labour market + relationships, reusable hire/leave operations, and keeping workstations/accounts/files in step with employment. |
| `js/npc.js` | Living NPCs: persistent personalities, dynamic circumstances, utility-based decisions, and the email system (persistent send/receive, the player's webmail, NPC correspondence and replies). |
| `js/commerce.js` | Commerce & competition: per-firm products/services, reputation, customer/revenue/market-share metrics, price adjustment, individual NPC purchasing, B2B trade, and the player storefront. |
| `js/crypto.js` | NullCoin (NUL): the market, wallets (software/cold/exchange), buy/sell/transfer with fees, slippage, provenance, crypto contract escrow, and NPC wallets. Fiat side routes through the ledger. Parameters in `CRYPTO`. |
| `js/lifecycle.js` | Business lifecycle: bankruptcy (network teardown) and founding (new firms online). |
| `js/security.js` | Reactive administrators: rotate, patch, close ports, lock down, alert. |
| `js/contracts.js` | Feasibility, emergent lead generation, contract completion and board upkeep. |
| `js/clock.js` | In-game time: 1 min/sec, day length, paper schedule. |
| `js/news.js` | The town newspaper: compiles a daily edition from public events. |
| `js/web.js` | The simulated internet: a modular site registry/router and the site handlers (search, directory, business, **online banking**, webmail, news). |
| `js/shell.js` | One terminal's connection chain and trace meter. |
| `js/commands.js` | Every terminal command. Add one by adding an entry to `COMMANDS`. |
| `js/terminal.js` | Terminal UI: history, tab completion, progress bars. |
| `js/wm.js` | Window manager: desktop icons, windows, taskbar, layout memory. |
| `js/apps.js` | Desktop apps. Add one by returning another app object from `makeApps`. |
| `js/map.js` | Live world-map view: builds the society graph and draws it on a canvas. |
| `js/main.js` | Boot and wiring. |
| `tests/regression.mjs` | Node regression suite (see Testing). |

`game.js` is the simulation hub. Each subsystem lives in its own module (`economy`, `society`, `lifecycle`, `security`, `contracts`, `news`) that reads game state and owns none of its own; their methods are mixed onto `Game.prototype` via `Object.assign`, so they call one another as plain `this.` methods with no behaviour change. This keeps `game.js` small while letting each subsystem evolve independently.

## Saves and profiles

The GreyOS login screen lists independent local profiles. Select one to sign in, create a new world by entering a handle, or delete an unused profile after confirmation. Start > Save game saves immediately; Start > Log out saves and returns to profile selection. Simulation time stops when logged out. Autosaves run during play, including when the tab becomes hidden.

Profiles use browser IndexedDB (`greyline.profiles`, schema version 4) for large independent worlds. Pre-v4 localStorage profiles are not imported or shown in the new selector; their original data is not deleted. Creating a profile, saving, loading, deleting and logging out await database transaction completion. Autosaves are coalesced; deletion waits for pending writes and prevents recreation by autosave. Profiles remain browser-local, not cloud-synced; browser quotas and data eviction vary. Clearing site data removes local saves. The terminal command `newgame confirm` deletes only the current profile; use logout to keep an existing world and create another. Abrupt tab closure may interrupt asynchronous saves; use Save or Log out for a confirmed final write. Concurrent play of the same profile in multiple tabs is not supported.

For coding agents, see [AGENTS.md](AGENTS.md) for the project direction and implementation conventions.

## The web (`js/web.js`)

A simulated internet you explore in the **Browser** app (or `browse [address]` from a terminal). It has an address bar, back/forward history, bookmarks, internal links, and a home search engine. Every page is derived from authoritative simulation data at request time — nothing is duplicated — so sites appear when a business is founded and go dark when it goes bankrupt.

Sites are a **modular registry**: each is a handler `{ id, match, render, submit?, index? }` registered with `registerSite()`. Adding banking, online stores, job boards or forums later is just another handler; the router and browser need no changes. The included handlers:

- **Greple** (`greple.net`) — a search engine that indexes every site's `index()` entries (businesses, directory, webmail, news).
- **GreyPages** (`greypages.net`) — a public directory of residents and businesses (public info only: names, occupation, a public email, business listings).
- **Business sites** — generated from each organization's data (home / team / contact), resolved live by domain or IP, with a customer rating. Firms that sell to the public have a **Shop** page showing real products, prices and quality; a tech firm's shop sells hardware upgrades and tools you can actually buy (the money goes to that business). See Commerce & competition, below.
- **Online banking** (each bank's domain) — authenticated banking over the ledger (see below). Residents sign in with an account number and their banking password; you sign in to your own bank with your handle. Shows checking and savings balances, per-account statements, transfers, and loans with repayment. Everything is read live from the ledger, so it can never contradict the economy.
- **NullX** (`nullx.market`) — the NullCoin (NUL) exchange: live price, a price chart, and buy/sell/move with a fee preview and confirmation. See Cryptocurrency, below.
- **Webmail** (the mail providers, e.g. `mailbox.net`) — a full inbox/sent/compose client that authenticates against **real** credentials: your own webmail account, or any resident's. Reading someone's mail needs their password (crack it in-game); once in, you can read their correspondence, write as yourself, or **send as them**. Messages are timestamped, unread-marked, and bounded. See Living NPCs, below.
- **The Dispatch** (`<town>.news`) — a web edition of the existing newspaper.

Public sites expose only public information; anything private sits behind simulated authentication that checks credentials the player must obtain in-game. All of it is fictional in-memory routing — no real network is touched. Adding a site type later: write a handler and `registerSite()` it.

## Money & banking (`js/finance.js`)

The economy runs on a real financial subsystem rather than loose balance numbers. Every person, organization and the player has **uniquely identified accounts** (checking, plus savings for people and the player), and all money moves through one **central transaction primitive**, `tx(src, dst, amount, desc)`, which records an identifiable transaction (source, destination, amount, timestamp, description) on each side.

- **Single source of truth.** An account doesn't store a second copy of a balance — it points at the one authoritative field that already holds it (a person's `balance`, an org's `cash`, the player's `money`), so the ledger, the bank website, a hacked bank server's `accounts.db`, and a resident's `bank.txt` can never disagree.
- **Everything is wired in.** Salaries flow from an employer's account to each employee (so payroll *is* the sum of wages), the unemployed draw a safety net, living expenses, business revenue, overhead and owner draws, contract payouts, purchases and sabotage losses all route through `tx`. Money that enters or leaves the town flows through an explicit **external account**, so the ledger is always balanced and there are real sources and sinks.
- **Bounded history.** Each account keeps a small ring buffer of its most recent transactions (the player's is larger), so saves never grow without limit, while the bank website still shows a meaningful recent statement.
- **Loans.** Banks issue persistent loans with a principal, interest rate, amortized payment schedule and outstanding balance. Strained residents borrow; payments are serviced automatically from checking; missed payments accrue interest and late fees and, after enough misses, **default** — both make the news. Debt contracts are generated from **actual** outstanding loans, and completing one erases that loan from the bank's books.
- **You participate.** You have your own legitimate account (your handle plus a banking password mailed to you at the start). You can view balances, read statements, and move money between your accounts. And banking is a new way in: crack a target's banking password, sign in to their bank, and you can drain their account — a large transfer out of someone else's account is flagged as fraud (heat, and a reported incident).
- **Contract escrow.** When a contract is posted, the client escrows the reward from a **real** account (the hiring firm's for corporate espionage, otherwise the client's own); you're paid from that escrow on completion, and it's refunded if the job falls through. So contract money is drawn from the town's accounts, not conjured.
- **Lending limits.** Borrowers have income-based debt limits and at most two outstanding loans; banks preserve an operating liquidity target when issuing loans.
- **Banking system.** World generation allocates one bank per 300 residents or fraction thereof at ordinary world sizes, rather than rolling extra banks at random. Older worlds consolidate excess banks while retaining customer balances and loans. A fictional central bank reviews its benchmark rate every 90 game days; banks earn investment and regional service income, pay savings and funding interest, and can borrow against collateral. Bank dividends respect liquidity and central bank debt. Tuning is centralized in BANKING in finance.js.
- **Resident wealth.** Opening checking and savings split the initial balance rather than duplicating it. Progressive fictional wage taxes, regular living costs and occasional major purchases keep wealth from compounding indefinitely. The newspaper reports median and mean liquid wealth and the top decile's share.

## Living NPCs (`js/npc.js`)

Residents are individuals, not static rows. Each has a **persistent personality** — ambition, sociability, frugality, risk tolerance, honesty and loyalty — seeded from their base trait and jittered per person, plus **dynamic circumstances** that move with the simulation: financial stress (computed from their accounts, income and loan burden), job satisfaction (drifts with how their pay compares to the going rate), and a personal goal.

Each day a rotating slice of residents makes **one decision** by lightweight **utility scoring** — no external AI, no scripted storylines. Every candidate action is scored from the NPC's own state and personality, and the best one runs:

- **Financial behaviour**, all through the real ledger: save a surplus into savings when comfortable and frugal, draw from savings under strain, cut back spending during hardship (and loosen up when it passes), or apply for a **loan** when strained and willing to risk it (subject to the lending limits above).
- **Career**: an ambitious, dissatisfied employee looks for a better job and moves (through the same hire/leave machinery the labour market uses); an ambitious unemployed resident goes looking for work.
- **Personal goals**: set from circumstances (pay off a loan, hit a savings target, earn a promotion) and celebrated by email when met.

Decisions produce **discoverable, systemic** consequences rather than random events: balances and savings shift (visible by hacking), loans appear, people change jobs, and correspondence lands in inboxes you can crack.

### Email

A persistent email system underpins the correspondence. Messages are delivered to the recipient's inbox and the sender's sent box, timestamped, with bounded histories. NPCs write to each other out of their actual lives — a new job, a tight month, a goal reached — and banks send real **dunning notices** to borrowers who miss payments. All of it is private mail you can read by cracking a mailbox.

You have your own **webmail account** (address and password mailed to you at the start). From the Browser you can sign in, read your mail, and **compose** to any resident; sociable NPCs write back after a short delay. Sign in to someone else's mailbox with their cracked password and you can send **as them** — a direct hook for social engineering.

## Commerce & competition (`js/commerce.js`)

Businesses earn by selling to **identifiable customers**, not by abstract revenue alone. Each firm has procedurally-generated **products and services** appropriate to its kind (a retailer sells groceries, household goods and apparel; a clinic sells visits and prescriptions; a tech firm sells repairs and licences), each with a persistent id, category, base price and quality.

- **Individual purchasing.** A rotating slice of residents each day buy specific goods from specific firms, choosing by price, quality and reputation (frugal people weight price harder), and paying the business directly through the ledger. This progressively replaces the old aggregated consumer spending — a resident's local spend is counted once, either as itemized purchases or in the aggregate pool, never both.
- **Competition.** Firms track customers, revenue, units and **market share**; the aggregate consumer pool is split by reputation as well as headcount, so well-regarded firms win more. Each firm carries a **reputation** and **customer satisfaction** (satisfaction rises with quality and falls with price premiums; reputation drifts toward it). Firms **adjust prices** in response: losing share trims prices, strong share with healthy cash raises them.
- **B2B.** Firms buy services from other firms (utilities, shipping, software, repair), forming supplier relationships and moving money between businesses — competition that doesn't touch the town's external balance.
- **Contracts from competition.** Corporate-espionage contracts now prefer a struggling firm as the client and the sector **leader** as the target, with a motive drawn from the real market ("losing customers to X, now ~N% of our market").
- **You can shop.** Visit a firm's **Shop** page to see its catalogue and prices (authoritative, live). A tech firm's shop sells hardware upgrades and tools you can buy — the payment funds that business (and makes you one of its customers), tying your own progression into the economy.

The commerce system is **owner-agnostic**: nothing assumes a firm is NPC-run, so player-owned businesses can later trade under the same rules.

## Cryptocurrency (`js/crypto.js`)

A single fictional coin, **NullCoin (NUL)**, runs alongside traditional banking as an operational resource for underground work — not a speculation engine. All balancing parameters live in one `CRYPTO` table (initial price $10; 10% fiat↔crypto exchange fees; 2.5% wallet-to-wallet fee; ~±2% ordinary daily volatility, occasional 5–15% swings and rare 25–60% crashes). Balances are held as **integer base-units** (8 decimals of precision) so no amount can drift or be duplicated, and the fiat side of every exchange trade routes through the existing ledger — crypto and cash stay consistent.

- **Market.** A persistent price with bounded daily history, moved by a random walk with slow adoption drift and mean-reversion (so there's no guaranteed appreciation and no easy-to-exploit pattern), independent of your wealth. Notable swings and crashes make the newspaper. Two 10% fees mean day-trading loses to fees; patient buying into a crash can pay off.
- **Wallets.** You manage multiple wallets — **software** (convenient), **cold** (offline, safer), and your **exchange-held** balance — each with a persistent address and a recovery phrase. Transfers between wallets pay the 2.5% network fee. Suitable NPCs (risk-taking, better-off, tech-leaning) hold wallets too, laying groundwork for future wallet-compromise gameplay.
- **Exchange (NullX).** Sign in with your handle and the password mailed at the start to buy NUL with bank funds, sell back to cash, move coins between your wallets, and view history and the live chart. Large orders get **slippage** against the exchange's bounded reserves; every order previews its fee and final amount before you confirm.
- **Contracts.** Some underground contracts pay in **NUL** (the coin amount is fixed when the contract is posted, so its cash value then floats with the market). Rewards show in their native currency with an approximate fiat value, flow through a crypto **escrow** that mirrors the fiat one, and land in your exchange wallet on completion.
- **Provenance.** Funds carry a lightweight tag — legitimate, unverified, suspicious or restricted — foundation for future investigations and underground services. Exchange buys are legitimate; contract payouts arrive **unverified**.
- **Wallet app.** A desktop Wallet shows total holdings and their approximate cash value, per-wallet balances, creation/management, send/receive, history, recovery phrases, and a link to NullX.

Currencies serve distinct purposes: cash stays the way to buy hardware, mainstream services and ordinary banking; crypto is the rail for future underground markets, rare software and private-information trading. A small currency flag on prices/contracts lets future systems specify which they accept.

## Timing

One set of rules governs time, so world evolution and live threats stay predictable:

- `game.tick(dt)` is called once per animation frame with **real seconds** elapsed.
- The **world clock** advances by `dt * timeScale` in-game minutes. `timeScale` is **1** in normal play (one in-game minute per real second, so a day is 24 real minutes) and **90** in developer mode. Everything the world does on its own keys off the clock: the economy, society and business lifecycle (daily), the newspaper (5am), administrator responses, and log-review detection and heat decay.
- The **trace meter** runs on **real time** (raw `dt`, never scaled), so an active connection is always a live, real-time threat no matter the time scale.
- **Developer mode** (`.../#dev`): accelerates in-game time ~90×, and starts you with cash. It does not change trace or autosave, which stay real-time.

## Testing

A pure-Node regression suite (no browser or network) covers the stabilization issues and world self-consistency over long, multi-seed simulations:

```
node tests/regression.mjs      # or: tests/run.sh
```

It asserts, across five seeds over 120 in-game days each (~80k checks): every workstation's occupant is a current employee with matching work IP, account and `/etc/passwd`; every home PC's occupant maps to its household; every contract on the board is actually completable (correct permission level) after administrator lockdowns and bankruptcies; no negative personal balances; domains resolve only to live networks; organization IDs are unique and never reused; owner draws are reflected in average wealth; and the town stays alive (firms, banking, contracts) throughout. Run it before committing.

Open the game at `.../#dev` to start with cash and fast-forward time for manual testing.


## The Underground (initial release)

Relay (198.51.100.73) is an invitation-only fictional forum and software marketplace. Complete a contract to receive an invitation; choose a persistent alias. Six existing adult residents become specialist hackers with different capability, software, personality and reputation. They research, upgrade through their own bank accounts, trade research notes, post, perform regional commissions and occasionally compete for aged unaccepted personal contracts. No accepted player job is taken. The market sells existing software licences and dated intelligence reports from actual NPC reconnaissance for fixed NUL amounts, paid to actual NPC wallets without an additional merchant fee. Higher skill tiers require progressively more research and expensive upgrades, paid from available resident funds after living reserves.

Rivals occasionally conduct abstract simulated operations against other NPC networks, subject to relative capability, target value, security, and individual cooldowns. Player targeting is now enabled through the defensive subsystem described below; the seven-day grace period, global cooldown and single-operation cap are enforced. No real network is contacted. Existing saves gain the new community without changing save version. Forum and operation histories are bounded. Reports expire after 30 game days and purchased reports are retained in a bounded private collection. Deeper relationship mechanics, exclusive new software and player defensive gameplay remain future work.


## Player Network & Defense (foundation)

Open Network & Security on the GreyOS desktop. Every profile gets a free default-deny firewall and monitoring controls, including old saves. Start/stop fictional local services, add explicit public forwarding rules, isolate all incoming traffic, update local libraries manually or automatically each game day, rotate fictional device credentials, and run a harmless local security exercise. The firewall's effective rules are the actual simulated home network's port forwards, not a separate display-only score. Disabling the firewall exposes active services; isolation closes all forwards. Monitoring displays both security exercises and live rival intrusion alerts.

Additional home and compute servers cost $1,200 and $3,800 respectively and use real ledger purchases, distinct LAN addresses, credentials, and virtual filesystems. They can be accessed from the local terminal. Four additional devices maximum. Compute workloads and passive income are available through Compute Manager; no player business is created. A bounded private backup of the primary workstation's home folder can restore missing files without rolling back existing data, balances or progression.

Player-directed rival operations are enabled with a seven-game-day grace period (including existing profiles migrating to the new release), one active operation at a time, 3–7 game-day global cooldown after resolution, and 7–21 game-day attacker cooldown. A player is only eligible when a public service has an identifiable simulated weakness (default SSH credentials or an older vulnerable library). Target selection favors comparable or somewhat stronger opponents, and player weight is low relative to NPC targets. Reconnaissance and intrusion each allow 120 real active-play seconds, independent of accelerated game time; operations persist across saves and do not advance while logged out. Monitoring reports threats, and optional free automatic containment closes the affected service. Closing exposure, rotating the relevant credentials or patching the relevant library blocks the attempt. A successful compromise currently disrupts the affected service; it never arbitrarily steals cash or crypto. The affected service is quarantined until credentials are rotated or libraries patched, depending on the weakness; it can then be restarted privately. A modest exposure weight makes neglected public devices more salient without removing the preference against punching down. More varied consequences require future simulated asset-access mechanics.


## Advanced Computing & Mining

Compute Manager assigns an optional workload to each personal workstation or server. Six-game-hour cycles prepay electricity and connectivity, then earn fictional NUL (mining), fiat from regional computing demand (distributed work), or points toward new fictional Exploit DB library references (research). Mining credits the existing NullX wallet and debits the explicit external crypto pool. Electricity is paid to a local utility where available; maintenance to a local technology firm; all fiat uses the existing ledger. There is no real mining or network activity.

The desktop's GPU tier determines capacity (0.5/1/2/4 units); home and compute servers provide 1/3 units. Network tiers permit 4/8/12/16 active units. Desktop mining reduces GPU performance by 25%; research and distributed work reduce CPU performance by 25%. Additional servers avoid that desktop penalty. Mining difficulty varies with regional competition and active capacity; actual profitability varies with price, fees and hardware condition. Work wears devices slowly; maintenance costs scale with wear, and work pauses below 20% condition or if checking funds cannot cover the next cycle. Stop after a paid cycle, or cancel immediately without refund. Security compromise interrupts only that device's current cycle and blocks new work until remediation. No public port is required for any workload. Existing profiles migrate without retroactive rewards; only in-game time advances work, and catch-up is bounded. No businesses are owned by the player.

Optional automatic maintenance services dedicated servers below 75% condition and the primary workstation below 40% before renewing a cycle, subject to funds. The mining profitability guard stops repeating work when expected sale proceeds (using the existing exchange quote) no longer cover power and connectivity. It does not predict future prices or guarantee a return, and does not restart paused work automatically. Both settings default off. Only active mining capacity affects pool difficulty; other workloads consume network capacity without contributing to mining competition.


## Reputation & Factions

Relay / Factions tracks independent standing with three resident-backed collectives: Cipher Guild (research), Switchboard (contract brokers), and Wardens (defense). Two existing rivals belong to each, without increasing hacker population. Standing ranges from -100 to 100; Known starts at 15, Trusted at 35 and Inner circle at 65. No compulsory allegiance or passive time decay. Contributing a distinct verified fictional library reference earns Cipher standing; references received from Cipher cannot be contributed back. At Known standing, Cipher provides an undiscovered reference at most every 14 days. Switchboard rewards completed contracts and offers one extra ordinary client-backed referral every seven days at Known standing, outside the four public slots and subject to the usual three-active-contract limit. Accepted referral abandonment reduces standing; world-invalidated jobs do not. Referrals cannot be taken by NPC competitors. Wardens awards one-time security milestone standing for hardened private devices, a backup and containment, plus genuine detected operations stopped. At Known standing, the protective preset enables free automatic defenses and rotates defaults without removing explicit public rules unless automatic containment is triggered. Every individual defense remains free regardless of standing.

Trust reduces but never eliminates a member's likelihood of targeting the player; negative standing cannot increase attack frequency above the existing baseline. NPCs prefer not to attack their own collective and noticed cross-collective disputes affect relationships. No public real identities are exposed. Existing profiles retain their NPCs and gain modest Switchboard standing based solely on verified completed-contract count. Advanced contract types, faction exclusivity and larger faction story arcs are future work.


## Advanced Contracts

After four completed contracts, an additional advanced public slot unlocks (at most one open or accepted public operation). The board retains four ordinary public slots; private Switchboard referrals prioritize advanced assignments and have their own cap. A new public advanced operation is offered at most once per game day when feasible. Advanced offers expire after seven game days; the work deadline starts on acceptance (three days for investigations, two days for audits). Time is simulated in-game time, including developer acceleration, not offline time. Accepted work cannot be stolen by NPCs. Rivals may claim suitable public investigations that have remained unaccepted for at least five days, subject to the existing competition cooldown.

- Evidence investigations: verify the observed public service version in the fictional terminal; retrieve the first virtual record, then a second record released after verification. Both must be in the primary workstation home folder before payment. Native fiat/NullCoin escrow is retained.
- Authorized security reviews: a real simulated organization commissions a review of an exposed outdated service. Verify its version, then use Complete remediation (or the in-game jobs remediation action) to apply the approved update. This modifies the actual simulated service/library, does not generate breach losses and earns Wardens standing. No intrusion is needed. Networks reserved for an audit are excluded from other generated contracts.
- A single optional +15% counteroffer on unaccepted fiat advanced contracts is accepted only when the existing funding account can cover the extra escrow while retaining a reserve; otherwise the original offer remains. Crypto payouts remain fixed at posting.
- The Contracts app shows stages, deadlines, updated instructions and recent outcomes. Terminal jobs details and submit also support operations. Expired or invalidated work returns unused escrow and cleans up generated remote evidence. Only abandoned or timed-out accepted private referrals reduce trust; client/world cancellations do not.

This is an initial advanced-contract set, not a full branching narrative system. All operations are local fictional simulation.


## Crime & Consequences

The fictional Case Desk separates temporary heat from persistent evidence. Completed traces, actual administrator log detections, and flagged bank transactions create evidence; trace and log reports from the same simulated network within two game hours count as a single incident, with stronger evidence upgrading the record. One point for a log detection, two for a completed trace or flagged transaction. Three unresolved points opens a preliminary inquiry; six opens a formal review, as does reaching ten heat with at least three points. Inquiry closes without an assessment after two game days if it has not escalated. Existing simulated log review detection gets a modest 10 percentage-point scrutiny bonus during an inquiry or formal review (capped at 98%). Formal decisions occur after one game day; they do not require player intervention.

During formal review and the subsequent one-to-three-game-day restriction, outgoing third-party transfers from player bank accounts and new NullX purchases are unavailable. Internal banking, ordinary purchases, existing wallet assets, exchange sales, contracts, computing and defense remain usable. Assessments use the actual financial ledger, capped at $3,000 and 20% of liquid fiat. Restitution is tied to recorded victim-to-player transactions, capped at 15% of liquid fiat; collections together preserve up to $250 in liquid cash and never create debt. Hardware, files, existing NUL and completed progression are not confiscated. Decisions close the evidence; further documented incidents can open new cases after restrictions expire. Repeat assessments can lengthen restrictions within the three-day cap. Case history and resolved evidence are bounded, and evidence does not vanish merely because heat decreases. Case Desk and mail explain state and timing. Ten heat still disconnects sessions, but no longer ends a new profile. Previously ended saves remain archived. This is fictional gameplay, not a model of real law; expanded court narratives and asset-specific confiscation are not implemented.

Relay's canonical in-game browser address is `198.51.100.73` (a documentation-only IP address; no external connection). Legacy `relay.hidden` links still resolve so existing invitations and bookmarks remain usable.

## Milestone 16 direction — City Expansion & Personal Progression (planned)

One larger city, not three towns. Retain the existing society, economic and network systems and six persistent rival hackers. Neighborhoods give the city distinct locations and later provide nearby fictional Wi-Fi access. Check browser save capacity before increasing the default population; preserve existing profiles rather than regenerate them. New characters will begin homeless with a worn laptop and no internet access. A short offline tutorial covers only the game's invented wireless interaction; after the first connection an anonymous message from the initial elite NPC supplies the private site's numeric address and introduces jobs/tools. Rent a studio with shared Wi-Fi before acquiring personal wired internet and assembling a desktop. Housing and connectivity have recurring costs; avoid unrecoverable setbacks. Existing profiles retain their earned equipment and access.

Component rules: CPU socket compatibility is universal for now. Motherboard memory generation must match installed RAM (a small set of fictional RAM types). Installed PSU wattage must cover total component demand; motherboard, CPU, RAM, GPU and storage contribute to the budget. Keep the rules understandable and display required vs supplied watts before assembly. Used parts cost less and have visible individual condition; new parts begin at full condition. Proposed ReByte used marketplace and CircuitDirect new retailer are entirely local simulations; no actual listings or purchases. Parts, purchases, assembly, housing, connectivity and onboarding are planned, not implemented by this address change. Comprehensive tutorial and the owner's playtest polish notes remain milestone 17.

### Milestone 16 first implementation
New profiles begin offline, homeless, with a 55%-condition fallback laptop. Living & Network shows six neighborhoods and nearby low-security fictional access points; the invented reverse-letter puzzle establishes a simulated link. First access records the elite mentor's identity privately and delivers the anonymous numeric Relay invitation. Join Relay before accepting work. Studio/apartment/house rentals prepay 30 game days; rent failure grants three days before eviction, with all equipment retained. Shared Wi-Fi is included; paid wired subscriptions unlock private exposure, assembly and compute, with fallback to shared Wi-Fi on nonpayment. Existing profiles migrate to established rent-free homes with their current hardware tiers and wired connection. Hardware uses separate board, CPU, RAM, GPU, PSU, storage and case instances; universal CPU compatibility, motherboard RAM-generation match and rated power budget. ReByte (rebyte.market) provides resident-backed discounted listings, CircuitDirect (circuitdirect.shop) sells new parts, and loose parts can be sold to an external refurbisher at a discounted rate. Conditions are per component and never below 20%; speed and terminal capacity use condition, minimum one terminal. Primary compute wear affects installed components; server wear also floors at 20%. No real network or purchases. The larger city now generates 400–600 residents and 72–108 organizations; NPC decisions, shopping, business founding limits and B2B sampling scale with population. There is still one city, six neighborhoods and six rival hackers. IndexedDB v4 removes the previous small localStorage quota bottleneck. Native browser save behavior and long-term economic balancing remain to be verified.

### City and progression balancing
The network tray shows offline/connected Wi-Fi signal or Ethernet, nearby fictional networks, and housing/internet settings. Population-scaled firm founding uses a bounded daily probability. Component servicing costs 30% of new price times lost condition, versus 75% previously; 20% condition floor remains. Distributed work pays 4.2 base fiat per unit per six-hour cycle before efficiency and random yield, versus 3.6 previously. Operating costs remain prepaid; a low-capacity worn PC may still operate at a loss. Recurring housing and internet obligations are shown in the network tray. These are provisional progression parameters; no automatic guaranteed profits.

Long-term city balance: residents outside the employment age range (20–67) who have no job receive daily assistance equal to their simulated living costs rounded up plus $2. Working-age unemployed residents retain the existing $26/day benefit. This avoids systematic savings depletion in residents who cannot join the labor market. Two-year A/B tests on seed wealth-2 reduced nonworking-age residents under $500 from 49/55 to 0/55, with no negative personal balances, emergency bank capital or contract escrow discrepancies in either run. These were core-economy simulations with later gameplay hooks stubbed, not full browser playthroughs.

Progression viability checks: across three seeded starts, direct settlement of generated beginner contracts funded studio rent plus DSL after two completions, a compatible used desktop after three, and another month's rent and DSL after five. Budget new desktop parts total $465; sampled used sets cost $262–$275 (66–70% minimum component condition). These are affordability fixtures, not timed terminal playthroughs. A 360-day distributed-work fixture with two compute servers in an apartment on cable produced a $344 loss after recurring housing, internet, cycle costs and maintenance at the old 40% automatic servicing threshold; servicing at 75% instead yielded $4,506 surplus. Four compute servers in a house on fiber improved from $3,101 to $12,704 surplus. Upfront purchases excluded from surplus, test capital explicitly supplied, no other income, NPC economy held fixed. Automatic servicing remains opt-in; only dedicated servers use the new threshold. No changes to the 20% condition floor or rewards.

### Network map organization
Network Map defaults to Neighborhoods, using the exact same fictional district assignment as nearby Wi-Fi. Household members cluster around their household; businesses are placed in their assigned neighborhood. Workplaces groups organizations by industry and employees around their actual employer, with non-employed residents grouped by household. Entities without a network address have a separate group. Overview defaults to intra-cluster relationships; turn on Cross-cluster links and the desired relationship filters to see the wider web. Selecting an entity always shows all its direct links, including banking. Search by name and Refresh rebuild from current society; opening also refreshes the graph. Layout is deterministic and presentation-only; no contacts, employers, household memberships or Wi-Fi locations change.

### Beginner contract recovery
Before three completed jobs, generated ordinary offers require a direct available route on the actual target machine, without temporary active-user conditions or router pivots. Low-security homes are preferred. Starter opportunities are marked separately from network security stars. Existing unsuitable unaccepted offers are refunded and replaced when using the terminal contract board or contextual tutorial; accepted work is preserved. The tutorial accepts an optional contract number and distinguishes wrong-machine/file-only sessions, explains recovery, and reflects recoverable case reviews. Ordinary contract abandonment has no faction penalty. At the terminal window limit, the launcher returns to the existing window rather than suggesting that an extra window is required. No actual networking is involved.

### Anonymous mentor
The initial tier-3 hacker (one of the six resident-backed actors) is pinned at Underground creation. This is the same persistent NPC who sends the first anonymous invitation, regardless of later rival upgrades. After three contracts the mentor sends advice. An optional private communications exercise unlocks after six completions, an assembled desktop, wired connectivity and one computing research discovery. The player correlates invented relay receipts and reconstructs a toy identity seal to learn the actual alias and existing resident identity. The reveal is private, offers no automatic wealth or standing, and does not block other progression. No real network tracing is involved. Unlock thresholds and puzzle complexity are provisional.

### LinkLab wireless progression
Nearby low-security simulated networks support an offline LinkLab analysis, a text diagnostic report with a fictional link revision and recommended analyzer, then timed local processing of a saved link pass. Automatic analyzer selection is available; there are no shape or letter matching puzzles. Signal strength and network security affect survey duration; CPU performance/condition affects processing duration. Both tray and `linklab` terminal command operate the same persisted session; cancellation and movement stop current work, solved passes (max 32) allow reconnection. First successful connection triggers the original elite mentor's anonymous invitation once. High-security networks remain unavailable from the starter roaming state. All data is synthetic, with no real wireless capture, authentication or password cracking. Timing and puzzle complexity are provisional.

## M17 — Advanced computer simulation (in progress)
Roadmap: M17 advanced computing environment and M18 software development; see the approved M19–M28 sequence below. M17 groups hardware/resource accounting and Resource Monitor first, then independent NPC computer environments and remote filesystem access, software packages, lightweight filesystem metadata, shared network activity and purchasable GlassWire-inspired NetScope, and integration/balance. No player-owned businesses; no detailed disk administration or full Task Manager.

First foundation: js/resources.js derives per-device CPU/GPU speed, cores, nominal RAM, coarse virtual storage capacity, and shared Internet throughput from the existing rig, servers, housing and connection. Open and minimized windows reserve RAM; terminal progress operations register transient CPU/GPU/network tasks and release them on completion or interruption. Foreground operations dynamically share capacity, with background computing and LinkLab reservations; additional terminals, resource-heavy tasks and new compute cycles require available RAM. Existing terminal-count limits remain an additional guard. Lightweight desktop apps remain openable to permit recovery. The free read-only Resource Monitor shows actual simulated allocations and bottlenecks for each owned active device, not host hardware telemetry. Storage usage currently counts virtual file data only, is informational, and is not enforced. Network numbers are modeled reservations, not measured traffic; interactive bursts retain a small bandwidth share without recalculating paid computing income. Resource tasks/windows are runtime-only; paid workloads and LinkLab state remain persisted. Laptop and assembled desktop intentionally share the same primary environment per owner direction. No save schema change. All hardware capacities and allocation constants are provisional. No native browser playthrough yet.

### M17 — NPC device environments and remote Explorer
Owner correction: the player retains one primary environment. An assembled desktop replaces the worn laptop and preserves its files/software; dedicated servers remain infrastructure. NPC computers already have independent files, users and services; they now also persist deterministic hardware and installed-package profiles (seeded by network + LAN identity without changing generation randomness), including newly founded organizations and v4 save migration. These profiles are a foundation, not yet a live NPC resource or update simulation. No existing filesystem is regenerated.
Local Files stays local; type `explorer` inside an active simulated shell or file-access session, or choose Open remote in Files while a remote terminal is active. Remote windows pin to the exact session and cannot silently switch to another host. They use the same underlying virtual filesystem as terminal commands. Download uses the shared timed transfer path, logs the virtual transfer, and rechecks the original session and file after completion. Notepad validates exact session and file identity, shell mode and write permission at save time. File-only Explorer sessions are read-only; existing terminal command rules are otherwise unchanged. Closed sessions invalidate the corresponding GUI. No upload, rename, delete menus, filesystem timestamps, live NPC process scheduling or NetScope in this pass.

### M17 — Shared filesystem permissions
Explorer requires a live shell or file session on a non-router machine, independent of the simulated entry service. File-only sessions (including root) can read and download permitted files, never modify them. Shell users can edit/delete owned files and create in owned directories; root shells have full filesystem privileges. Terminal, Explorer and Notepad share the checks in js/file-access.js, including ancestor directory access, stale sessions, protected destinations and recursive copy permissions. Explorer now offers New folder and Delete when permitted; more GUI actions remain future work. Purchased LogWipe now requires shell write permission on the log (normally root). Contracts distinguish root read access from root shell access when judging deletion feasibility; existing normal refund/revalidation rules apply. No save version change.

### M17 — Fictional security evidence and populated NPC logs
NPC machines and gateways now maintain bounded simulated activity histories (up to 120 entries per file): routine desktop/server activity, actual generated home/work profile references, and NPC-to-NPC mail events. Anonymous rival incidents can leave records, without exposing civilian identity. Daily activity uses a separate seed and does not change the economic RNG. Player evidence is generated separately: level 1 records filesystem changes, level 2 also records transfers, levels 3–5 record unusual sessions/attempts as well. Level 3 monitoring is probabilistic, levels 4–5 actively monitor sessions and retain independent incident evidence. Reviews are persisted when evidence occurs (not only at disconnect); they can happen while a long session is open or after it closes, with provisional intervals and detection probabilities by security tier. Existing admin responses and Case Desk handling remain in place, and completed traces suppress duplicate pending review penalties on that network. Local text log interactions follow shared filesystem permissions; ordinary NPC records never count as player evidence. No save-version change; older queued reviews retain legacy matching. All activity is fictional and in-memory. No live NPC process/resource scheduling, dedicated security-server topology or detailed log metadata yet.

### M17 — NPC processes and correlated activity
NPC device schedules are deterministic and based on the game clock, machine role, current occupant/employment, weekday and installed packages. A 15-game-minute activity step records application/session transitions; snapshots derive running software and simplified CPU/RAM/GPU utilization from the same schedule. The previous real-wall-clock active-user check is replaced for workstations; router/server service availability and beginner contract guarantees remain unchanged. The shell-only `processes` command provides a read-only NPC snapshot. Staff software can generate correlated internal service activity when an actual compatible server exists. Actual NPC-to-NPC email delivery produces matching endpoint and gateway records where devices exist, with shared fictional correlation IDs; anonymous rival incident records also correlate without disclosing identities. Legacy logs remain intact; new records are bounded by existing log caps. Existing home/work profile references are sampled during application activity. No new files containing private NPC content, no actual network activity, no changes to player computer architecture or world economy. Activity is sampled, not OS emulation. Catch-up is capped at one game day; new processes do not alter exploit versions, service reachability or contract economics.

### M17 — Lightweight file metadata and Explorer actions
Virtual files and folders now record creation and modification in game minutes. New worlds use world start for initial files; legacy files without recorded dates display Unknown rather than fabricated dates. Text edits, directory entry changes, copies, downloads, contract records, logs, new organizations and selected system maintenance update metadata. Moves/renames preserve content timestamps; copies and downloads create new local timestamps. `stat` and `ls -l` expose permitted metadata, and Explorer adds Properties, creation/modification sorting, New file, Copy and Rename alongside existing actions. GUI copies refuse existing destinations; terminal copy semantics remain unchanged. NPC application activity may save a bounded Activity journal.txt on the resident's existing Desktop, once per day, with matching fictional log ID and timestamp. No recreation of missing owner folders, no modification of contract documents, no disk quota, host filesystem or timestamp editing tool. Backup restoration preserves existing known dates. Upload and more detailed UI remain future work. No save version change.

### M17 — Document content is not an activity log
NPC application saves now create/update purpose-specific Work notes, Accounts checklist, Project notes or Personal plans, with fictional tasks and actual existing resident/organization references. Documents are ordinary content, not event histories; the system log records the save operation only, and the modification timestamp correlates it with that event. Identical content is not rewritten; existing user-edited or unrelated files are not overwritten. The previous Activity journal generator is discontinued; already-created legacy journals are left untouched to avoid losing save data. One changed document per device per game day remains the cap.

### M17 — Network accounting and NetScope
NetScope ($650, one-time shop purchase) is a read-only monitor of owned devices only. It consumes existing resource allocations rather than inventing throughput, shows per-workload live allocated Mbps and up to 120 shared-network samples (one sample per five game minutes when installed; no manufactured catch-up), and displays the last 160 local traffic events. Known completed download payload sizes use virtual UTF-8 file sizes; browser page and session events have unknown byte counts, not fictitious measured totals. Observed inbound activity follows the existing defensive monitoring state; NetScope does not reveal rival identities or unseen remote state. Ordinary NPC service and mail events now generate distinct gateway /var/network.log records with shared fictional event IDs, endpoints/service and known mail payload bytes; system logs retain application actions. Directory references alone do not imply network traffic. No actual network access, payload capture, remote monitoring, traffic blocking, or workload economics changes. Existing saves migrate additively. NetScope uses the existing installed tool inventory and RAM accounting. Remaining M17: broader application functionality, upload/UI polish, integration and balancing; full browser and long-duration regression tests outstanding.

### M17 — Software Center and functional package catalog
Shared js/software.js defines NPC package purpose, resource costs and roles. Software Center lists installed desktop apps and actual licenses, launches existing apps and purchases shop software through the same ledger-checked path as the terminal. `software` lists packages and services on the current live shell's machine; `software open` launches the local manager only. Workstation reassignment adds appropriate packages without resetting hardware or removing existing software. NPC Browser may visit actual generated public organization pages, with correlated fictional traffic, and Media Studio may save a distinct creative project outline. No real requests, host installation, scripts, uninstall/resale, new license fees or storage quotas. Existing entitlements and saves preserved. M17 software foundation implemented; full integration, GUI playthrough, remaining Explorer functionality and balancing outstanding.

### M17.13 — Explorer completion
Explorer adds direct virtual folder navigation, back/forward, name filtering, size sorting, Move and retained file properties. Shell sessions can upload a single existing local virtual file to a permitted remote directory. Terminal `upload <local-file> [remote-folder]` shares the timed implementation; local relative paths resolve from the primary user's home. No host files, directory transfers, silent overwrites or new execution mechanisms. Both transfer directions recheck session, source identity/content and permissions after progress; upload also rechecks destination identity and collision. Upload creates a private destination-owned file with new timestamps, records one filesystem mutation and feeds known payload bytes into NetScope. File-only remains read-only with downloads permitted; routers remain terminal-only. Notepad rejects stale edits. Existing v4 saves unchanged. Browser layout/playthrough and full integration remain M17.14; performance/balance M17.15.

### M17.14 — Focused integration regression pass
Run `node tests/m17.mjs` for cross-system filesystem, traffic, resource, software and NPC document regressions; `tests/run.sh` runs these before the existing long world suite. Fixed protected descendant deletion/moves, owned-LAN traffic direction/recording, persistent device activity flag mutation by a fictional condition check, and NPC service inventory consistency. The focused fixture uses the actual subsystem methods with a small fictional state, not full Game/browser or IndexedDB execution. Full native long-world suite and browser verification remain outstanding; do not mark M17.14 closed until these have run.

### M17.14 — Native and browser regression gates
The focused Node integration suite and existing 120-day multi-seed regression suite remain separate. The dependency-free browser smoke page at `tests/browser.html` uses actual Game and app modules, tests Explorer navigation, Notepad conflicts, session revocation, software/NetScope, clock advancement, IndexedDB save/load, additive migration and cleanup of its own temporary profile. Serve the repository locally (for example `python -m http.server 8765`) and open `/tests/browser.html` on that origin; use an isolated browser profile. The regression workflow runs native syntax checks, both Node suites and headless browser smoke on code/test changes or manual dispatch. Browser smoke is not a complete end-to-end playthrough of the desktop shell, hardware progression, contracts or security balancing. Check actual workflow results before claiming verification.

M17.14 first native run: 254,679 existing checks passed, nine failed (departed occupants left behind after contract pins ended). Release unpinned desks before job generation, after revalidation/completion and as a daily safety net; retain existing pinned accounts until their contracts close. Added direct pinned-desk regression. Initial Chrome page dump reported no results; use a real-time Node 22 Chrome DevTools runner to report module exceptions and asynchronous storage results. Re-run required; no assertion removed.

### M17.15 — Performance and gameplay balance pass
NPC routine processing caches only active/application results per hour and relevant state, preserving 15-minute activity sampling, same-hour changes, live process snapshots and bounded catch-up. NetScope calculates shared bandwidth once instead of once per owned device. `node tests/balance.mjs` compares two days of cached vs uncached NPC state/files/logs on the same save, counts full snapshot calculations, checks cache invalidation, starter affordability, network contention and trace escalation. It runs in the native regression workflow and local test runner. Benchmark timings are informational, not hardware guarantees. Existing starter rewards, prices, housing and security policies remain unchanged pending manual gameplay evidence. Automated verification and manual playtesting are distinct; see current Actions results before closing M17.

### M17 reopened — Borrowed Wi-Fi LAN attachment
Manual playtesting exposed a missing connection between LinkLab Wi-Fi selection and terminal LAN context. A borrowed interface now derives a collision-free local address on the selected existing fictional network; no extra machine or filesystem is persisted. Local ifconfig, arp, address resolution, status and NetScope show the attached network; remote sessions retain their own LAN context. Local files, hardware, ownership IDs, existing audit attribution and player economy remain unchanged. Switching or disconnecting closes remote sessions and timed terminal work cannot finish against a stale session. Idle NPCs remain network-visible while powered; legacy active is not a power flag. NPCs default to powered on, with optional explicit powered=false; no new power schedules. Rental shared Wi-Fi continues using the modeled private LAN (no extra rental NPC network); LAN traffic is tagged local in NetScope, allocation continues using the existing shared link model. tests/wifi.mjs exercises real generated households, link resolution, session revocation, visibility, local files, address collisions, reload and return to wired. Reopen M17 until native regression and player verification pass.

Login displays the deployed GitHub Pages commit (seven-character SHA, full SHA on hover) from a generated same-origin build-info.json manifest. GitHub Pages processes only the revision template; the game remains static and runs locally without building. Local/unverified manifests display an explicit unavailable label. This identifies the published deployment, not a guarantee that every cached JS asset has refreshed.

### M17.17 — Touch terminal assistance
Auto on coarse-pointer devices; override under Start > Touch assistance (Auto/On/Off, browser-local preference). Structured command results add touch-only preparation and clipboard chips for LAN/device/port/vulnerability rows, readable paths, contracts and mail. Actions only fill drafts; Enter remains required. Output actions are tied to the producing shell session and connection epoch, with normal permission/entitlement checks. Shared in-game clipboard holds up to 32 explicitly selected entries for the current play session; insert at cursor, remove, clear. No OS clipboard access or automatic execution. Desktop output and shortcuts remain unchanged by default; enhanced autocomplete and keyboard/scrolling work deferred. Existing output produced before enabling remains plain. Browser tests cover actual file metadata, quoted paths, draft protection, clipboard sharing, stale/busy/permission guards and desktop off mode; physical mobile-device testing remains necessary.

### M18.01–04 — Visual language foundation (in development)
Developer Studio is a free built-in logic preview, available offline. Create plain-language instruction stacks using tap/click menus, move/remove/collapse blocks, set text/number/boolean/empty values and variables, display values, nest IF/ELSE IF/ELSE, group AND/OR/NOT conditions and compare values. Logic tests produce bounded output, variables and explicit error paths. Versioned `.gvs` project files in `~/Projects` use normal local filesystem permissions, conflict detection and v4 saves. No executable packaging, command adapters, background runs, loops, functions, events or debugger yet. Runtime is pure structured data with explicit schema, depth/node/step/output budgets, strict typed comparison and no host code execution. Editor RAM reservation 0.30 GB; instant logic preview not yet resource-timed. No price/progression changes. Structured result envelope is established; existing terminal commands are unchanged pending later integration. Test `tests/m18.mjs` plus existing native/browser suites. Mobile physical testing pending.

### M18.05–06 — Collections, expressions, loops and functions
Visual logic preview supports typed arithmetic, text joins, list/record creation and immutable updates, count, field/item lookup, structural equality, membership, Repeat/While/For each, Break/Continue and reusable project-local functions with explicit parameters and return values. List positions start at 1; function locals do not read or write caller variables implicitly. Existing v1 `.gvs` files without functions still load. Bounded value size, memory, step, collection and recursion checks protect the synchronous preview; errors include execution location. Cross-project imports, input/events and actual simulated command adapters are not implemented yet. No save version or economy changes.

### M18.07A — Local GreyOS structured instructions
Visual programs now call an explicit local instruction catalog: current/change folder, paged readable directory listing, file properties, paged text reads, create folder/text, replace existing editable text, owned resource snapshot, current connection and simulated clock. Every operation stores `{ok,value,error}`; failed game operations are branchable rather than interpreter crashes. Programs start with an independent local working directory and use shared file-access permissions, normal metadata/audit hooks, and v4 saves. No real host or network access, remote command adapters, raw terminal dispatcher, or timed execution. Runs can mutate virtual files; create never overwrites; replace is separate. 64 system calls per preview, 24 directory entries and 2048 text characters per page with explicit next positions. Tests in tests/m18-system.mjs and existing suites. M18.07 remains in progress.

### M18.08–09A — Cooperative active-play program runtime
Developer Studio Run test now launches a snapshot into the Game-owned ProgramRuntime; the same bounded interpreter yields before each instruction and loop iteration. Existing game ticks drive execution at a provisional 24 checkpoints/sec at 1x CPU, scaled by simulated CPU speed and shared allocation; slices capped to 48 checkpoints and one second of elapsed credit. Each active program reserves the existing 0.18 GB task RAM, with CPU contention through resourceTasks. Pause retains RAM but uses no CPU; resume/stop, independent task cleanup, immutable program snapshot, error reporting and no execution while paused. Minimize to continue other gameplay; closing Studio or logging out requires stopping/finishing. Runtime state is not saved/resumed, and completed virtual mutations are not rolled back. Current UI supports one active Studio run; manager supports up to four. No full debugger, executable packaging, events, remote adapters, offline progress or dynamic memory sizing yet. M18.07 local scope unchanged. Existing `.gvs` and v4 saves compatible.

### M18.10A — Launch inputs and visual debugging
Program inputs are declared text/number/boolean variables with typed source defaults. Launch overrides are runtime-only, validated before task admission; existing v1 projects remain compatible. The Studio Debug button starts paused; per-block breakpoint buttons are session/editor-only, including nested loops/functions. Step resumes for one scheduled checkpoint (an instruction or loop iteration boundary) and pauses again. Live output, call-frame variables and source highlight use detached snapshots; editor controls lock during active execution to preserve source mapping. Pause/resume/stop retain normal CPU and RAM behavior. No variable editing in the debugger, persistent breakpoint storage, executable packaging or remote command adapters yet. Existing save format unchanged.

### M18.11A — Packaged applications and Program Manager
Build app in Developer Studio creates a validated immutable `.gex` snapshot in `~/Applications`, with executable metadata; source defaults travel with it, launch overrides and breakpoints do not. Existing destination is never overwritten. Program Manager discovers local packages, supports opening a virtual path, typed launch inputs, independent concurrent jobs, pause/resume/stop and output. Terminal `run <file.gex> [name=value ...]` and `programs [open|output|pause|resume|stop] [id]` use the same local runtime and permissions. Quote arguments containing spaces using existing terminal parsing. Last eight completed runs retained in memory only. Package files persist via existing v4 saves; processes/history do not. No host executable or external installation, no custom GUIs, remote adapters, cross-project libraries or scheduler yet. No economy changes; fixed runtime limits remain provisional.

### M18.12A–C/E, 12D first slice — Waits and persistent active-play scheduling
Visual Wait accepts >0 through 1440 game minutes, yields without CPU, retains task RAM; pause freezes remaining wait, resume restores it, stop releases resources. Single-step across a wait resumes at the next checkpoint after the delay. Program Manager can schedule a packaged local application once, repeatedly (1–43200 whole game minutes), or on a connection epoch change; inputs are captured, the executable path is revalidated at launch. Up to 12 saved schedule definitions per profile, additive v4 state; enable/disable/remove controls, last launch/skip status. No same-task overlap, missed intervals coalesced, blocked launches skipped and reported; a one-time task is consumed on its attempt, not automatically retried. No execution while logged out, no restoration of live stacks, no initial connection event on reload. Future scheduled launches use the current valid executable at the chosen path; removing schedules does not stop already-running instances. Other event sources and deeper runtime/hardware work remain pending.

### M18.07B / 08B / 11B first slice — Local file tools, fault recovery and reusable functions
Visual GreyOS catalog adds readable path existence, bounded text append, single local file copy and move, sharing existing permission and metadata hooks. No overwrite, no recursive operations or remote adapters. Try / On error catches explicit language faults (invalid operands, missing variables/fields, invalid loop/wait inputs, Raise error) and assigns a message/path record. Engine budgets, unexpected adapter errors and cancellation are not recoverable; completed effects are not rolled back. Import functions copies all functions from a selected saved `.gvs` project, validates the merged program, rejects collisions and never executes the source entry point. Imported copies are editable and bundled with the destination; no live linkage or separate library format yet. Native and browser tests cover these paths. M18.07, 08 and 11 remain partial; timed operations and broader integration remain outstanding.

### M18.08C first slice / 11C–D — Timed operations, rebuilds and Explorer launch
Scheduled local copy/move instructions now yield a bounded CPU work phase (0.25–4 work seconds at 1x CPU, provisional), with pause/resume and cancellation, source identity/content/metadata and destination parent/collision rechecks at completion. Results remain branchable; no side effect before completion. Direct adapter fixtures remain synchronous; synchronous interpreter rejects timed yields. Rebuild app explicitly confirms replacing the existing valid owned `.gex`, checks identity/content, increments package revision, and preserves running snapshots; original packages without revision read as revision 1. Future schedules still follow the current valid package at their saved path. Local Explorer opens `.gex` files in Program Manager with typed inputs; no automatic execution and no remote launch. Existing v4 saves compatible. Broader asynchronous operations and resource balancing remain pending.

### M18.09B–C / 09D foundation — Dynamic program resources
Program RAM is modeled as 0.18 GB base plus 0.02 GB per started 8192 serialized character units beyond 8192, including source, live frames and retained output. Admission and growth share existing RAM capacity; clearing data or returning from functions releases excess at checkpoints. Growth denial is fatal (not recoverable); completed effects remain. Four-process cap replaced with RAM admission and a 64-process engine safeguard. If hardware/workload changes overcommit RAM, newest active visual programs stop first. Program Manager shows live/peak RAM. Timed adapter phases support cpu/gpu/net resource classes, use existing allocation rates, and pause restores phase type; actual current adapters still CPU only. Offline network phases do not progress. No GPU/network gameplay adapters in this pass. Values are simulated balancing parameters, not browser memory measurements. Previous browser CI failed at Chrome startup, not a game assertion; runner now reads an ephemeral debugging port from the temporary profile, allows longer startup, reports Chrome diagnostics. Full regression required.

### M18.07F / data library expansion — Text, collections and owned system views
Add 19 typed expression operations: trim/lower/upper, split/join, one-based slice, literal replace, scalar-to-text and decimal-text-to-number, record keys, immutable remove/merge, deterministic ascending sort/reverse/structural unique, sum/min/max/round. All use existing value, step and memory bounds; joins/replacements precheck expansion. Editor operand labels and arity share the interpreter catalog. Six additional read-only system instructions expose owned devices, owned hardware/process rows, installed packages, compute status and protection settings using existing GreyOS data sources. No NPC network discovery, remote session operations, external network or host access. Paged process/software views; no credential data, purchases or setting changes. Existing projects remain v1 and saves v4. Broader terminal integration remains outstanding.

### M18.07C/E — Observed network data and live session metadata
Manual fictional `arp` and `nmap` inspections now record bounded observation reports (32 reports, up to 128 entries each). Visual instructions list saved reports and read paged entries; timestamps and captured/total counts distinguish observations from live data. No new programmatic probes. Live terminal session instructions enumerate current non-router remote sessions, issue per-run handles, and read session identity, permitted folder entries and file metadata using existing exact session permission checks. Disconnection, power loss and network loss invalidate access; no session creation, credential handling, remote content reads, writes or automatic exploit dispatch. NetScope license enables read-only traffic totals and paged events. All data are virtual; no host or external network access. Existing v4 saves are additive. M18.07 remains partial.

### M18.02 / 10B / 12D — Grouped editor menus, duplication, checkpoint history and events
Developer Studio groups instruction and expression menus by purpose and duplicates a selected block including nested instructions as a detached copy, subject to existing validation limits. Breakpoints are not copied. Program Runtime retains the last 40 chronological checkpoints per run (path, evaluation count, phase); Studio and Program Manager show the history, with no variable-history snapshots or persistent process state. Saved schedules now also support new operator mail, non-info security alerts and new manual network observations. Event arrivals coalesce per tick; reading mail, old records, and reload do not trigger replay. Existing non-overlap and RAM admission policies apply; no new event payload or automatic network activity. v1 projects and v4 saves unchanged.

### M18.07F / 08C / 09D — Real simulated workload adapters
Add GPU-accounted descriptive numeric statistics (1–128 finite samples, population standard deviation), network-accounted service status requests limited to powered owned computers on the attached personal LAN, and paged read-only own mail headers/security warnings. Timed network operations may provide a trusted validity callback; a lost connection or removed/powered-off target resolves a branchable failure rather than stalling at zero bandwidth. Completion rechecks identity and attachment epoch. Existing CPU/GPU/network allocation, pause/resume/cancellation and resource cleanup shared. No external traffic or host GPU, no automated exploit, credentials or remote content access. Timing remains provisional. 33 system instructions; v1/v4 unchanged. M18.07 remains partial; 08C/09D have functioning workload adapters but further coverage and balance remain.

### M18.07F — Owned maintenance, compute management and structured data
Seven new system instructions: read own audit summary, enable existing protective settings (never disable), timed owned library updates, read compute quotes and history, gracefully stop repeating an existing paid compute cycle, and read licensed NetScope bandwidth samples. All reuse the authoritative game methods; no automated purchases or paid workload starts. JSON encode/decode expressions support local structured data round trips within existing value/text bounds, reject invalid and forbidden keys, and do not evaluate code. Terminal `programs history <id>` displays the existing bounded checkpoint history. Total catalog: 40 system instructions and 31 expression operations. Existing v1 source/v4 save compatibility; M18.07 broader gameplay coverage still partial. Hardware timings remain provisional.

### M18.07F — Record processing and application inventory
Add type inspection, fallback collection lookup, one-based structural list search (0 when absent), stable ascending/descending record field sort, plus read-only process/schedule/backup metadata instructions. No other process variables, launch inputs or backup contents exposed; use existing runtime and defense data. Catalog now 43 instructions and 35 expression operations. Player-facing text no longer repeatedly labels GreyOS as fictional; retain simulation boundaries in code comments and technical documentation. Existing generated messages/files in saved profiles are not rewritten. v1/v4 unchanged. Broader terminal integration remains partial.

### M18.13 — Graphical applications

Developer Studio's Interface Designer adds headings, text, typed inputs, action buttons, console output, dynamic values, tables and percentage indicators. Choose a responsive one- or two-column layout and component widths; inputs bind to declared variables, and buttons can run the main body or named functions whose parameters match declared input names. Function return values appear as `actionResult`; result panels read root variables. Build `.gex` packages, open in independent GreyOS windows from Explorer or Program Manager, and pin to the desktop. Up to eight windows and eight buttons per interface; existing runtime resource limits still apply. Explicit Remember inputs and Reset saved inputs store typed values per profile, path and revision; shortcuts follow the current valid package at a path. No live process restoration or host executable access. Terminal and schedules still launch the main body. Use normal virtual files for persistent program data beyond preferences.

### M18.14A — NPC automation

NPC workstations and home computers now include Work Planner or Personal Planner as appropriate. These appear in installed software and normal resource snapshots, and active users can produce a daily private report through a small trusted GreyOS visual program. The corresponding `.gex` package and report live in the resident's existing Desktop directory. Reports use the actual resident's role, employer or current personal goal. Modified executable files are not executed, and edited reports are not overwritten. NPCs do not execute arbitrary uploaded software. Existing activity schedules, filesystem permissions and saves remain in use.

NPC application selection is weighted by occupation and personal goals: accountants favor Ledger Desk, technical roles favor Developer Studio, and residents with active personal goals favor Personal Planner. The existing schedule and memory restrictions still apply.

### M18.14C–D — Scheduled financial utilities

Residential Personal Budget reports use the resident's own checking, savings and outstanding debt. Accounting workstations can run Business Summary, using the employer's operating balance, employee count and retained seven-day ledger totals. Both calculate summaries through the visual interpreter, generate private files, and have deterministic daily scheduled slots visible in resource snapshots. Power, memory, owner and role gates apply. Reports are read-only and do not perform transactions. Missed scheduled slots are not replayed; report contents reflect the actual ledger snapshot time.

### M18.14E–F — Resident software development and adoption

Technical residents using Developer Studio can author Task Board, a checklist application with actual `.gvs` source and `.gex` executable. Release timing is seeded and staggered. Direct contacts may install an independent copy on their home computer during a later Mail or Personal Planner session. Installed Task Board participates in ordinary app selection and resource accounting, and generates private goal-aware checklists. Modified packages are never executed or adopted; edited reports are preserved. Sharing is modeled as voluntary contact-based adoption, not a marketplace or automatic execution of arbitrary uploaded software.

### M18.15 — Integration and learning examples

New graphical windows require sufficient available RAM; completed graphical results expire with the existing recent-run history. Program Manager can clear saved input preferences even when the associated executable no longer exists. Developer Studio includes editable Calculator, Resource Dashboard and Software Inventory example projects. Load an example as an unsaved draft, inspect or change its blocks, run it, and explicitly save or build it. Examples use the same typed inputs, system-result checks and graphical components as ordinary player programs.

M18.15D integration hardening: event schedules ignore events predating creation or re-enable without suppressing existing tasks; missed NPC financial slots are not reconstructed with later ledger data. Program Manager preserves unsaved inputs on reopening the same executable and reconnects active graphical jobs when revisiting an application.

### M18 milestone handoff

The implemented M18 core, final integration audit, measured synthetic performance, known limitations and release verification checklist are documented in [M18-COMPLETE.md](M18-COMPLETE.md). `tests/run.sh` now includes a deterministic 500-device NPC performance fixture in addition to the existing full-world A/B and lifecycle tests. Timing is informational; state/log equivalence and snapshot reduction are asserted.


## Approved roadmap revision — December 2, 2026

Greyline is a living-world sandbox experienced through a computer. Emphasize the tools, abilities and methods through which players experience and affect the world, and the ways the world affects players through their computers. Eight guiding pillars: world simulation; computer simulation; hacking and security; software and automation; economy and commerce; personal progression; social simulation; emergent gameplay.

Owner-approved sequence supersedes earlier M19–M24 plan: M19 Living Internet II; M20 Advanced NPC Autonomy; M21 NPC & Hacker Relationships; M22 Independent Software Ecosystem; M23 Emergent Investigations; M24 Evolving Technology & Hacking; M25 Property & Infrastructure; M26 Advanced Defense; M27 Tutorial, UX & Polish; M28 Final Integration & Beta. Detailed scope remains subject to owner direction. No player-owned businesses without explicit approval.

M19.01: TownSquare public discussion boards, deterministic independent daily resident posts and limited replies, player participation, public search indexing. Only public city events and public directory fields; no private records or rival identity links. Additive v4 state, bounded retention, no global RNG consumption, no offline catch-up or economic effects. Initial reply text is board-specific, not semantic or relationship-aware; richer behavior deferred. Native and browser verification pending.

M19.02: TownSquare participation weights use existing sociability, occupation and contacts without publishing private traits or contacts. Topic-specific opinions use existing personality traits, with bounded keyword classification for player discussions; no semantic AI, private facts or invented firsthand experiences. Up to three replies to recent threads per daily step, no repeated resident replies per thread, no duplicate retained public event/business topics, recent activity ordering, public source links and search over replies. Posting cap persists independently of thread retention. Full regression scheduled after M19.05 and M19.10; existing automatic CI configuration unchanged.

M19.03: Consensus (consensus.net), tagline “Think independently. Together.” Public resident profiles, deterministic membership and daily posts, contact-weighted public likes/comments, optional player profile with bio, follow/unfollow, chronological feed and following feed, public Greple indexing, real employer website and directory links. No private contact graph, private mail, financial records, rival identity associations, or external network. Bounded 180 posts, 60 likes and 12 comments per post, 100 player follows and 10 daily player posts/comments. Additive v4 state; no global RNG, no offline activity replay, no economy or relationship score changes. NPC text remains templates, comments do not semantically interpret arbitrary posts. Full regression deferred to M19.05.

M19.04: LocalPost (localpost.net) public classifieds. Up to four independent resident notices per day, real resident and business links, seven-day expiry, search/categories, player wanted/community notices with withdrawal, and pre-addressed webmail contact. Used hardware listings are the live existing ReByte inventory; purchase uses rigBuy and the existing ledger, never duplicates stock or creates new money. No new paid services, job rewards, NPC purchases or player business ownership; notices are informational and email replies use existing mail behavior. Additive v4 state, bounded 100 notices, player posting limit three/day and eight active. Full regression deferred to M19.05.

M19.05: OpenPages (openpages.net), persistent personal websites and journals with seeded resident membership, daily bounded publication based on public events and occupational/personality themes, player site creation/settings and article publication/edit/deletion, linked Greple/GreyPages/Consensus navigation. NPC sites capped at 120, 12 entries per site; player 24 entries, three new per day, plain escaped text only. No hosting charges, new economy, private data or arbitrary markup. Midpoint fixes: ReByte listing read is pure with respect to sold-state; successful used purchase alone rolls the daily sold list. Native CI runs the complete existing tests/run.sh, including M19 tests, and existing browser job. Midpoint verification pending actual results.

M19.06: public business news and purchase-backed customer reviews. Individual resident purchases can generate optional reviews only after successful ledger transactions; ratings use the exact existing satisfaction calculation and sociability affects posting frequency, independent of the economy RNG. No reviews of clinic, legal or bank purchases. No reviews synthesized from aggregate/B2B revenue, no private amounts or ledger references published, no review-based reputation changes. Business sites include dated company catalogue announcements and separately attributed public business news, plus review averages and Greple indexing. Bounded 24 reviews/12 news entries per firm; closed firms removed on daily pass. No player review writing yet; existing tool purchases remain unchanged. Full regression deferred to M19.10; midpoint passed per owner.

M19.07: Stackline (stackline.net), public GreyOS technical Q&A and reference. Six topic categories, independently generated resident questions and up to two daily answers from technical employees/residents, player questions/answers and owner-only helpful-answer marking, searchable discussion and references. Instruction reference generated directly from SYSTEM_INSTRUCTIONS/SYSTEM_GROUPS; starter project names from EXAMPLES, no separate documentation catalog, no public package uploading or private NPC software access. NPC answers are curated topic suggestions, not semantic evaluation of user code. 90 questions, 10 answers each, six daily player posts; deterministic independent scheduling; additive v4 state. Full regression remains M19.10.

M19.08: Greple public search overhaul. Weighted whole-word/title/domain relevance, exact quoted phrases, site:host filter, explicit partial matches, nine public categories plus All, relevance/newest sort, 20-result pagination and query-aware excerpts. Live index adds public GreyPages people, retained Dispatch editions, Consensus public comments/player profile, author names on classifieds and technical Q&A, public review authors, dated content. No private inbox/account/contacts/credentials/Relay index; search remains a pure read, no persistent duplicate index. Query length 200, 24 tokens, deterministic tie order, all-term matches before partial for relevance. Native full regression remains M19.10.

M19.09: server-backed public web hosting and cross-platform sharing. Dedicated virtual networks for public internet platforms (including webmail/exchange login pages), DNS, HTTP service and forwarded port, persistent GreyOS server resources and public deployment manifest. Existing organizational HTTP targets preserved to protect live contracts; missing HTTP routes provision a dedicated server, excluded from workstation reassignment. Browser access and form submission gated by DNS, router/server power, port forward, HTTP service and deployment-file existence; search excludes unavailable hosts. Successful visits log only the host, never form values or query strings. Application data stays authoritative in existing subsystems; manifest identifies application, not a duplicate database. Relay retains special private routing in this pass. Consensus supports validated public article/question/discussion/business-news sharing by players and independent daily resident shares, with expired references labeled. No arbitrary URLs or private record sharing; no new economy, save version or dependencies. No automatic repair of disabled hosting routes. Full regression and integration audit deferred to M19.10.

M19.10: final integration code complete; native regression/browser gate pending observed CI results. Hosting availability fails closed for live unregistered hosts (Relay's private legacy route is explicitly exempt). Hosting cleanup precedes provisioning; same-day new firms and save reloads reconcile without repairing deliberate outages. Platform domains reserved for new worlds/businesses. Greple checks each host once per search; direct public reference lookups avoid rebuilding all article/question lists and respect source outages. Joining Consensus from a share preserves the share. Extended M19 regression covers purchase-backed reviews, technical Q&A, DNS/HTTP/power/manifest outages, no accidental recovery, public shares, save round-trip, and browser smoke. Existing active HTTP forwards retained; site data remains in existing application state, server manifest is not a separate database. No new dependencies or save schema version. Full suite remains mandatory at milestone close.

## Approved post-M19 roadmap — December 2, 2026
Owner confirmed M19 final regression passed and approved the revised remaining sequence: M20 Advanced NPC Autonomy; M21 Relationships & Digital Identity; M22 Independent Software Ecosystem; M23 Evolving Technology & Hacking; M24 Emergent Investigations & Opportunities; M25 Property & Infrastructure; M26 Advanced Defense & Adversaries; M27 Tutorial, UX & Polish; M28 Final Integration & Beta. M23 and M24 swap order. Ninth guiding pillar: player agency and expression (no classes). Software monetization and player-owned businesses require separate approval. M20 packages: 01 decision architecture; 02 persistent needs/priorities/goals; 03 memory/experience; 04 adaptive task selection; 05 independent computer purchases/upgrades; 06 purposeful internet participation; 07 software usage/automation; 08 business operations; 09 network/server administration; 10 long-duration integration/balance. Full regression at 05 and 10. Productive contract-free week remains a design target, not a completed capability.
M20.01: extracted existing NPC utility choice into a named decision boundary with exact jitter/threshold/tie semantics, one private latest outcome per resident and cumulative evaluation count; no new behavior, goal types, scheduling, finance mutations or public disclosure. Existing daily rotating slice and action callbacks remain authoritative. Hosting-only networks excluded from neighborhood access-point discovery and LinkLab selection. Additive v4 state, no dependency changes. Focused parity assertions added to existing runner; full suite deferred to midpoint.

M20.02: private persistent resident intent with four bounded domain slots (finance, career, social, technology), circumstance-derived priorities and stable targets. Migrate existing savings/debt/promotion goal targets; legacy p.goal remains a projection for older consumers. Goals complete from observed ledger/employment/hardware state or successful contact actions, pause under stress, supersede on debt/job loss, and wait seven days after completion before renewal. Owned home hardware only; no purchases yet. Modest +0.10 maximum priority-weighted utility bonus to already eligible aligned actions, no new financial actions or balance edits. Existing private planner and personal notes can reflect current priority using existing ownership/tamper checks. No public intent disclosure, no synthetic friendships, no new schedules/dependencies/save version. Full regression remains M20.05; personal interests beyond these concrete objectives deferred until behavior supports them.

M20.03: bounded private resident memory (24 life/action/achievement events, 12 recent vendor experiences). Observed employment/salary/stress transitions at existing resident decision cadence; first observation never fabricates history, stress hysteresis avoids repeated threshold churn. Successful/blocked actions and actual objective completion recorded, with a decaying maximum 0.08 repeat penalty for failed borrowing, contact and job search/change; essential withdrawal unchanged. Actual successful itemized purchases record decaying, smoothed vendor satisfaction (+/-12% maximum selection-weight multiplier, 30-day expiry); no purchase costs, transaction IDs, clinic/legal/bank experiences, or new economic actions retained. Existing personal notes can reference a recent life event or achievement, with existing file ownership/tamper protection. No public memory exposure or simulated friendship changes. Observed life transitions may miss intervening changes between evaluations; direct event hooks and richer memory deferred where needed. Full regression at M20.05; no new dependencies or save version.

M20.04: home computer app selection favors current active objectives with bounded relative weights; unchanged work/home hours, occupation-driven work apps, installed package and RAM gates, and scheduled financial reports. Routine cache includes effective goal kind and rejects goals newer than the sampled minute. Active home browser sessions can research real hosted public sites (hardware shops/classifieds, directory, technical community, social platforms, bank), using actual DNS/network availability; directed visits more frequent but not guaranteed, no fake searches or purchases. One private research observation per resident tied to objective creation, visible in existing tamper-protected personal notes, with correlated workstation/gateway/hosting logs. Goal-directed browsing/research only in current hour, never retroactively during catch-up. Existing general browser visits retain their original probability and now respect hosting status. No new dependencies, save version, schedules, economic actions or public memory disclosure. M20.05 will implement actual NPC hardware purchasing; full regression then.

M20.05: adult residents with active technology objectives may buy paid repairs or memory upgrades on their own home computer. Quote uses existing tech businesses, published repair prices and HARDWARE memory tiers with retailer price factor; actual checking-to-business ledger transfer, commerce sale and customer experience; no synthetic component stock, no use of player inventory, no external-world fallback. Require valid ownership/accounts, available seller hosting, low stress, two months checking and six months combined reserves after purchase, 14-day device cooldown; research modestly boosts eligible action utility but is not mandatory (avoids focus starvation). Quotes revalidated before transfer; hardware changes only after success. Condition restored to 100 or RAM target installed; persistent private last purchase and device log. Existing goals observe completion. Native midpoint regression required. Simplified NPC hardware remains distinct from player's assembly model. No dependencies/save version change.

M20.06: current-hour directed browser research visits can produce voluntary, bounded public activity on existing Consensus, Stackline and LocalPost. Contact objective may comment on a recent public post (existing contacts preferred without disclosing private graph), technology/career objectives may ask a curated technical question or post a generic recommendation request. Actual site availability, resident identity, existing membership where required, age, duplicate guards and existing post caps apply. Maximum six directed actions per day town-wide and one per resident/day, seeded 30% visit eligibility. No automatic disclosure of financial stress, balances, private records or personal history; ordinary background posting retained. No new economy or relationship scores; richer relationships remain M21. Native midpoint verification still pertains to M20.05 commit.

M20.07: active finance objectives can run existing trusted Personal Budget reports during actual home Personal Planner/Task Board use, subject to installed software, owner, power, RAM admission, current-hour and once-per-day guards; scheduled runs retain precedence. Existing Task Board is more likely to be selected with an active goal and its trusted checklist reflects the objective, without marking hypothetical tasks complete. No arbitrary code execution, new packages, duplicate transfers, or simulated progress from reports alone. Existing private ownership/tamper checks remain. Public distribution and monetization remain M22. No save version/dependency changes.

M20.08: NPC-owned nonbank firms compute a daily private operating plan from actual wage obligations, overhead, owner frugality and operating account balance. Existing owner draws cannot reduce operating cash below the plan reserve, and cash-conserving firms modestly raise existing optional B2B reserve (capped at $4,000). Established suppliers get a 15% selection-weight preference; only successful B2B transactions update supplier history and private latest order. Owner work notes can reflect the plan through existing file safeguards. Existing pricing, payroll, tax, bankruptcy, banking and revenue mechanics remain authoritative. No player-owned businesses or public disclosure of private plans. Numerical balancing provisional pending native long-duration regression.

M20.09: actual employed organization administrators conduct at most one service review per day during their current-hour active workstation sessions. Review real hosting availability and powered server count; correlated private routine logs. Staggered weekly preventive maintenance may patch one eligible powered server using existing security patch logic; skip pending incident response, alerts, and live-contract-pinned targets, revalidate jobs after actual changes. Staff directory requests no longer treat powered-off servers as available. Never restore deleted files, disabled power or closed forwards automatically. Public hosting operators without actual resident administrators remain on existing reactive maintenance; no artificial employee creation or advanced defense/recovery scope. No dependency/save version changes.

M20.10: final integration preserves M20.05 midpoint native+browser pass (Actions run 47113734018). Primary intent remains stable; deterministic one-in-three hourly activity slots can serve secondary active objectives. Four bounded per-domain research observations (legacy latest retained/migrated) prevent research starvation, expire after 30 days and are tied to objective instances. Private notes/planner use effective sampled purpose. NPC RAM pricing and retailer routing now match CircuitDirect new-memory catalogue; no external fallback and repairs retain real firm prices. Resident identity rechecked at hardware quote. Added exact task rotation checks and real Game/ledger purchase/save roundtrip plus bounded objectives, memory, research and nonnegative savings checks to existing multi-seed long regression. Final native/browser gate pending observed CI results; do not label milestone verified until both pass. No material scope expansion or save/dependency change. M21 richer relationships remains next after verification.

### M26 defensive backup foundation
M26 A/B verified at `2b344f98c32fb8e23af4f449c10b3d36f0de0fba`: standard native/browser regression 48170845385 passed. M25.4 publication 48169896581 at b54e040 passed. C (M26.06–08) implemented: versioned owned-home-file snapshots (4 per device, 12 total, 64,000 serialized characters per snapshot, 512,000 total archive, identical content deduplicated); stable persisted machine identity independent of reused LAN slot; legacy single backup adopted on first access, original primary adapter compatible. Recovery selects entire home or specific relative path, missing-only with explicit separate recovery folder for earlier/conflicting copies or cross-device recovery; no overwrite, privileged files, credentials or world/ledger state. Secondary owned devices require live private-network attachment and power. Local archive retained after ordinary equipment sale, cleared on liquidation; existing cloud policy unchanged. Optional daily active-workstation backup via existing defenseStep, no repeated catch-up; existing program schedules can use backupCreate and new backupDevice/backupVersions with existing execution-context checks, no unattended restore. Network & Security version/device/file selectors added. Focused retrieved-source fixtures 38 initial and 9 follow-up assertions passed, 10 changed files parsed and new module in offline manifest. Real Game fixture tests/m26-c.mjs added, standard native/browser checkpoint pending; no endurance until E. Next D incident-driven defensive contracts and balancing.

### M26 incident-backed defensive contracts
M26 C verified at `11d0d75154e56165df3e1f5f38dc5c3752a5d412`: standard native/browser regression 48173145073 passed. D (M26.09–10) implemented: actual retained NPC incident + documented administrator response + still-outdated operational public service with known fictional issue can generate an incident follow-up audit, prioritizing existing ordinary advanced offer slot (no extra population or contract slot), fully escrow-funded by current organization's operating account. $250–800 base reward, existing negotiation, one offer per case, five-day offer/two-day work window, no overlap with other jobs on same network when offered; incident pinned while active/open, independent review deferred during assigned follow-up. Requires fresh actual manual virtual service observation after acceptance, including sequence floor for same-minute observation, then existing authorized update and one payout. Revalidate organization/admin/funding/forward/operational state/service version; changed conditions cancel and refund via existing lifecycle. Private event and history retain observation ID and from/to versions, no attribution or invented evidence. Balancing retains six rivals, existing cadence, grace/cooldowns, consequences and response timers; persistent objective multiplier cannot raise the player's absolute target weight above its pre-M26 value; primary policy clears on device switch and all policies on liquidation. Focused retrieved-source fixture passed 22 assertions using narrow ledger/software stubs; 9 changed-file source syntax checks passed, offline manifest registered. Real Game D fixture added (actual NPC incident, command observation, ledger settlement, cancellation and save roundtrip). D is last feature block; combine D integration with E full parallel endurance/native/browser checkpoint. No separate production verification yet for M26; publish only after successful checkpoint. Manual balancing remains future playtest work; no arbitrary increases to threat rates.
