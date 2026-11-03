# Stimmyz Free / Pro v1.0 — Astra implementation package

**Date:** 2 November 2026

## Start here

1. Read `ASTRA_IMPLEMENTATION_HANDOFF.md` completely. It is the authoritative implementation contract and supersedes analytics/age-gate decisions from earlier prototypes.
2. Open `designs/Stimmyz_Pro_Prototype_Updated_Icon_and_Copy.html` in a browser for the interactive reference (all nine themes; simulated Pro and cap states; NOT a real Google checkout).
3. Compare the native result with `designs/01_pro_overview_vanilla.png` through `07_settings_pro_entry.png`.
4. **MANDATORY:** Read `IMPLEMENTATION_REPORT_TEMPLATE.md`. Fill it as `ASTRA_IMPLEMENTATION_REPORT_FILLED.md` against the real repository, showing DONE/PARTIAL/BLOCKED/NOT STARTED with evidence.
5. Fill `REMAINING_WORK_TRACKER.csv` as `REMAINING_WORK_TRACKER_FILLED.csv` and `QA_ACCEPTANCE_MATRIX.csv` as `QA_ACCEPTANCE_MATRIX_FILLED.csv`. Never guess completion or test results.
6. Deliver source changes, real test logs, release evidence and owner blockers in the same ZIP. **Do not publish or charge real money without approval.**

## Locked decisions

- FREE: 50 global occupied pad placements, three boards total including Main Stage, 100 unique Library sounds, all sound recording/import methods, trim/artwork/themes/manual ZIP backup, standard playback and master volume.
- PRO: €4.99 one-time Google Play non-consumable; no product-enforced capacity caps, per-sound volume/boost and repeat/loop options.
- BOTH: no advertising, no third-party usage analytics, no mandatory account, all existing pads playable immediately and offline.
- The Pro design's icon is the **real Stimmyz launcher image**. No “No ads” premium upsell; both tiers are ad-free.

## Folder layout

- `ASTRA_IMPLEMENTATION_HANDOFF.md` — product, technical, privacy, UI, billing and release specification.
- `QA_ACCEPTANCE_MATRIX.csv` — implementation acceptance cases and verification status fields.
- `IMPLEMENTATION_REPORT_TEMPLATE.md` — required detailed post-implementation report for ChatGPT / owner review.
- `REMAINING_WORK_TRACKER.csv` — workstream-level status board, including uncompleted owner actions.
- `designs/*.png` — approved visual references of Pro, paywall dialogs and settings.
- `designs/*.webp` — app icon and brand artwork extracted from earlier approved prototype.
- `designs/*.html` — full self-contained interactive nine-theme prototype (simulated purchase only).
- `reference/SOURCE_AND_SUPERSESSION.md` — snapshot/prototype chronology and limitations.
- `FILE_SHA256.txt` — integrity digest list.

**Do not copy the design HTML into production.** Build these views natively. Some prototype-only demo controls and sample counters intentionally differ from real app implementation.
