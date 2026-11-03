# Stimmyz v1.0 — Free / Pro monetization implementation handoff

**Prepared:** 2 November 2026  
**For:** Astra / Android engineering  
**Status:** **Owner-approved product direction and UI reference; implementation required. Not authorization to submit to Google Play.**  
**Application:** Stimmyz, Android-only, Expo SDK 57 / React Native 0.86 in the **31 October Astra snapshot**; Astra must check the actual latest repository before modifying anything.  
**Design reference:** `designs/Stimmyz_Pro_Prototype_Updated_Icon_and_Copy.html` (self-contained, interactive, **not** checkout code).

## 0. Astra: read this first

Implement the newly approved **free soundboard + €4.99 one-time Stimmyz Pro** model end to end, including Android-side entitlement enforcement, Google Play one-time product purchases, restoration, non-destructive handling of tier limits, integrated purchase UI, removal of optional product analytics, and release testing. Start from the **current real repository and owner's latest changes**, not by overwriting it with any historical audit ZIP. Use the packaged HTML and screenshots as **visual references** (spacing, copy, themes, icon and interaction), and implement in the current React Native architecture, **not via WebView**.

**Critical product principle:** A sound needs to play the moment the user wants it. No purchase check, ad, network request, modal, paywall, login, or upgrade banner may block launching the app's soundboard or tapping an existing pad. **Audio playback must remain fully usable offline.**

**Allowed now:** source changes, local builds, unit/integration tests, Play Billing sandbox test preparation, deterministic mocks, mock product data, release documentation.  
**Owner approval required before:** creating/changing live Play product settings or pricing, charging real money, credentials access, remote provider mutations, live website publication, signing with owner's key, tester distribution, Play submission, permanent/irreversible changes, or any backend deployment. Do not request keystore passwords or Google Play credentials through chat.

**Handback must contain working code and evidence, not only recommendations.** Mark work `PASS`, `FAIL`, `BLOCKED`, or `NOT TESTED`; never present simulated purchase or historical candidate tests as proof of the new billing release.

### Source-of-truth hierarchy

1. Current repo, product data model, native Android settings, existing real user storage migrations and tests; `AGENTS.md` if present.
2. **This handoff's decisions** for Free / Pro pricing, restrictions, privacy strategy and non-interruption.
3. Latest Pro interactive HTML and preview screenshots in `designs/` for the **appearance of the new surfaces only**.
4. Prior Astra P0 engineering review (31 October) for historical architecture, privacy/off shipping policy, backup and native-audio behavior; reverify against current commit. **Do not treat October 31 unsigned artifacts as a monetized release.**
5. Historical onboarding/age analytics mockups are **superseded** for this no-analytics release. The Pro prototype's welcome and privacy-copy reference must not be interpreted as permission to reintroduce the analytics questions.

---

## 1. Approved product and business decisions

| Product rule | **Free** | **Pro** |
|---|---|---|
| Price | €0 | **€4.99 one-time lifetime entitlement** (EU reference price; display real localized Play price in production) |
| Pad placements | **50 total across all boards** | No paywall cap; physical device/storage/performance limits remain |
| Boards | **3 total: Main Stage + 2** | No paywall cap |
| Library | **100 distinct saved sound records** | No paywall cap |
| Device-playback audio capture / microphone / file import | Yes | Yes |
| Trim, selected artwork, library management, themes | Yes | Yes |
| Basic play-once, quick soundboard access, master volume | Yes | Yes |
| Per-sound volume / boost | No new configuration; Pro-only | Yes |
| Custom repeat count / looping | No new configuration; Pro-only | Yes |
| Manual ZIP export / import / restore | Yes | Yes |
| Ads, rewarded ads, third-party behavioral analytics | **None** | **None** |
| Account, subscription, recurring charge | **None** | **None** |

**Pro positioning:** “Make room for every moment.” “One payment. Yours for life.” The benefit is **space and advanced playback**, **not** removing advertisements. **Do not show “Ad-free” as a Pro feature.** The actual Stimmyz application icon is the Pro hero icon.

