# M21 — Relationships & Digital Identity

Owner-approved principle: meaningful but optional relationship influence. No social progression requirements, mandatory allegiances, or player-owned businesses. Civilian identities and underground aliases stay separate unless connected by existing in-game evidence. Development directly on main.

| Package | Scope | Status |
|---|---|---|
| 21.01 | Persistent private relationship states | Implemented; regression pending |
| 21.02 | Formation, development and decay | Implemented; regression pending |
| 21.03 | Relationship-aware NPC communication | Initial recipient weighting and delivered-message/public-comment integration implemented; richer voice/context pending |
| 21.04 | Player-to-NPC relationships | Pending |
| 21.05 | Individual reputation and trust | Pending |
| 21.06 | Digital identities and pseudonyms | Pending |
| 21.07 | Hacker alliances and rivalries | Pending |
| 21.08 | Relationship-driven decision-making | Pending |
| 21.09 | Social consequences and optional opportunities | Pending |
| 21.10 | Integration, balance and regression | Pending |

First block: bounded directed resident records (familiarity, trust, interaction count, contact/decay days), seeded from existing contact arrays; family ties protected, former workplace ties fade gradually, new workplace acquaintances form during the daily social step. Existing contact arrays are projected for compatibility. NPC mail and public comments strengthen familiarity after successful publication/delivery; repeated contact is capped per pair/day. No public relationship scores, no player trust effects, no alias disclosure, no SLM dependency or save-version increment. SLM writing continues through the same delivery functions. Runtime work is sparse and daily/event-driven rather than all-pairs or every tick. Initial caps and decay rates require balance testing.

M21.7 final regression and publishing verified. M21.5 remains preserved; development order M21 → M22 → M21.5 → M21.6 → M23–M28.
