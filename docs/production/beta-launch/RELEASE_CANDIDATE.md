# Stimmyz unsigned Android beta candidate — 31 October 2026

**Status: UNSIGNED_LOCAL_CANDIDATE / DISTRIBUTION_BLOCKED.** Analytics is hard-disabled; all three creation sources are included. This is the final security-updated build, superseding the intermediate October 30/31 stages. It has not been installed, signed, uploaded or submitted.

## Exact artifacts

Directory: `data/beta-launch-rc-security-20261031/artifacts/`.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `soundboard-play-unsigned.aab` | 38,127,583 | `f3ee725bd217bdd8f81526deab52d011033a161811dddb3c60fda8b944879993` |
| `soundboard-play-testing-capture-unsigned.apk` | 50,103,593 | `2381f7f918aff76f35318840f2c32844aabcbf792248b4ba3080a98ec269e439` |

The AAB hash is for the **unsigned candidate**, not a signed upload. Rehash/reinspect the approved signed output. `SHA256SUMS` includes package, manifest, native/provenance, runtime dependency and mapping hashes; private `mapping.txt` stays in the ignored artifact directory and must not be published in public handoff attachments.

| Metadata | Verified value |
| --- | --- |
| Package | `dev.sarunas.soundboard.play` |
| Version | `1.0.31`, code `32` |
| Android | min SDK 24; target/compile SDK 36; build tools 36.0.0 |
| Architectures | `arm64-v8a`, `x86_64`; no 32-bit ABI in this candidate |
| Native libraries | 44 `.so` files in APK and 44 in AAB |
| Release mode | debuggable false; R8 minification and resource shrinking true; release signing absent |
| App privacy/security | analytics feature false + closed device policy; device capture true; backup false; cleartext false; Expo updates disabled |
| Build baseline | HEAD `73f368a642bf763b7cc3144c1184808111a9c926`, **dirty worktree** including preserved newer owner transfer/library work |
| Source inventory | 118 staged inputs; zero current-source hash mismatches; 17 native-module files match the native unit-test snapshot |
| Lock SHA-256 | `0f175e7f23ccb9aad01117e0cadce4cd8d73efa06422b62f3656eea9853650cd` |
| Stage inventory SHA-256 | `860feccb1665dd8fad6b1e6c0c41727e66fead5e9006349b107eab99a34b367a` |
| Toolchain | Node v24.22.1, Yarn 4.18.0, NDK 27.1.12297006; Gradle 9.3.1; Kotlin 2.1.20; Android Gradle Plugin 8.12.0 |
| Build image | `sha256:cc812490b1d81490dd7286c3ba1b189986b9da9e6382630d90ab2f9661fa1b75` |

Exact source/runner hashes: [`evidence/source-consistency.json`](evidence/source-consistency.json). Final package/component inspection: [`evidence/package-inspection.json`](evidence/package-inspection.json). Commit alone is insufficient provenance for this candidate. Remote `master` was rechecked read-only on October 31 and still matched HEAD; no fetch/merge/commit/push occurred.

## Checks on this binary

**PASS:** source boundary/immutable install; fresh unsigned APK and AAB; actual release manifest/package/version/SDK; release runtime dependency graph; R8/resource shrinker and vital lint; only the allowed local device-audio native module; no Dev downloader/source/binary markers; explicit exported-component values; required/forbidden permissions; absent signatures; packaged FFmpeg byte hashes; both artifact ELF checks; APK ZIP alignment; bundle validation.

- `apkanalyzer` confirmed the final APK identity, min/target SDK and non-debuggable state. Bundletool 1.18.3 validated the AAB and dumped its actual manifest/config. The validator JAR was obtained from Google's release and its SHA-256 `a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29` matched GitHub's asset digest before execution. The bundle's embedded producer version is 1.18.1; the independent validator version is 1.18.3.
- All 44 native libraries in **each** artifact have compatible 16 KiB ELF PT_LOAD alignment. APK `zipalign -c -P 16 -v 4` passed. AAB configuration has uncompressed native libraries enabled and `PAGE_ALIGNMENT_16K`. These are structural checks, not physical 16 KiB-device execution or Play-generated-split installation.
- Packaged `backup_rules` and `data_extraction_rules` were decoded from the shrunk APK. Root/file/database/sharedpref/external data are excluded in full backup, cloud backup and device transfer. AAB manifest references these rules and sets `allowBackup=false`. OEM restore/transfer remains untested.
- Two components are exported: launcher/deep-link `MainActivity`, and AndroidX `ProfileInstallReceiver` protected by `android.permission.DUMP`. Projection service/consent activity, providers, crop activities, startup provider and disabled photo-picker dependency service are non-exported. Projection uses only `mediaProjection` (`0x20`). File providers grant selected URI access and are not publicly exported.
- Packaged JavaScript/dex/resources and all 44 APK native libraries were scanned for private-key headers and PostHog admin/secret-token patterns: zero matches. No `.env`/keystore credential paths or public PostHog token pattern were found in the archive scan. This is a bounded pattern/source review, not a universal secret-detection guarantee.
- The core SDK contains dormant **EU and US** ingestion-host strings. The app config supplies EU, and the adapter accepts only the exact EU `/batch/` POST route with no credentials/query/fragment; serialized SDK interception tests verify this and reject other routes. A US default string in the SDK is not represented as a network request. Device policy is hard OFF and the candidate has no configured project token. No packet capture or live tester ingestion was performed.