**Unlimited** means *no product-enforced capacity cap*, **not** infinite physical storage or unlimited memory. Do not add unapproved user-facing limits to Pro; use normal technical guards for failures, disk/memory exhaustion, file-size validation, etc.

### Scope exclusions for v1.0

No banner/interstitial/rewarded ads, AdMob SDK, PostHog or substitute usage analytics, analytical age-gate, mandatory user account, external sound ingestion from YouTube/TikTok, subscriptions, consumable slot packs, pay-per-clip purchases, separate Pro-only themes, premium backup, cloud audio upload, new login/backend unless explicitly justified and authorized.

**Google Play targeting remains independently required.** Removing analytics-specific age confirmation does **not** remove accurate Play target-audience / content rating / purchase-related responsibilities. Do not promise a GDPR exemption; keep privacy policy and Play Data safety accurate.

---

## 2. Exact limits and counter semantics

### 2.1 Pad placements

`padPlacementCount = count of occupied pad slots across all persisted boards` (not library sounds, empty grid cells, visible-page tiles, or maximum physical grid capacity).

- Reusing **one library sound in three pads** costs **three** pad placements, while using **one** library slot.
- An empty slot costs zero. Reordering, renaming, replacing the sound *within an occupied slot*, moving an existing pad, editing presentation, or removing a pad must not trigger the paywall.
- If at 50/50, **creating** another occupied slot is blocked for Free; every existing pad remains playable. Saving a sound **without assigning it to a new pad** remains possible if under the library allowance.
- Count and enforcement must occur against authoritative persisted state, **not a UI counter alone**. Prevent concurrent quick-add, duplicate requests, restore, and cross-screen races from bypassing the limit.

### 2.2 Boards

- Three free boards in total, including the default. Suggested display name: **Main Stage**.
- Default board retains its stable internal ID. If a current install uses `Main`, migrate **only the untouched/default display name** to `Main Stage` if safe; do not overwrite user-renamed names or reinterpret IDs in exports.
- Main Stage exists permanently as the initial board, but can be renamed by the user. Do not delete user boards or reorder their saved data as part of the rename.
- Attempting to create board #4 opens the **board-limit** UI. Rename/switch/edit/delete existing boards without a paywall.

### 2.3 Library sounds

- 100 **distinct saved sound records**, independent of how many pads reference them. No charge for placing already-saved content in a different pad, aside from the pad counter.
- At 100/100, saving a new distinct sound must present an **actionable** library-full explanation with **Manage my library** or Pro upgrade. Edit/trim/rename/replace an already saved sound without consuming a new slot.
- Avoid initiating lengthy capture/recording **only to discover the save limit after the user's effort**: preflight when possible. If late state changes make completion over-limit, preserve the unsaved draft safely so user can delete/swap or explicitly discard; do not silently lose a recording.
- Replacing/deleting a library sound must use the app's existing referential-integrity semantics. No dangling pads or unintentional deletion of externally imported originals.

### 2.4 Over-limit and restore behavior — non-destructive

**No paid status transition may delete, truncate, overwrite, or corrupt previously saved sounds, artwork, boards, pad arrangements or backup archives.**

- If existing local data, import, or manual ZIP restore contains **more than free limits**, allow the user to access/play/manipulate **existing** data and perform deletions, replacements, exports, and safe edits; block only **net-new** excess creation while on Free.
- If a Pro purchase is refunded, voided, or otherwise revoked, **preserve all stored data**. On downgrade, immediately stop offering Pro-only configuration, but keep stored Pro settings intact for possible repurchase. Free playback uses standard play-once / unboosted behavior for future triggers while entitlement is definitively Free; never stop a pad that is already playing during an entitlement update.
- On renewed Pro entitlement, previously stored premium playback settings should become available again. Do not write a destructive migration from Pro to Free.
- Offline verification uncertainty is not proof of revocation: apply the explicit bounded cached-entitlement policy below; don't destroy or reset the user's state on a network outage.
- Manual ZIP exports remain available at all tiers, even at/over limits. Restore should preserve records and report a clear **over-limit Free** state, not partially import a ZIP or delete data to enforce a quota.

