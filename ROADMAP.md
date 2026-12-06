# Greyline — Consolidated development roadmap

Last reviewed December 6, 2026. Baseline [733843e](https://github.com/iHateCoins/Hacking-Sim/commit/733843e908a869ff010ed2bf535e247b6cf0d0b3).

The owner-approved sequence is M23–M28. The detailed packages below preserve the December 6 discussion as a proposed scope, not blanket approval of every feature. This is the current forward roadmap; historical README and individual milestone notes remain for reference. Update status, decisions and next checkpoint as development proceeds.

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
| M23 | Programming, Hacking & Evolving Technology | Next: design review |
| M24 | Emergent Investigations & Opportunities | Planned |
| M25 | Property & Infrastructure | Planned |
| M26 | Advanced Defense & Adversaries | Planned |
| M27 | Tutorial, UX & Polish | Planned |
| M28 | Final Integration & Beta Readiness | Planned |

10 of 16 tracked milestones since M17 have reached baseline implementation; this is a milestone count, not an estimate of effort. M22 regression [47690637001](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47690637001) and publishing [47690636971](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47690636971) passed. M21.5 regression [47695947889](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47695947889) and publishing [47695947905](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47695947905) passed. M21.6 regression [47698557115](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47698557115) and publishing [47698557116](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47698557116) passed. Physical iOS and extended gameplay validation are still open.

## Design constraints

- Persistent, seeded living world; facts and consequences arise from actual simulated state.
- Player agency and expression, no classes or mandatory social progression. Reward ingenuity and preparation rather than grind.
- Realistic-adjacent fidelity; immediate dependency failure is intentional. No loaded-memory simulation.
- Unified civilian identity across ordinary services; underground alias identity is independent unless connected by legitimate in-world evidence.
- NPC local model supplies voice, not authoritative facts or decisions. PC inference performance takes precedence over phone coverage. Mobile maximum 25% duty, 20-second minimum rest, two CPU threads; physical thermal behavior unverified.
- All networking, code execution, software and financial mechanisms are simulated. No real targets, native execution or host API access.
- No player-owned businesses or software monetization without explicit approval. Broader authored publishing remains proposed.
- Preserve v4 saves where practical, bounded resources, offline operation and existing architecture. Avoid unnecessary dependencies and refactors.
- Work directly on main per owner direction, inspect current head/CI first, use substantial coherent blocks, focused checks during development and full regression at midpoint and end. Record actual test status and remaining limitations. Do not wait for intermediate player testing unless a material decision depends on it.

## M23 — Programming, Hacking & Evolving Technology

**Goal:** Make programming a legitimate alternative to repetitive manual tasks, rewarding ingenuity without bypassing the simulation's permission, discovery or resource rules.

| Package | Proposed scope |
|---|---|
| M23.01 | Shared terminal and programming instruction architecture |
| M23.02 | Expanded programming instruction library |
| M23.03 | Interactive program input and output |
| M23.04 | Native text-based programming language |
| M23.05 | Visual and text programming interoperability |
| M23.06 | Player-created terminal commands |
| M23.07 | Execution within authorized virtual sessions |
| M23.08 | Structured results and error handling |
| M23.09 | Reusable libraries and imports |
| M23.10 | Inspectable built-in software source |
| M23.11 | Software portability and compatibility |
| M23.12 | Player-authored utilities and distribution |
| M23.13 | Evolving software versions and simulated vulnerabilities |
| M23.14 | Expanded NPC software development |
| M23.15 | Programming documentation and references |
| M23.16 | Integration, balancing and regression |

M18 already provides visual programs, functions, loops, custom interfaces, scheduled execution, .gex packages and bounded CPU/RAM/GPU/network accounting. The current program-library and program-system mainly expose local operations, owned-device views and existing-session metadata. M22 provides versioned service packages, official archive downloads, functional dependencies, maintenance and a limited NPC utility catalogue. Reuse these foundations, not competing systems.

Proposed architecture: visual editor and text editor compile to a shared validated program representation, executed by the existing resource-accounted GreyOS runtime. Applications, commands and scheduled tasks reuse the same engine. A text syntax and source/library formats are design decisions for review, not approved implementations. All operations remain virtual; never expose native execution, host filesystem/network access or actual attack tools. Preserve existing session identity, authorization, visibility, resource limits and cancellation. Do not grant programs special privileges.

Example tools: discovered-device inventories, virtual system health monitors, backup/file synchronization, evidence organizers, custom terminal utilities, financial and hardware management, scheduled routines using permitted in-game interfaces.

Technology lifecycle: virtual release -> gradual NPC adoption -> discovery of simulated weaknesses -> technical community information -> updated release -> gradual administrator adoption. Keep fictional technology and knowledge internally consistent; no real vulnerability database. Broader community publishing should reuse existing validated packages and catalogue infrastructure. Paid distribution and player businesses require separate approval.

## M24 — Emergent Investigations & Opportunities

**Goal:** Make the living world itself a source of unscripted gameplay and meaningful opportunities, including outside accepted contracts.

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
| M24.10 | Integration and regression |

Derive cases from actual persistent events, NPC needs, relationships and organization state. Reuse existing contracts, escrow, public/private information boundaries and evidence systems. A relationship between employees of competing firms is not evidence of wrongdoing. An investigation might begin with an actual record discrepancy and discover an innocent explanation; outcomes must reflect corroborated evidence rather than assumed guilt. Avoid invented incriminating facts, automatic private-data disclosure or compulsory social progression.

## M25 — Property & Infrastructure

**Goal:** Give accumulated wealth long-term usefulness through capability, capacity and infrastructure progression rather than artificial character levels.

| Package | Proposed scope |
|---|---|
| M25.01 | Expanded housing market |
| M25.02 | Property ownership |
| M25.03 | Equipment and infrastructure capacity |
| M25.04 | Multi-computer environments |
| M25.05 | Server racks and dedicated servers |
| M25.06 | Expanded private network management |
| M25.07 | Internet connection tiers |
| M25.08 | Electricity and operating costs |
| M25.09 | Hardware maintenance |
| M25.10 | Infrastructure resource balancing |
| M25.11 | Long-term economic progression |
| M25.12 | Integration and regression |

Extend existing homelessness, rental housing, wired internet, component assembly and dedicated computing systems. Proposed progression: worn laptop and nearby Wi-Fi -> rented studio and desktop -> larger residence and multiple devices -> server racks and dedicated workloads -> advanced personal infrastructure. Reuse existing ledger, hardware condition floor, resource accounting and recurring expenses. Property ownership and expanded capacity rules require design review; no player-owned businesses.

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

**Goal:** Make Greyline approachable to a new player without imposing a single career path.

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
| M28.06 | Save compatibility and recovery |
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

Start by reviewing M23 against current program-library.js, program-system.js, visual-program.js, program-runtime.js, program-package.js, commands.js and the M22 software modules. Do not begin implementation until owner direction is clear. Prefer a shared runtime and incremental integration over parallel execution engines. Owner is playtesting the current build; findings about contract variety, rewards, living-world activity and mobile behavior may change priorities. No new code changes in this documentation handoff.
