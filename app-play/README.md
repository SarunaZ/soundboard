# Stimmyz Play app

## Current Free / Pro handoff

The [November 2 report](../docs/production/pro-v1-2026-11-02/ASTRA_IMPLEMENTATION_REPORT_FILLED.md)
and its companion CSVs are the current implementation and launch checklist.
Free allows 24 occupied pad placements per board, three boards including Main
Stage, and 100 unique saved sounds. Pro has no product capacity ceilings
and enables stored per-sound gain/boost and repeat controls. Creation sources,
trimming, themes, artwork, master volume and manual ZIP backups remain Free.
Existing over-limit content and premium preferences must be preserved.

The Play app removes PostHog and app usage-analytics instrumentation, the
analytics switch and analytics consent/age screens. It retains welcome-only
onboarding, existing completion markers, privacy access and offline notices.
The native BillingClient adapter is described in the
[billing implementation notes](../docs/play-billing-implementation.md).
The approved product ID is `stimmyz_pro_lifetime`. After a successful Google
Play ownership check, the app caches the entitlement on-device for up to seven
days; after that, future playback uses Free behavior until Google Play verifies
ownership again. There are no automatic beta Pro grants. Local build/mock results
do not prove a Google Play purchase; Console product setup and purchase/refund/
reinstall checks remain owner-blocked. Do not sign with the owner's key,
distribute, submit or publish without separate approval.
Earlier analytics-enabled and analytics-OFF descriptions below are historical.

## Production readiness

The owner-approved final Play scope includes local file import, foreground
microphone recording, and device playback capture. All three sources are enabled
by default; capture may be omitted only by an explicit diagnostic-disable option.
The previously verified r3 artifact was capture-off; the all-source r4
candidate is now built unsigned. Bounded capture and restore flows passed on
one Samsung phone; broader device coverage and policy review remain pending. Current
launch blockers and evidence are tracked in the [Android readiness tracker](../docs/production/ANDROID_PRODUCTION_READINESS.md).
Builds remain unsigned and unpublished until the owner completes Play Console,
privacy, rights and release checks. Earlier notes below that describe capture as
test-only are historical and do not describe the approved final scope.

The December 16 Stimmyz Hallmark HTML prototype defines the current appearance.
Settings → Appearance → Stim-trey switches between Marshmallow and Classic
independently of the color theme. Existing preferences without a tray choice
use Marshmallow. Its 100dp tray has 8dp side and bottom margins. At heights up
to 720dp it uses an 86dp tray and 4dp bottom margin. Classic uses 78dp.
The Android safe area sits outside those measurements.

The [October interaction record](../docs/play-board-modal-protected-2026-10-24.md)
describes the retained playback and editing gestures.
Edit board opens a settings dialog; closing it keeps editing active. Board names
can be changed there. Pads start sound immediately on touch, and a one-second hold
protects the current sound from other taps. Protected pads use a disabled style
instead of a padlock. Each protected sound has a separate
Stop target. A visible scroll rail provides a dedicated gesture area beside the
grid, with a brief animated cue that respects Reduce Motion. Board settings also
let each board place its rail on the left or right. See the
[gesture feedback regression record](../docs/play-gesture-feedback-2026-10-24.md).
Board reserves 60dp above navigation for the playing count and Stop all.
The area stays empty when idle so the grid keeps its position.
On a full page, Quick add remains available during playback. Edit board also
shows a trailing page with a free slot for another sound.
The rail uses arrows and a grip without a visible text label.
Its visible body is 24dp wide, with a 48dp dedicated drag area for comfortable use.
Prev/Next page controls have a 12dp gap above them, separating them from the pads.
The one-second hold perimeter remains visible with system animations disabled;
there is no numeric hold badge. Reduce Motion suppresses optional bounce effects.

Appearance is available only in Settings, with Vanilla, Peach, Mint, Snow, Ice,
Chocolate, Grape, Nut and Blackberry. Saved Coffee preferences migrate to Chocolate.
Artwork selection uses only the system gallery picker; previously saved private
artwork remains readable offline. New clips receive persisted individual gradients.
Editor starts with file import and offers microphone and device audio recording.
Trim previews the selected range with pause and loop controls. Next renders
the selection for the Test pad before naming and saving. Library starts with
search and sort. Earlier descriptions of six themes, online image selection
and Library creation buttons below are historical.