---

## 3. UI design — use packaged screens 1:1 where relevant

**Visual system:** Existing nine light/dark theme tokens, layout, app typography, spacing, rounded surfaces, navigation and current official app icon. No separate UI framework or styling language. Focus behavior and TalkBack accessibility must be native.

### 3.1 Stimmyz Pro overview — `designs/01_pro_overview_vanilla.png`, `02_pro_overview_grape.png`

- Entry points: quiet **Stimmyz Pro** row in Settings; optional subtle upgrade link from Library/capacity info; contextual gated-action dialogs.
- Top back control, compact “STIMMYZ PRO” heading, **actual launcher icon** in hero, main copy **“Make room for every moment.”**, supporting copy about space and per-clip control.
- Purchase card: **ONE-TIME UNLOCK**, **“One payment. Yours for life.”**, displayed **localized store price** (prototype shows **€4.99**).
- Four core benefits: **Unlimited pad placements**, **Unlimited boards & library**, **Per-sound volume & boost**, **Repeat & loop playback**.
- Reassurance: capture methods, trimming, artwork, themes and ZIP backup remain Free.
- Actions: **Unlock Stimmyz Pro · [localized price]**, **Maybe later**, **Restore purchase**. All must work for screen readers.
- For existing Pro owners show **Pro active** state, gratitude, and available benefit list, not another purchase checkout.
- **Do not** list “No ads” or “Ad-free” as a Pro-exclusive benefit. Neither tier ever displays ads.
- In native app if product fetch fails, never display an invented stale price; show a non-purchasable explanatory state and retry, with normal Free functionality unaffected.

### 3.2 Contextual limit dialogs

| Trigger | Title | Details / counter | Secondary path | Primary path | Preview |
|---|---|---|---|---|---|
| Add occupied pad #51 | **Your soundboard is full** | 50 of 50 free pad placements | **Manage my pads** | Upgrade | `03_pad_limit.png` |
| Create board #4 | **Room for another board?** | 3 of 3 free boards | **Use my existing boards** | Upgrade | `04_board_limit.png` |
| Save unique library sound #101 | **Your library is full** | 100 of 100 free sounds | **Manage my library** | Upgrade | `05_library_limit.png` |
| Change per-sound volume/boost, repeat/loop on Free | **Fine-tune every sound** | Advanced playback is a Pro feature | **Keep standard playback** | Upgrade | `06_locked_playback.png` |

- Show only on an **explicit attempted gated action**, not opening the app, switching boards, merely viewing the library, entering the editor, playing a pad, or during recording/playback.
- Dismiss is always possible by close icon, Back, or an equivalent secondary action. Keep focus in dialog, restore focus on close, and never queue repeat modal pop-ups for rapid taps.
- Secondary routes must actually work; e.g. **Manage my library** should navigate to Library rather than just dismissing if the current architecture can do so. Avoid traps, hidden Close controls, pre-checked purchase consent or guilt wording.
- Do **not** show paywall when the user can legally replace an occupied slot / edit existing saved content instead of creating new capacity.

### 3.3 Settings and Advanced Playback

- A small Pro entry plus precise live counters: `Pads 25 / 50`, `Boards 3 / 3`, `Library 36 / 100` **illustrative numbers only**. Never hardcode sample counters.
- Keep general **master volume** Free. In sound-specific playback options, display the *locked rows* for Free, and functional per-clip volume/boost/repeat controls for Pro.
- No play-blocking overlay on pad grid; no toast obscuring the pad while it is being tapped. Existing quick-play, protected-hold, loop playback (for legitimate Pro owners), grid pages and visual progress behavior must not regress.
- Retain **About → Open-source licenses** in a separate screen as covered by the previous license compliance handoff. Do not clutter Settings with the hundreds of package notices.

