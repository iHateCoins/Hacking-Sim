# V14 research handoff — V14.3.2

## Frozen architecture
- LFM2.5 1.2B QAD Q4_0 model and existing verified model chunks, no model change.
- Wllama V4 WebGPU with proven CPU fallback, existing persistent offline pack, one active inference job.
- Simulation owns authors, recipients, public targets, facts, publication time and actions. Model supplies text only.
- Five channels: private mail, journal, planner, Consensus post, Consensus comment.
- Unique-resident daily target: >=25% SLM, <=25% supplemental procedural, combined goal >=50% where capacity permits.
- Automatic budgeting remains wall-clock duty, not hardware utilization. No new mandatory thermal cooldown.

## Evidence entering final release
- Desktop RTX 3080 and iPhone Safari verified GPU offload.
- V14.3.1 owner iPhone held-out run: 100 completed generations, no inference errors, 17 layers offloaded, one CPU inference thread. Average about 5.16 seconds; owner reported warmth after approximately 50 generations, not excessive heat. Thermal cause not instrumented.
- Manual review: useful writing but imperfect grounding; original 90% strict quality gate not conclusively met. Automatic screening is not a semantic truth oracle.
- V14.3.2 corrects planner false positives, reduces unrelated email context, strengthens sender ownership, bounds title-only comments, and detects selected unsupported activities and reply-shaped standalone posts.
- Prior prompt modes remain selectable; repeating the same 100 cases after refinement is comparison, not a new independent holdout.

## Final research validation
1. Verify release workflow and offline pack update; retain existing weights and research profiles.
2. Run playable V14.3.2 on normal game speed, automatic backend and adaptive budget; export coverage diagnostics after two completed days on PC and iPhone when practical.
3. Check actual published unique residents, per-channel results, stale drafts, misses, rejection reasons, timing and responsiveness; reload a save to verify no duplicate publication.
4. Optional repeat 20/100 suite to verify quality corrections. Do not confuse benchmark generation capacity with actual gameplay coverage.

## V15 production integration (not authorized by this handoff)
- Replace research-only build injection with maintainable production modules and entry points.
- Make model a standard cached game component per owner decision. Reuse unchanged chunks; verify offline startup, incremental update and recovery. Preserve playable non-inference mode.
- Migrate existing main saves non-destructively; existing history must not be overwritten. Verify production and research storage boundaries.
- Review runtime/model licensing and distribution notices; verify full game regression, real inference, session lifecycle and failure recovery.
- Document quality-gate status and any residual limitations explicitly; obtain owner approval before merge. Resume M21 after production integration, not a new model-selection project.