This is the separate Play distribution root for Stimmyz. It has its own Android
application ID (`dev.sarunas.soundboard.play`) and private data sandbox. Its
entrypoint is `index.ts`; it does not mount the Dev app or import the Dev
YouTube authoring flow.

**Library → Import backup or old Soundboard → ZIP file** opens the same backup
picker as **Settings → Backup & restore → Import backup**. Select the original
Stimmyz ZIP directly to merge sounds and boards and restore settings.

**Library → Import backup or old Soundboard → Folder** copies saved clips and occupied pad placements
from a shared folder created by the updated old app's **Export soundbites**
action. Audio and names are retained without re-trimming; board layouts and
settings are carried over while existing clips and boards stay in place.
Repeated imports skip existing clip IDs. Older folders contain clips only and
must be exported again to include board placements. Bundled and remote defaults
and artwork are excluded. See the [transfer guide](../docs/soundbite-transfer.md).

Historical device-audio spike notes (`feat-sound-recording`):
the spike added **Record device audio** on Android 10+
through a Play-only native playback-capture module. It requests Android audio,
notification and projection consent, continues while switching apps, and stops
from its ongoing notification or the creation screen. Sessions are bounded to
two minutes in that historical spike, use permitted playback only, and feed the
existing Trim → Details → Save flow. Microphone recording retains its
foreground-only behavior.
Silence is rejected; very quiet captures require explicit review. This optional
source requires notifications to be enabled so Stop remains visible. The
October 20 design makes it the primary creation action while keeping microphone
and local import available. Current
physical, API 29/34/36 emulator and JVM evidence, source-compatibility results
and remaining physical OEM/read-error/lifecycle checks are summarized in the
[authoritative test results](../DEVICE_AUDIO_CAPTURE_RESULTS.md); follow the
[test procedure](../docs/device-audio-capture-testing.md) for repeatable checks.

The first slice starts with an empty 16-pad board and an empty Library. The Board
has a measured responsive pad grid, board selector, Edit board controls and a
Quick add tile fixed at the start of the scrolling grid. It is separate from
saved pads, remains visible during search, and never consumes a pad slot. Quick
add remembers device recording, microphone recording, local import or Library;
new installations default to local file import. Existing Quick add choices
survive the update. The new sound
uses the board's next empty pad or appends after the existing pads. Its action
chevron appears only while Edit board is active; tapping the tile uses the saved
action. Assigned pads play immediately; sound-pad overflow actions are available
from their anchored menus. Quick add and pad menus are positioned against their
trigger controls. The Library includes search, sorting, preview and clip actions.
The six saved palettes are Peach, Mint, Snow, Ice, Vanilla and Coffee, with the
theme picker in the Board header options.

The Editor and Add Sound source chooser feature **Import a sound** first, with
**Use microphone** and **Record device audio** below it. Import opens the Android
file picker. Both recorders share a local, versioned **Record responsibly**
acknowledgment before asking for Android permissions or starting capture.
The acknowledgment is separate from sound and board backups. The recording
summary is available offline. The QA draft must be replaced with the approved
Terms version, and the Terms published, before this flow ships. All three
methods continue through
Source → Trim → Test your sound → Details. Trim shows the waveform and supports
selections up to 60 seconds. Test your sound uses the same pad as the Board.
Tapping the pad restarts the prepared WAV, and saving copies that WAV into the
Library. In Details, name the clip and optionally choose artwork. The clip can
also be assigned to the board or pad captured when creation began. Microphone
and device-audio recordings stop at 60 seconds. File imports retain the five-minute
and 32 MiB source limits. Microphone capture runs in the foreground and is
cancelled if the app leaves the foreground. The Details stage has a fixed
Save action. Details offers Default and Gallery, with Gallery
selected initially. Tapping Gallery opens the phone's photo picker. Gallery artwork is
saved as a private JPEG thumbnail up to 512 px for offline Board and Library
display. Saved Library clips retain replacement artwork from Imgflip or the
device gallery. The Imgflip picker uses its free popular list with local name
filtering, not paid full-catalog search.
The [artwork verification record](../docs/play-imgflip-artwork-2026-10-18.md)
documents simulator selection, saved previews and offline restart checks.
In Edit board mode, drag a pad by its grip to reorder it, or tap a pad and then
its destination. Editing controls and selection highlights overlay the existing
board, so toggling edit mode does not move the grid, tiles, labels, search field
or board selector, or change the scroll position. The updated order is saved
on-device and restored after
reopening the app. Reordering changes pad positions within the current board;
cross-board moves, video, share/import from other apps,
manual artwork crop/reposition, full-catalog search, backup/export/import, and restoration of an interrupted
trim/customize draft remain pending. A canceled or interrupted draft is
discarded; already saved clips remain in Library. See the
[visual-fixes record](../docs/play-visual-fixes-2026-10-17.md) and
[recording emulator record](../docs/play-recording-emulator-2026-10-18.md) for
validation and current native-check status.