### 3.4 Welcome and privacy after removing analytics

- Keep a lightweight **Welcome → Open my soundboard** for new installs if onboarding is still desired. Do not ask users to opt in/out of an analytics service that doesn't exist, and do not ask age for analytics consent.
- Remove/retire the old analytics switch, age question, “analytics unavailable” and PostHog onboarding branches. Keep the Privacy Policy link and static explanation of local-only sounds where accurate.
- **Existing users with onboarding completed must not be forced through a new consent flow** or lose app content. Version migration should be idempotent.

### 3.5 The absolute no-interruption rule

App launch and **tap → sound** must never synchronously wait on BillingClient, Google Play services, network, entitlement refresh, ads, analytics, or a purchase modal. No background purchase call should seize audio focus or block the UI thread. Implement billing initialization lazily/asynchronously after the core experience is ready; ensure failure cannot break playback.

---

## 4. Engineering architecture and target paths

The **31 October archive** shows Android package `app-play`, Expo SDK 57 / React Native 0.86, and the following files. They are clues, not a substitute for inspecting today's branch:

| Area | Existing snapshot references | Expected change |
|---|---|---|
| Root state / flows | `app-play/App.tsx` | Route Pro screen/limit requests, entitlement bootstrap asynchronously and use centralized capacity checks |
| Boards and placement | `src/data/{boards,boardModel}.ts`, `src/ui/BoardScreen.tsx` | Board creation, occupied-pad count and save/replace behavior |
| Library and creation | `src/data/library.ts`, `src/ui/{LibraryScreen,CreateFlow}.tsx` | Unique saved-sound count; preflight create; preserve unfinished recordings |
| Playback | `src/data/clipPlayback.ts`, `src/ui/ClipPlaybackOptionsModal.tsx`, `src/media/playbackEngine.ts` | Pro-only editing; Free normal playback; maintain stored settings across tier transitions |
| Settings and theme | `src/ui/SettingsModal.tsx`, `src/ui/theme.ts` | Pro entry, counters, Restore, no analytics switch; use nine themes |
| First run and privacy | `src/ui/OnboardingFlow.tsx`, `src/onboarding/*`, `src/analytics/*` | Welcome-only onboarding, remove analytics integration/storage/SDK/transport safely |
| Backup | `src/media/{backup,backupMerge,backupValidation}.ts` | Preserve imported over-limit user data; transactional restore; do not export purchase identity as portable user-state |
| Native build | `app-play/package.json`, `app-play/app.config.js`, Android Gradle config/plugins | Add supported native Play Billing library and check merged manifest |

**Suggested new modules (adapt to repo architecture):**

- `src/monetization/entitlements.ts`: central policy, immutable `Free/Pro/Unknown/Refreshing` domain model.
- `src/monetization/limits.ts`: authoritative pure capacity checks and named reasons.
- `src/monetization/playBilling.ts`: BillingClient lifecycle and purchase-state adapter.
- `src/monetization/entitlementCache.ts`: bounded local offline entitlement cache with last successful verification timestamp.
- `src/ui/ProScreen.tsx`, `src/ui/ProLimitDialog.tsx` and corresponding accessibility/tests.

Do not scatter hardcoded `50`, `3`, `100`, or ad hoc `isPro` checks across UI files. Centralize limits and test all entry points. Prefer a single policy function (for example `canAddPad`, `canCreateBoard`, `canSaveUniqueSound`, `canConfigureAdvancedPlayback`) and have mutation code enforce it in addition to UI prechecks. **No actual payment entitlement may be determined solely from a writable UI preference** or the prototype's simulated `pro.enabled` state.

### Suggested invariants (illustrative TypeScript, not a drop-in replacement)

