# Android beta verification — 30–31 October 2026

Final source is the dirty-tree snapshot referenced by `RELEASE_CANDIDATE.md`, based on HEAD `73f368a642bf763b7cc3144c1184808111a9c926`. The October 31 runs include the owner's subsequent transfer/library work. Logs use UTC; user timezone is Europe/Vilnius. No physical acceptance is claimed from source inspection.

## Automated results

| Check / command | Result | Evidence |
| --- | --- | --- |
| `node --experimental-strip-types --test app-play/src/**/*.test.mjs` on current tree | **PASS: 250/250**, no skips/failures | `data/beta-launch-qa-20261031/play-tests.log` |
| `node node_modules/typescript/bin/tsc --noEmit -p app-play/tsconfig.json` | **PASS**, strict TypeScript; no app lint script exists | `data/beta-launch-qa-20261031/typecheck.log` |
| Final host stage/release-plugin/Gradle-pin/dependency/audit-gate tests | **PASS: 32/32**, including PowerShell build integration. Actual upgraded Forge regressions run in the isolated install, not stale host dependencies. | `data/beta-launch-qa-20261031/security-host-script-tests.log` |
| `node --experimental-strip-types --test app-client/src/transfer/folderTransfer.test.mjs` | **PASS: 11/11** | `data/beta-launch-qa-20261031/shared-transfer-tests.log` |
| Fresh isolated immutable install, Play suite + TypeScript on October 30 | **PASS: 240/240** before the newer transfer work; historical boundary explicitly retained | `data/beta-launch-qa-20261030/final-isolated-{install,play-tests,typecheck}.log` |
| Isolated security/build tests against patched installed dependencies | **PASS: 46**, **SKIP: 1** PowerShell-only test on Linux (covered by host pass) | `data/beta-launch-qa-20261030/final-isolated-script-tests.log`: 47 cases |
| `scripts/test-device-audio-native.ps1` | **PASS: 8/8**: 7 WAV writer + 1 playback preparation, no failures/errors/skips; 64 KiB synthetic ENOSPC filesystem active | `data/beta-launch-qa-20261030/native-tests-wrapper.log`, `data/beta-launch-native-wrapper-20261030/artifacts/native-tests/`, `evidence/native-test-summary.json`. Native sources unchanged in final snapshot. |
| Deepmerge regression on package/source/CJS/UMD entry points | **PASS: 13/13**; null-prototype/own/nested `__proto__` rejected, ordinary/custom/symbol/array merges preserved | `data/deepmerge-stage-final-20261030/deepmerge-audit-gate.log` |
| Final fresh immutable install and Play suite + TypeScript | **PASS: 250/250**, no skips/failures; strict TypeScript success, against exact final snapshot | `data/beta-launch-qa-20261031/security-final-{install,play-tests,typecheck}.log` |
| Final isolated stage/release/security/regression suite | **PASS: 47**, **SKIP: 1** PowerShell-only integration case, covered by the final host run | `data/beta-launch-qa-20261031/security-final-script-tests.log`: 48 cases |
| Final npm advisory gate against isolated fixed lock/install | **PASS with 1 exact local deepmerge mitigation**, not “zero advisories.” Upstream node-forge 1.4.1, glob 14.0.2 and fixed minimatch replace the previously affected tooling; only hash-verified deepmerge GHSA-gcqx-w48m-w2h4 is accepted. | `data/beta-launch-qa-20261031/security-final-npm-audit.log`; gate/regressions in `security-final-script-tests.log` |
| Final selected Maven versions against OSV | **PASS: 160 queried, zero affected-version results, no pagination**, including Guava 33.7.2-android and Hermes. This is a database check, not a general binary exploitability guarantee. | `data/beta-launch-qa-20261031/maven-final-{query,result}.json`, `evidence/maven-audit-summary.json` |
| All nine actual theme palettes | **PASS:** tested CTA foreground/privacy text combinations >=4.5:1 | `app-play/src/ui/contrast.test.mjs`, included in full app suite |
| Actual shipped analytics singleton with all candidate environment flags set, fetch intercepted | **PASS:** effective OFF, zero calls | `evidence/shipped-analytics-off.json`; not packet-level proof |
| FFmpeg cached source integrity | **PASS:** official pinned source accepted; missing verification key, modified tarball and invalid key rejected; verify-only mode emits no binaries | `data/beta-launch-qa-20261031/source-cache-tests.log`; final compile still builds new `.so` files |
| Fresh unsigned native release + final package/manifest/ABI/ELF/zip alignment/R8 checks | Result and exact hashes in `RELEASE_CANDIDATE.md` | Final build log and artifacts referenced there |

Before-change host baseline: 234 app + 32 script checks passed. An early Docker baseline overlapped worker edits and is not a valid before-change result. The native-test wrapper initially failed on CRLF and was fixed/retested. An October 30 build failed on an unrelated concurrent Gradle cache lock; its replacement stopped overnight before artifacts. The first October 31 attempt was stopped during slow network-dependent build preparation. Partial stages/logs are preserved, not reported as candidates. The final build uses explicitly verified cached **source**, not old native binaries.

