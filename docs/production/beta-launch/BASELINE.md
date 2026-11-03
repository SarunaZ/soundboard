# Android beta baseline — 30 October 2026

This is a fresh local engineering pass, not approval to distribute. Initial branch `master`, HEAD `73f368a642bf763b7cc3144c1184808111a9c926` (`feat(play): add two-button onboarding and gated analytics`). The local tracking branch showed no divergence; no fetch, pull, reset, commit or push was performed. The sole initial worktree entry was the unrelated untracked `docs/design/StimmyzApp_Astra_Board_Modal_Protected_Hold_2026-10-24.rar`; it was preserved.

## Initial gaps

- Native Welcome/Privacy, independent onboarding completion, nine themes and a device-level closed analytics policy already existed. Privacy still offered Share even though it could not activate collection.
- The generic analytics service still had eight event names, extra properties, installation identity and v2 consent. It lacked a finite collection-window/eligibility configuration contract.
- Media capture already used fresh per-session system consent, a private projection foreground service, callback cleanup and bounded local import/recording. ZIP backup already used constrained stored entries, CRC/header checks and transactional restore. No speculative media rewrite was needed.
- The existing onboarding release build had failed at the official FFmpeg source download. Historical APK/phone evidence did not represent this handoff's final sources.
- Provider retention, no-age eligibility, exact beta collection dates, distribution declarations and policy approval remained unresolved. The authorized fallback is analytics OFF.

## Fresh baseline

Host Node `v24.22.1`; TypeScript `6.0.3`; declared Yarn `4.18.0`; Docker Engine `29.9.2`; existing `soundboard-android:local` image. SDK/NDK/Java build versions are captured in the candidate evidence. These baseline versions precede the targeted security upgrades described in the candidate report.

Before worker implementation affected the host run:

```
node --experimental-strip-types --test app-play/src/**/*.test.mjs
# 234 passed, 0 failed, 0 skipped
```

`data/beta-launch-qa-20261030/baseline-play-tests.log` contains the result. The separate Docker baseline overlapped worker writes and is **not** a valid before-change baseline. Its intermediate failures are retained in `baseline-docker-tests.log` and `baseline-typecheck.log`, not represented as pre-existing defects.

The host build/security tests passed 32/32 (`baseline-script-tests.log`): stage boundary, release plugin, Gradle pins, dependency compatibility, npm audit gate and node-forge regression tests. There is no dedicated app lint command in `app-play/package.json`; TypeScript and tests are the configured source checks.

## Current source inventory

| Concern | Source |
| --- | --- |
| Identity/version/SDKs | `app-play/app.json`: `dev.sarunas.soundboard.play`, 1.0.31/code 32, min 24, target/compile 36 |
| First run/navigation | `app-play/App.tsx`, `app-play/src/ui/OnboardingFlow.tsx`, `app-play/src/onboarding/{storage,finalize,privacy,privacyLink}.ts` |
| Settings privacy/feedback | `app-play/src/ui/SettingsModal.tsx` |
| All analytics gates/events/transport | `app-play/src/analytics/{productAnalytics,schema,posthogAnalytics,storage,diagnostics}.ts`, `app-play/src/ui/createFlowAnalytics.ts` |
| Creation producers | `app-play/src/ui/CreateFlow.tsx`; obsolete board/playback/summary producers removed from `BoardScreen.tsx` and `App.tsx` |
| Projection consent/service | `app-play/play-native-modules/soundboard-device-audio/android/src/main/java/dev/sarunas/soundboard/deviceaudio/{DeviceAudioConsentActivity,DeviceAudioCaptureService,SoundboardDeviceAudioModule}.kt` |
| Mic/import/cleanup | `app-play/src/media/{recording,localAudio,deviceAudioCapture,cacheMaintenance}.ts`, `CreateFlow.tsx` |
| ZIP transfer/data isolation | `app-play/src/media/{backup,backupValidation,backupMerge,soundbiteTransfer}.ts`, `app-play/src/data/snapshot.ts` |
| Android security/backup/FGS | `app-play/plugins/{withPlayRelease,withDeviceAudioCapture}.js` |
| Isolated build and package inspection | `scripts/build-play-android.ps1`, `scripts/verify-play-stage.mjs`, `scripts/check-elf-page-alignment.py` |

Compared with the October 28 audit: app is now 1.0.31/code 32 rather than 1.0.30/code 31; target/min SDK and PostHog 1.61.2 stay unchanged. Analytics is hard-disabled, v1/v2 consent cannot activate the new contract, and the candidate uses only three proposed aggregate event types without persistent installation identity. Historical consented QA ingestion is not repeated or authorized by this work.

The manifest, permissions, ABI, dependencies, security and hashes for this pass belong in `RELEASE_CANDIDATE.md`; source configuration alone is not package verification.

## Resumption — 31 October 2026

The previous tool/build session stopped overnight before an APK/AAB was produced; its partial logs are retained and are not release evidence. Remote `master` was read-only checked on October 30 and matched the baseline commit. No fetch or merge was performed.

Newer, unrelated transfer/library work appeared while this chat was inactive: Dev transfer v2 board layout, Play board-aware folder import and transactional metadata updates, associated tests/UI and README/STEPS records. These changes were preserved and included in the fresh October 31 snapshot; they are not credited as handoff implementation. They affect `app-client/src/{editor/LibraryScreen.tsx,transfer/folderTransfer.ts}`, `app-play/src/{data/library.ts,media/soundbiteTransfer.ts,media/soundbiteTransferBoards.ts,ui/LibraryScreen.tsx}`, their tests, `App.tsx` integration and documentation. Final source inventory records their exact bytes alongside the beta changes.

The current-tree Play suite now passes 250/250, with strict TypeScript success. Final build/evidence is under `data/beta-launch-rc-security-20261031` and `data/beta-launch-qa-20261031`; earlier October 30 counts and intermediate October 31 stages remain explicitly historical. Remote master was rechecked on October 31 and still matched HEAD.