```ts
type Tier = 'free' | 'pro';
const FREE_LIMITS = { padPlacements: 50, boards: 3, librarySounds: 100 } as const;

// Must be derived from actual persisted data and confirmed ownership.
// Counts are globally shared; avoid per-board 50-pad confusion.
type Usage = { padPlacements: number; boards: number; librarySounds: number };

function canCreate(tier: Tier, kind: keyof Usage, usage: Usage): boolean {
  if (tier === 'pro') return true;
  return usage[kind] < FREE_LIMITS[kind];
}
```

This is only the *new-item threshold*. In mutation logic distinguish **add** from replace/edit/move/delete, check relevant limits atomically at commit time, support old over-limit states, and verify underlying references.

---

## 5. Google Play Billing — implementation requirements

### 5.1 Product definition / native library

- **One non-consumable, buy-once product:** proposed immutable product ID `stimmyz_pro_lifetime` (confirm availability with owner before creation). Product name: **Stimmyz Pro — Lifetime**. No subscription, consumable top-ups, or recurring billing.
- Use Google Play Billing for Play-distributed digital feature unlocks. **Current Play Billing Library 8+ supported as of 2 Nov 2026**; prefer latest suitable supported version after inspecting SDK integration and official release notes. Google Play Billing Library **7 reached its new-app/update deadline on August 31, 2026**; do not accidentally bundle v7.
- In current Expo SDK 57 project, **native development build is required**; Expo Go is not sufficient. Expo documentation identifies `expo-iap` as compatible with Expo development builds. Evaluate maintenance, exact SDK/native ABI compatibility and Kotlin/Gradle requirements before choosing. Do **not** blindly install `react-native-iap` v15 in Expo; its current docs direct Expo users to `expo-iap`.
- In Play Console create a **one-time product with a Buy purchase option** and region/price configuration. Use actual `ProductDetails` localized price for the native CTA; the €4.99 mock is not authoritative for every market.

### 5.2 Purchase lifecycle (P0)

- Initialize billing *without* holding up soundboard readiness; reconnect gracefully if Play service is absent/disconnected.
- Query existing purchases at appropriate lifecycle points (bootstrap/background resume, restore action, after purchase callback) without blocking audio.
- Treat `PENDING` as **not purchased** and do not grant Pro until `PURCHASED` is verified; handle canceled and error states explicitly, with friendly no-charge messaging.
- Verify product ID, purchase token, purchase state and ownership via available Play APIs. Prefer secure server-side Play Developer API verification if an authorized reliable backend already exists; if no backend is desired, describe client-only verification threat model and limitations to the owner instead of silently creating a server, accounts or cloud media processing. Do not store client-side service-account secrets.
- Grant only after valid `PURCHASED` status; **acknowledge** delivered non-consumable purchase (do not consume), with idempotency and retry handling. Google generally revokes/refunds unacknowledged purchases after **three days**, so verify acknowledgments.
- Restore on reinstall/new device with the same eligible Google Play account without a Stimmyz account. Clearly handle Play accounts with no purchases and network-unavailable restore attempts.
- Handle duplicate callbacks, process death between purchase/entitlement/ack, repeated buy taps, network loss, billing reconnect, suspended activity, subscription APIs not applicable, item already owned, and billing updates after device sleep.
- Refunds, revocations and chargebacks: reconcile with Play on connectivity and restore; for stronger detection, propose optional backend/RTDN/Voided Purchases API only as a separate owner decision. **A client-only offline build cannot guarantee immediate detection of refunds while offline**; document trade-off, enforce on later verified refresh.

### 5.3 Offline entitlement policy

- **Never require network to play sounds or edit Free content.** Maintain verified Pro access offline with a clearly documented bounded cache and reasonable revocation synchronization policy; do not clear a formerly verified entitlement simply because the Play service is unavailable at launch.
- Owner-level trade-off requiring explicit note: indefinite offline Pro access maximizes user trust but delays refund enforcement; shorter expiry protects revenue but risks locking paying users while traveling/offline. Astra should propose a reasonable bounded grace/refresh policy, test it, and request approval **before finalizing**. Regardless of decision, preserve all existing data.
- If an existing Pro owner goes offline after a legitimate purchase, the app must remain practically usable and avoid repeated verification prompts.