Permissions and SDK/component rationale: `PLAY_PERMISSIONS_AND_SDK_INVENTORY.md`; exact `permissions.txt` and `merged-AndroidManifest.xml` live beside the artifacts. Final AAB manifest, bundle configuration, decoded backup/provider XML and inspection/credential summaries are in `data/beta-launch-qa-20261031/`.

## Dependencies and native provenance

Fresh security scans initially found additional tooling and Guava advisories. They were fixed before this candidate:

- Upstream node-forge **1.4.1** replaces the prior 1.4.0 local RSA patch resolution; valid RSA/PSS and malformed DigestAlgorithm regressions pass. The historical patch file is retained but is not the selected dependency.
- glob **14.0.2**, minimatch **11.0.1/11.0.3**: targeted security resolutions, verified through API checks, Expo prebuild, production Android export, app tests, TypeScript and this native release build.
- Guava **33.7.2-android** is forced alongside Commons IO 2.22.0 and Gson 2.14.0; graph assertions reject vulnerable or ambiguous selections. Fresh OSV query of all **160** final Maven coordinates returned **zero affected-version results**, with no pagination.
- deepmerge **4.3.1** retains the narrowly tested local prototype-poisoning patch. The fresh npm gate reports **one exact locally mitigated advisory**, accepted only with expected resolution, patch/installed-source hashes and passing regressions. This is not a claim of zero raw npm advisories.

Final npm/regression results are in `security-final-npm-audit.log` / `security-final-script-tests.log`; Maven query/result and [`evidence/maven-audit-summary.json`](evidence/maven-audit-summary.json) record the exact scope. These checks are not a general C/C++ binary CVE or exploitability certification. The regenerated Linux JavaScript/Expo-tool notice closure has 483 packages, 1061 edges and 43 metadata-only notice records; native/Maven rights/attribution review remains open.

FFmpeg **8.0.3** was freshly compiled for both ABIs from the cached official source, with the same pinned tarball hash `6136812ea6d4e68bdba27e33c2a94382711cdf4f8602ffef056ff792bd6f9818` and verified public release-key fingerprint `FCF986EA15E6E293A5644F10B4322F04D67658D8`. No old `.so` files were reused. The source cache is read-only, and missing/tampered evidence fails closed. FFmpeg network/OpenSSL are disabled; only file protocol is enabled. GPL/external codec features remain disabled; license is LGPL-2.1-or-later. Each of the four FFmpeg libraries per ABI was matched byte-for-byte between fresh output and both packages. `artifacts/native-ffmpeg/` retains provenance, source/signature evidence, license, configure/build logs, native libraries and synthetic decode probes. No new physical decoder probe was run.

## Reproduce locally

From this exact worktree with Docker/toolchain image and existing Gradle/Yarn cache volumes:

```powershell
.\scripts\build-play-android.ps1 `
  -ReactNativeArchitectures 'arm64-v8a,x86_64' `
  -FfmpegSourceCache 'data/beta-launch-rc-security-20261031/artifacts/native-ffmpeg/source-evidence'
```

Omit `-FfmpegSourceCache` for official network downloads with bounded request timeouts. Do not pass analytics enablement/diagnostic/token flags. The script chooses a new ignored stage automatically, disables dotenv, builds from immutable lock, emits unsigned artifacts and performs its fail-closed checks. Do not run simultaneous Android builds against the same Gradle cache; a prior concurrent-lock failure is retained separately. Reproducible instructions are supplied; a second bit-for-bit reproduction of this final package is not claimed.

Final build log: `data/beta-launch-qa-20261031/release-build-security.log`. Final stage: `data/beta-launch-rc-security-20261031`. Automated test matrix: `TEST_RESULTS.md`.

## Blocking steps

`SIGNING_BLOCKED`: no signing-key use/generation was authorized. No normal install or bundletool APK-set generation was performed; bundletool can otherwise fall back to debug signing. Play-generated split installation, representative physical source/playback/backup/accessibility acceptance, and physical 16 KiB/OEM transfer checks remain blocked or untested as recorded in the matrix. The available Samsung inventory was Android 16/API 36 with 4 KiB pages; its real library was untouched.

Owner must approve signing/distribution, confirm code 32 is available for the intended Play upload, approve policy/rights and complete Console declarations. Any version/signing/payload change requires new hashes and appropriate package verification. The candidate is not `APP_ENGINEERING_READY`, `ANALYTICS_ENABLEMENT_READY` or `PLAY_SUBMISSION_READY`; precise owner actions are in `OWNER_ACTIONS.md`.
