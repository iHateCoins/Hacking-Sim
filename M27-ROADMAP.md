# M27 — Tutorial, UX & Polish

Owner approved December 8, 2026, including POS Wiki. M26 regression 48175889179 passed all eight jobs at 175793bf39bb16e8f18b34a70c068592cad5fd1c; production 48177428455 passed at e091c2408133e211643c08c4072019c220308ea7.

| Block | Packages | Scope |
|---|---|---|
| A | M27.01–04 | Audit current introduction; shared state-aware guidance; optional introductory sequence; skip/resume/reset/completion. |
| B | M27.05–08 | Bounded mentor correspondence, contextual guidance, POS Wiki, integrated terminal reference. Standard native/browser checkpoint. |
| C | M27.09–12 | Method curriculum, editable examples, error explanations, practical automation/publishing examples through POS Wiki and MAD Studio. |
| D | M27.13–16 | Application consistency, actionable errors, prioritized notifications, friction/recovery review. Standard native/browser checkpoint. |
| E | M27.17–20 | Accessibility/settings, desktop improvements, mobile keyboard/touch/viewport, restrained visual polish. |
| F | M27.21–24 | Fresh-player scenario, experienced-player bypass, offline/save/load/usability, full endurance and publication. |

## Requirements

- Use actual M25 coffee shop Wi-Fi → rental garage → mentor invitation → Accomplice → beginner work. LinkLab is optional after access. No separate tutorial world, new rewards, artificial locks or mandatory steps. Guidance recognizes actual accomplishments and setbacks; skip affects guidance only. Proposed introductory target 20–40 minutes, not an enforced timer.
- Four optional learning categories: getting started, independent operator, infrastructure, specialization. No levels or XP. Preserve existing career choices and legitimate alternative workflows.
- Mentor messages use legitimate in-world knowledge, bounded cadence, existing identity/invitation and optional identity exercise. LLM voice only, procedural fallback. No private world state or contract solutions.
- POS Wiki desktop shortcut opens existing browser at proposed local address help.pos.local. Bundled wiki available offline and on restricted coffee Wi-Fi; no external host/service. Search, categories, crosslinks, normal history/bookmarks and context links. Consolidate Prestige OS, terminal, Method and MAD Studio/Madness documentation. Generate reference from existing registries where practical; retain quick in-app help. Link editable lessons to actual Studio/runtime. Twelve proposed lessons: basics, variables/arithmetic, conditions, loops/lists, functions, input/output, virtual files, utilities, interfaces, libraries, automation, publishing.
- Actionable truthful errors and shared UI. Critical alerts persistent; important retained; informational brief; passive stays in app. Group repeated notices; mute noncritical. No hidden information.
- Desktop first, usable mobile; text scaling, reduced motion, focus, contrast and non-color status. No full redesign. Physical iPhone verification requires owner participation.
- Focused checks within coherent blocks; standard native/browser at B and D only; F all eight endurance jobs and production. No coverage removal or mandatory intermediate manual gate. Fresh/current-schema saves roundtrip; no legacy migration priority. No new core simulation systems, rival population/cadence changes, major balance changes, language expansion, multiplayer or broad refactor. M28 remains beta validation.

## Initial A audit

Existing onboarding is split among terminal welcome, tutorial command, fresh README and M25 domain gates. Use a shared read-only guidance projection and persist opt-out separately from progress, which derives from real gameplay. Preserve explicit contract help and ordinary gates. First contract completion ends automatic intro guidance; explicit help remains available. Status/skip/resume/reset do not refresh contracts or mutate the economy. Graphical presentation and recovery coverage remain to implement. Initial scope approval; tests pending.

## Initial implementation checkpoint
Shared onboarding projection and skip/resume/reset/status commands integrated in js/onboarding.js, js/commands.js and js/main.js. Automatic welcome guidance ends after first completed contract; explicit help remains. State preference included in existing root snapshot, no new schema. Offline manifest and native fixture tests/m27-a.mjs registered at 45cae837fb3ce099e7dba6ff13c0762f31a8350d. Fixture covers fresh profile, coffee/garage/alias progression, persisted skip, no economy/offer mutation, completion and recovery. Completion count is simulated in the fixture, not a real completed playthrough. No verified runtime result yet. Next: finish graphical optional onboarding, then B POS Wiki/mentor/context guidance before requested standard checkpoint.

## A / initial B checkpoint
Block A source implementation now includes optional Start > Getting started, state-aware navigation to existing apps, and persisted toggle. Source baseline e8052331. Initial B POS Wiki at help.pos.local is read-only local browser routing before online/restricted checks; includes ten searchable articles, registry-derived terminal/Method reference, MAD guide and examples, normal browser history/bookmarks, local traffic exclusion, desktop launcher with one-time default pin, and MAD Studio Wiki link. Existing in-app quick references retained. Wiki native fixture registered at 417a6e64. Not yet complete B: mentor correspondence expansion, progressive contextual links/coverage, richer article navigation and browser integration fixture remain. Block A regression 48211800095 browser passed but native failed new skip-state assertion; retrieved source appears synchronous and correct, fixture now awaits the command and reports actual persisted state without weakening assertion. B partial regression 48212196500 browser focused checks failed legacy exact six-pin assertion; updated to include approved POS Wiki, preserving exact order and pin behavior. Latest correction 6729479ee871beb7e76ac6ceff816b0aa6c9518e; replacement verification pending. M27 has not passed a checkpoint; no M27 release acceptance or physical device claim. M26 remains last verified milestone. Combined tree creation was rejected by GitHub; sequential file commits were used. Continue regression diagnosis and remaining B work before standard checkpoint.