Dependencies use `app-client`'s Expo 57 base, plus Play-only
`expo-image-manipulator` for bounded artwork thumbnails and
`expo-image-picker` for Gallery artwork, plus `expo-document-picker` for
audio/video file selection. The file picker copies the
selection into its app cache; Play stages a private editor copy, then removes
only that returned DocumentPicker cache file. The user's provider source stays
untouched.

The local `play-native-modules/soundboard-device-audio` Expo Android module is
the sole allowed Play native-module source. The build stages an exact file
allowlist, checks its generated Expo registration and merged service/permission
attributes, and retains the existing extractor exclusions. Run its seven JVM
WAV writer tests with `.\scripts\test-device-audio-native.ps1` from the
repository root; the harness adds an isolated 64 KiB tmpfs check for real ENOSPC
and writer cleanup. Separately, the API 29 emulator service stopped on a real
ENOSPC write failure; Android audio-read failures remain untested. See the
results report for the cache-enumeration limitation.
Native import and cancellation checks are recorded in the
[file-picker verification record](../docs/play-file-picker-2026-10-18.md).

Build an unsigned Android artifact with `.\scripts\build-play-android.ps1` from
the repository root. `-Mode` defaults to `prod` and accepts `free` or `paid` for
owner QA builds:

```powershell
.\scripts\build-play-android.ps1 -Mode free -StageOnly
.\scripts\build-play-android.ps1 -Mode paid -StageOnly
.\scripts\build-play-android.ps1 -Mode prod -StageOnly
.\scripts\build-play-android.ps1 -Mode free
.\scripts\build-play-android.ps1 -Mode paid
.\scripts\build-play-android.ps1 -Mode prod
```

`free` and `paid` builds use separate app IDs (`dev.sarunas.soundboard.play.qa.free`
and `dev.sarunas.soundboard.play.qa.paid`) and visible `Stimmyz QA Free` /
`Stimmyz QA Paid` labels. They are APK-only and use an isolated, in-memory
entitlement adapter in place of the production adapter. The adapter marks its
entitlement `unverified`, cannot call Google Play Billing, and cannot persist a
Pro grant. QA artifacts are unsigned; use only a disposable developer key for
emulator installation. The production stage excludes the QA adapter and keeps
the native Google Play ownership path. Before finalizing APK/AAB artifacts, the
build scans their extracted payloads and fails if the QA adapter marker, QA
package IDs or QA labels occur. Production records a successful scan for both
APK and AAB; QA records the positive adapter marker check in its APK. No build
mode signs, installs or publishes artifacts.

For same-data Pro-to-Free checks, export a manual ZIP from the paid QA app and
import it into the separate free QA app. These package IDs have isolated private
storage. The `paid` simulator is for feature coverage, not a purchase or durable
entitlement; metadata labels it `Internal QA Pro`. Free is labeled `Internal QA
Free` in build metadata. This directory is not nested under `app-client/src` so its source
root, app identity, and package configuration remain distinct from Dev.

Board, Editor and Library share the approved transparent mint Stimmyz PNG,
packaged locally for offline use. It scales proportionally beside the 48 dp
app-options button. The S launcher icon is unchanged. Details offers Default
and Gallery, with Gallery selected
initially. The GIPHY demo was removed at the owner's request; see the
[gallery update](../docs/play-gallery-picker-2026-10-22.md).

