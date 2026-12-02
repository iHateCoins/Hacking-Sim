# M18 — Visual programming and independent software ecosystem

Status: feature implementation complete; release verification recorded separately. Baseline audited: `aadc37fcb1ea43f2c677249ab5c4b3051c36356c`. Owner reported the baseline regression looked good on December 2, 2026.

## Delivered scope

| Workstream | Delivered behavior |
| --- | --- |
| M18.01–06 | Bounded typed visual language, variables, branching, loops, functions and recoverable faults |
| M18.07 | Explicit GreyOS instruction catalog and structured expressions; no arbitrary terminal dispatch |
| M18.08–09 | Cooperative execution, timed workloads, CPU/GPU/network sharing, memory admission and cancellation |
| M18.10 | Breakpoints, pause/resume, step and bounded history |
| M18.11–12 | Versioned executable packages, typed launch inputs, clock/event schedules and no overlapping instances of the same schedule |
| M18.13 | Eight graphical component types, one/two-column responsive layouts, event handlers, separate windows, explicit saved inputs and shortcuts |
| M18.14 | Role/goal-aware NPC software, trusted report utilities, read-only finance summaries, scheduled activity, resident-authored Task Board and contact-based adoption |
| M18.15 | Lifecycle hardening, editable starter projects, regression fixtures and performance checks |

The existing v1 source/package formats and v4 save version remain. Applications do not access host resources. NPCs execute bounded trusted templates, not arbitrary player uploads. No player business or marketplace was introduced. Application preferences are explicit input values rather than persistent execution stacks. Wider terminal library expansion and richer UI design are future enhancements, not acceptance gates for the implemented core.

## Final integration audit

- Interpreter: validates program format, instruction/expression operands, input types and interface data. Bounded steps, collections, memory, calls and history. Function button entry points use existing interpreter.
- Package/UI lifecycle: local executable checks, stale package detection, explicit rebuild, path-based shortcuts, revision/content-specific remembered inputs, active-window RAM admission, process retention and manager navigation.
- Runtime/schedules: admission and release, cancellation, waiting/paused jobs, per-task creation/re-enable event floors, missed intervals coalesced, no execution stack serialization.
- NPC activity: deterministic seeded selection, cached routine snapshots, owner and employer checks, finite daily report runs, current-hour finance scheduling, private file creation and protection of modified/public reports, contact-based independent copies.
- Compatibility: additive state; no save-version bump or new runtime dependency.

Known limitations: browser visual/device testing is a separate gate; synthetic timing is not a full-city frame-rate measurement; NPC scheduling uses lightweight resource estimates and a bounded trusted template interpreter. Ledger reports summarize retained entries only.

## Verification record

The owner reported regression success at the audited baseline. No GitHub combined status or workflow result was available to independently confirm it. Direct GitHub clone failed DNS resolution in the review environment.

Independent isolated JavaScript execution of the retrieved baseline modules (import/export adaptation, not native Node ESM): all 118 existing visual-language assertions passed using an equivalent assert.ok shim. Work Planner, Business Summary and Task Board returned expected outputs in 18, 41 and 39 interpreter steps respectively.

Synthetic 500-home-device, 24-game-hour benchmark: 48,000 uncached snapshot calculations vs 12,518 cached (73.9% fewer); 980 ms vs 598 ms in one isolated run, identical serialized world state and 500 financial reports each. Timings are informational and hardware-dependent. The new native `tests/m18-performance.mjs` reproduces the workload and additionally compares routine logs, with a deterministic >50% reduction threshold. The existing full-world A/B in `tests/balance.mjs` remains in the runner.

Final-pass changes include private-file guard hardening and the native performance fixture. Run the following on the final commit before marking release verification complete:

```sh
bash tests/run.sh
```

Run the repository's existing browser regression page as described in README, plus manual narrow-screen window/shortcut checks. Record exact final commit, output, timings and browser result. Do not infer pass status from a committed test or an earlier baseline result.

## Suggested future work

Additional game-specific instruction library expansion, richer graphical layouts, and more diverse NPC authored software can be planned independently of the completed M18 core. Preserve the bounded interpreter, existing permission checks and deterministic world simulation.