### 5.4 Price and eligibility clarity

- Upgrade screen shows localized purchase price and *one-time/lifetime* accurately. No fake discount, false scarcity, unapproved currency, recurring billing copy, or payment form outside Play.
- If Billing is unsupported in a market/dev build, show a clear unavailable state and **Restore** option as appropriate; do not make an inert “Unlock” button.
- Billing and purchase metadata may involve personal data processed by Google even when PostHog and ads are absent. Prepare accurate policy/Data safety review based on actual SDK/network output and Play-provided documentation.

### Official implementation references (checked 2 Nov 2026)

- https://developer.android.com/google/play/billing/integrate
- https://developer.android.com/google/play/billing/lifecycle/one-time
- https://developer.android.com/google/play/billing/deprecation-faq
- https://developer.android.com/google/play/billing/test
- https://support.google.com/googleplay/android-developer/answer/16430488
- https://docs.expo.dev/guides/in-app-purchases/
- https://www.openiap.dev/docs/setup/expo

---

## 6. Migration: remove tracking, retain privacy and user data

**New product decision supersedes earlier analytics/16+ eligibility implementation proposals.** No third-party behavioral analytics should be transmitted from the new Free/Pro release.

- Remove PostHog runtime SDK, adapter/transport, initialization, event producers, unused analytics screens and analytics consent/age gating **if not used for another verified purpose**; remove `@posthog/core` from the app dependency and rebuild/test manifest and release network behavior.
- Verify zero requests to PostHog or substitutes from the final artifact, including cold launch, sound creation, save, error, upgrade screens, purchase flow, settings and withdrawal/migration. Don't reintroduce analytics through billing SDK helper telemetry or another vendor without owner approval.
- Keep app functionality independent of `getAnalyticsEpoch()` or other retired dependencies; safely migrate/dismiss local analytics consent flags. Do not accidentally re-enable old consent while removing it.
- **Welcome screen may remain**, but no analytics consent screen, analytics toggle or unnecessary 16+ age question. Target audience remains a separate Play Console declaration (intended 16+), without assuming Play performs age verification.
- Preserve `stimmyz.app/privacy/` link and factual local-media disclosures. The published **analytics-OFF** policy currently mentions inactive PostHog components; revise the page **only to match the final actual distributed build**, and add accurate Google Play purchase/provider disclosures if applicable. Owner must approve website deploy.
- No advertising SDK, banner ad surfaces, paid “remove ads” entitlement, or premium-only privacy protection. Document Play Billing and support-email processing independently of app analytics.
- Do not alter packaged open-source notices/FFmpeg compliance work without preserving legal obligations. Include any new billing dependencies in the license/SDK inventory.

---

## 7. Regression guardrails — what must NOT change

Retain all existing app product behavior not expressly gated above, especially:

- Device-playback capture with Android MediaProjection, microphone recording and local import, trimming/preview, artwork gallery selection, local sound playback, pad press animation, pad progress, quick add, boards, themes, board grid and pagination, library search, and protected-hold/semi-overlap behavior.
- Immediate opening to board after first-run completion; existing users not re-onboarded for billing.
- Native permission prompts only for user-triggered capture actions, never on Pro entry.
- Fully offline local playback/storage and manual ZIP export/restore.
- User-editable default board name and previously saved board IDs.
- All previously implemented Android security hardening, backup exclusions, release SDK settings and FFmpeg open-source notices.

**Do not auto-monetize** existing playback/protected-hold or additional features that the owner has not expressly assigned to Pro. In particular, master volume and standard playback stay Free; per-sound gain/boost and custom repeats are Pro.

---

## 8. Quality and acceptance criteria — release blockers

A separate exhaustive and machine-editable matrix is included as `QA_ACCEPTANCE_MATRIX.csv`. Minimum required hard gates:

**P0 / Must pass before any monetized closed beta or public release**