The clean-rebuild baseline test build is 1.0.15/code 16 for ARM64 and x86_64.
The final APK passed build audits and native clean-rebuild, density, Editor and
Library checks, and was installed with `adb install -r`. It is in
[`data/play-clean-rebuild-final-20261019/artifacts/`](../data/play-clean-rebuild-final-20261019/artifacts/)
with SHA-256 `b1367719f15861e5e8b4f5273e4969a0d272f1cdf5ca55cb715c9912ca0b7aed`.
That baseline passed 72 Play tests and strict TypeScript. See the
[clean-rebuild QA record](../docs/play-clean-rebuild-2026-10-18.md).
The owner confirmed an audible phrase in a physical microphone preview; broader
microphone quality and physical-device playback latency remain unverified.
The device-audio spike uses 1.0.16/code 17; its current artifacts, 79 Play tests,
native tests and remaining physical OEM/lifecycle/read-error checks are recorded in
[`DEVICE_AUDIO_CAPTURE_RESULTS.md`](../DEVICE_AUDIO_CAPTURE_RESULTS.md).
Pad dragging, tap-to-move, restart persistence and background interruption passed
simulator checks; see the [reorder verification record](../docs/play-pad-reorder-2026-10-18.md).
First-use microphone permission, recording through Save and relaunch, and
foreground interruption passed emulator checks. The emulator input is silent by
default, so audible recording quality on a physical phone remains unverified.
See the [recording emulator record](../docs/play-recording-emulator-2026-10-18.md).

Run the data/media tests and TypeScript check with the repository's Docker tools:

```powershell
docker compose --profile tools run --rm --no-deps --entrypoint /bin/sh deps -lc 'corepack enable && yarn workspace app-play test && yarn workspace app-play check'
```

The retained transparent-branding baseline is the [October 22 transparent-logo handoff](../docs/design/StimmyzApp_Astra_Final_Transparent_Logo_Handoff_2026-10-22/BRANDING_WORDMARK_HANDOFF.md),
with its [implementation guide](../docs/design/StimmyzApp_Astra_Final_Transparent_Logo_Handoff_2026-10-22/ASTRA_IMPLEMENTATION.md),
prototype and captured previews. Read the [Trim playback contract](../docs/design/StimmyzApp_Astra_Design_Refined_CTA_Library_2026-10-20/TRIM_PLAYBACK_PROGRESS_REQUIREMENTS.md)
for actual-player progress, pause/resume and lifecycle behavior. Earlier design
handoffs and research audits remain historical references. The current changes
and verification are tracked in the [October 22 branding QA record](../docs/play-transparent-branding-2026-10-22.md),
alongside the [October 21 interaction QA record](../docs/play-board-navigation-2026-10-21.md).

Edit Board now saves 3×4/4×4 grids, Pages/Scroll navigation and overlap per board.
Pages reserve their first tile for Quick add; Scroll loads bounded batches with
Quick add only at the top. Pad menus appear only while editing. Playback options
are shared by all assignments of a Library sound and offer volume and repeat.
The local testing build supports protected 0–200% per-sound gain, now reaching
+12 dB at 200%; 100% remains unity. Boosted PCM uses linked-channel limiting
and reconstructed-peak margin; overlap uses protected clip peak bounds. Quiet
clips retain the requested amplification. The 1.0.20/code 21 build passes 145
Play tests, strict TypeScript, 23 native QA cases and 24/24 FFmpeg fixtures.
The build installed on the emulator and the locked Galaxy S23; phone playback
was not tested. See the [amplification QA record](../docs/play-amplification-2026-10-21.md)
for measured results and artifact details.
Android PCM analysis and limiting now run in a native background C++ worker;
the implementation matches the TypeScript algorithm within `2e-6` across the
checked differential cases. Version 1.0.19/code 20 passed dual-ABI build audits
and was installed on the phone with its data preserved. The physical RedSun
retest shows active UI progress within about 0.64–1.16 seconds of the tap,
compared with about five seconds on 1.0.18; this is not acoustic latency.
Broader physical playback QA remains unverified. All 20 emulator playback
checks pass; cold 10–60 second clips reached `source.start()` in 71.6–653.6 ms
across the tested gains. These include engine decode and preparation but do not
measure speaker output. See the [October 22 playback record](../docs/play-playback-fix-2026-10-22.md).
Settings provides master volume, themes and explicit ZIP backup/restore.
Playback progress follows the native audio clock, and contextual Stop all is
available across tabs. Background playback is omitted and stops on leaving the
foreground. Restoring a backup merges owned media and boards and restores app
preferences; existing sound IDs are preserved.
The [first-slice verification record](../docs/play-verification-2026-10-17.md)
contains the passing unsigned APK/AAB build results and artifact checksums.
Local recording/video and reliable creation take priority over further visual
polish; backup/export/import follows in the next priority group. Native build
and device verification are tracked in [STEPS.md](../STEPS.md).