An intermediate October 31 APK/AAB built successfully, but fresh npm/OSV scans exposed new Forge/glob/minimatch and Guava findings. It was superseded by targeted upstream fixes and a rebuilt candidate; the initial failure logs (`exact-npm-audit.log`, `maven-osv-result.json`) are retained. Yesterday's successful gate is not presented as today's result. Expo prebuild and Android export (836 modules), all 250 app tests and TypeScript passed with the fixed tooling before the final native rebuild. Root `node_modules` was intentionally left unchanged; use the isolated immutable Docker install or run a normal immutable dependency install before host checks requiring the new package versions.

## Scenario matrix

**PASS below means the stated automated/synthetic scope only.** No row grants a device pass implicitly.

| Category | Automated/source checks | Current-candidate device / external status |
| --- | --- | --- |
| First run | **PASS:** versioned completion, corrupt/missing marker, independent consent/completion failure, cold coordinator restart, conflicting duplicate taps, fallback decision and full-access coordinator paths | **BLOCKED:** fresh signed install Welcome → Privacy → app, back/force-stop/reopen, small screen/font scaling, all nine visual themes |
| Analytics OFF | **PASS:** default and closed device policy, missing/invalid config, legacy consent, unknown eligibility, date expiry and invalid/rollback clock, no transport before consent | **NOT TESTED:** app-owned packet capture/OS background traffic on final installed binary |
| Analytics ON | **PASS (mocked/injected only):** three-event enums, final POST schema, EU route, private-field stripping, per-event IDs, queue limits/TTL, reconsent without historical replay | **BLOCKED:** owner-authorized enabled Android QA; no live collection is permitted by this candidate |
| Withdrawal | **PASS:** immediate epoch closure, in-flight abort, pending grant/rejected-grant write races, persistence failure, fresh reconsent, preconsent flow remains silent | **NOT TESTED:** offline toggle/reconnect, process death during writes and real network cancellation on final Android install |
| MediaProjection | **PASS:** existing controller/session lifecycle regressions; reviewed fresh authorization, typed private FGS and `onStop()` resource cleanup | **BLOCKED:** accept/deny/cancel/system chip/lock/background/repeated start/service kill/protected source/low-storage physical scenarios |
| Microphone | **PASS:** existing mocked permission/cancel/stop/import/cleanup and size/duration regressions | **BLOCKED:** deny/one-time/permanent permission/retry, audible short/long capture, background/interruption and rapid repeat on final binary |
| File import | **PASS:** bounded source/type validation, malformed/canceled import and owned-copy cleanup regressions | **BLOCKED:** actual provider/revocable URI, supported real formats, huge/empty file, low storage and trim/save on final binary |
| Boards/audio/artwork | **PASS:** library, board model/assignment/grid/gesture/scroll, playback/boost/loop/preparation and artwork tests; newer folder-transfer board merge/transaction tests included | **BLOCKED:** representative native play/stop/volume/loop/boost/edit/grid/board switch/gallery/restart/offline interactions |
| Backup/restore | **PASS:** synthetic ZIP round-trip/merge, CRC/headers, unsafe paths, entry/size limits, malformed archives, transactional failure, consent/onboarding exclusion; source backup rules reviewed | **BLOCKED:** native picker round-trip on final install, upgrade/reset/uninstall/clear-data in isolated profile; **NOT TESTED:** OEM cloud/transfer behavior |
| Security/release | **PASS:** source boundary, hash-pinned local mitigations, immutable lock verification, no staged environment/credentials; exact final package checks in candidate report | **BLOCKED:** signing, internal distribution install, Play-generated split install; **NOT TESTED:** physical 16 KiB device |
| Accessibility | **PASS:** actual palette contrast tests; reviewed focus headings/live regions, >=48dp links/buttons, scroll/font scaling/safe area source | **BLOCKED:** TalkBack order/labels, enlarged text/small screen, real disabled/error state review. App orientation is portrait. |
| Feedback/policy | **PASS:** explicit email → share → manual fallback without automatic attachments; constant safe HTTPS policy URL | **BLOCKED:** branded reply/provider retention and final owner policy approval; no message sent |

## Device and coverage limits

Read-only inventory found Samsung SM-S928B, Android 16/API 36, 4096-byte pages on October 30. No app installation, signing, permission change, private-media access, clear-data or reset was performed. No emulator/physical acceptance of the final candidate was completed in this pass. Historical October 18–30 QA is background context only.

No certificate interception, packet capture, live PostHog ingestion, provider retention/deletion verification, Play Console changes, Play vitals review or reviewer video upload occurred. Mocked final serialization and SDK call interception complement source/manifest inspection; they do not prove every OS/library network behavior. The current release remains blocked until the physical and owner-controlled rows are closed.