1. Entire new Free/Pro gating suite passes for fresh install, existing users, boundary values (`49→50→51`, `2→3→4`, `99→100→101`), duplicate/racing mutations, pad swaps, board rename, library replace, and different creation sources.
2. **No modal, billing or network waits** when tapping existing pad or when entering app. Test launch/play offline and on slow/no Play service.
3. Paid-only settings stay locked without valid Pro, unlock with verified purchase; master volume, capture, trimming, themes and ZIP features remain Free.
4. Successful test purchase, decline, cancel, pending approve/decline, restore same account, reinstall, duplicate callbacks, acknowledgment, billing disconnect, retry and item-already-owned are tested with **Google Play license testers**, not just JS mocks.
5. Revocation/refund and offline cache behavior are demonstrated or explicitly `BLOCKED` pending owner-approved design, never passed by simulation alone.
6. Restore an **over-quota fixture**: preserve all data, enable existing pads/boards, allow deletion/existing content edits/export, block net-new excess additions. No partial destructive import.
7. Analytics/privacy removal verified in actual Android release/packet inspection; app and website policy, Play Data safety/SDK list match the final binary.
8. Contrast, TalkBack, large text, reduced motion, 9 themes, focus management, Back/dismiss, horizontal and small screen sizes pass visual/device QA.
9. Signed release AAB built for Play after owner authorizes signing; exact versionCode, `targetSdk`, native libs, 16 KB alignment, dependency license/FFmpeg status and hash recorded. Do not reuse historical unsigned v1.0.31 code 32 without rebuilding/re-versioning.
10. Review of actual billing price/product regions, local taxes, tester availability and payments profile in owner-controlled Play Console is complete.

**Recommended additional QA**

- Rapid tapping through existing sound pads during purchase callback; background and resume; airplane mode during recording/edit/play; disk nearly full; ZIP roundtrip across older versions; uninstall/clear-data warnings; TalkBack reading Pro state; local store exception handling.
- A manual walk-through of each paywall from the entry point, including the accessible secondary action to **manage** capacity instead of paying.

**Required final evidence:** screenshots/video of actual *native* flows (not only HTML mock); build SHA-256, git commit, dependency lock versions, test logs/results, redacted Play Billing sandbox result, network capture conclusions, app policy reconciliation, Play Console owner action list, unresolved risks and explicit ready/not-ready determination.

---

## 9. Execution order and milestones

1. **Inspect + baseline:** compare live repo to 31 Oct review, assess existing license cleanup changes and ongoing website work. Back up user's fixtures; do not touch real data. Report material conflicts.
2. **Entitlement domain / central limits:** pure data-count derivations and constraints, comprehensive automated mutation tests.
3. **Pro UI and gating:** build native screen and contextual dialogs from the attached visual references, 9 themes, accessibility; preserve existing playback.
4. **Play Billing integration:** native SDK adapter and purchase/restore/ack state handling; provide sandbox evidence. Owner supplies product configuration, payment profile and testers in Play Console.
5. **Tracking removal / onboarding migration:** remove PostHog integration and consent screens; verify network and keep concise welcome.
6. **Data/backups/refunds:** non-destructive over-limit, offline entitlement, stored Pro playback preferences, ZIP restore and upgrade migration tests.
7. **Native release checks and policy changes:** prepare privacy/Play Data safety changes for owner approval; run release build, security/FFmpeg/OSS notices tests, physical device acceptance.
8. **Owner review:** deliver complete evidence/report, then request separate authorization to sign/upload for internal testing and to deploy website privacy updates.

No feature creep: no additional third-party monetization or tracking networks, no new hosted sound storage or compulsory account.

---

## 10. Owner action list (Astra must prepare, owner must do/approve)

- Confirm Google Play merchant/payments profile, banking/tax identity as applicable; **do not invent a registered company if it has not been established**. The planned “Licensed Pixel” entity must only appear as controller/merchant if actually established and used.
- Create/approve Play one-time product `stimmyz_pro_lifetime`, buy purchase option, **€4.99 Lithuania/EUR price**, country/region availability, and testing setup. Verify app package + version code and product state.
- Approve billing-library/client-only vs secure backend verification design and offline entitlement cache policy. Astra should recommend one with threat-model trade-offs, not unilaterally add cloud services.
- Authorize license testers and physical-device purchases (use Play test cards, not real payments during implementation tests). Confirm no published payment/checkout without approval.
- Approve exact updated privacy policy and Play Data safety declarations for the **final paid/free artifact**, including Google Play Billing processing and absence of app analytics/ads.
- Keep upload keystore, Play credentials, service-account secrets and financial details private; supply only via approved local secrets management.
- Verify branded support/privacy email replies and current providers; website disclosure should match actual operations.
- Independently authorize signed release and distribution only after QA/evidence and store listing/rights checks are satisfied.

---

## 11. Astra required final response format

**Mandatory progress-report deliverable:** In addition to the consolidated response below, Astra must fill and return `IMPLEMENTATION_REPORT_TEMPLATE.md` as `ASTRA_IMPLEMENTATION_REPORT_FILLED.md`, fill `REMAINING_WORK_TRACKER.csv` as `REMAINING_WORK_TRACKER_FILLED.csv`, and return the fully filled `QA_ACCEPTANCE_MATRIX_FILLED.csv`. Send an initial baseline after repository inspection and an updated report after significant milestones, or both baseline and final state in the last package. Use the exact workstream IDs, status meanings and evidence requirements in the reporting template. **Incomplete implementation must still produce an honest report.**

Return **one** consolidated report with:

1. **Summary** — exact implemented feature split and billing architecture, with what was *not* implemented.
2. **Changed code** — paths, new modules, migrations and tests, commit and diff summary.
3. **UI comparison** — actual native screenshots next to packaged design, all nine themes checked, and any intentional divergence.
4. **Entitlement matrix** — example calculations for 50 pad placements, 3 boards, 100 library sounds, duplicate library references, over-limit restore and paid settings.
5. **Play Billing test ledger** — purchase states, acknowledgment, existing purchase/restore, offline, refund/revoke and failure recovery; method and real/simulated distinction.
6. **Privacy/security report** — dependencies removed, post-removal transport inspection, license/FFmpeg status, final manifest/permissions and applicable Data safety changes.
7. **Release evidence** — test totals, failures/skips, native-device OS/build/hash, App Bundle output and exact signing status.
8. **Owner-only actions / blockers** — only unresolved decisions that genuinely require account access, credentials, payment profile, legal approval, or distribution authorization.
9. **GO / NO-GO recommendation** for owner review (not a production release on Astra's own authority).

---

## 12. Explicit open questions — do not silently decide

**Decided:** €4.99 one-time Pro; Free 50 shared pad placements, three boards including Main Stage, 100 saved unique library sounds; Pro no product-enforced limits and advanced playback; all creation methods, trimming, themes and backup Free; **no ads anywhere**; **no PostHog or usage analytics**; no playback paywalls; no loss of existing content; welcome-only onboarding.

**Still owner/engineering confirmation:**

1. **Billing verification architecture:** client-only Play purchase verification (simpler, lower infrastructure) versus existing/approved backend verification (stronger defense against tampering and refund tracking).
2. **Offline Pro grace/refresh policy:** define and document a reasonable time-bound/cache behavior that protects legitimately paying users.
3. **Existing beta/early-adopter treatment:** should any specific testers be grandfathered? **Do not auto-grant Pro**, delete existing data or change someone’s entitlement by assumption. Existing over-limit content is preserved regardless.
4. **Final product ID and Play price/region activation**, plus final source legal controller/merchant identity.
5. **Playback legacy preferences when Pro is lost:** agreed default is preserve stored settings but apply normal Free playback *on subsequent plays*, no interrupted live playback; confirm implementation feasibility/current engine semantics.

The prototype currently simulates purchase ownership and hardcoded design counters. It is **not** a billing implementation or evidence of production-ready compliance.
