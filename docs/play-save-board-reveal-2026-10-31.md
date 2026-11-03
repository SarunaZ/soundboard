# Play save and board reveal — 2026-10-31

Creation now assigns every saved clip to the selected pad when the user started
from one. A save started without a pad target, including Editor creation, uses
the active board's next empty pad and appends a pad when needed. The captured
pad's expected clip ID still guards against stale saves. An explicit stale-pad
retry retains its replacement confirmation, and a failed assignment remains
available through Retry in the Library/board notice.

After assignment, Play returns to the board, selects the destination board when
needed, moves to the pad's page or loads enough of a Scroll board to show it,
then briefly announces and outlines the new pad. The reveal uses row geometry
for the Quick add tile and 3×4/4×4 layouts. User scrolling or manual page changes
cancel any pending automatic scroll so a late layout callback cannot move the
board again.

Regression coverage was added for null-target and captured-pad assignment
planning, stale-pad protection, append behavior, full-capacity preservation,
and page/scroll row geometry, including a destination beyond the initial 15
sounds. The Play Node suite passed 255/255 tests, including the new cases, and
strict TypeScript passed for both apps. The final repository verification also
passed 13 transfer tests, all 15 stage/plugin tests, and the Play `-StageOnly`
inventory check (121 files, 79 sources). No new APK was built or installed, and
no Android device was connected during that source-only verification.

## Follow-up install

The staged source at `data/play-save-import-20261031-final` was subsequently
built with the existing `build-play-from-stage` helper, using the verified
FFmpeg 8.0.3 cache. Native and ZIP 16 KiB checks passed for 22 libraries. The
signed ARM64 APK is Play package
`dev.sarunas.soundboard.play`, version 1.0.31/code 32, with capture enabled and
analytics disabled. It used the existing private-release signer (SHA-256
`467f0fa1246038a1ed190d71c427923e344c5a16611349e7acf43ab281320571`).

`adb install -r` succeeded on Samsung SM-S928B (serial `R5CWC206XDT`). Existing
app data was retained (`firstInstallTime` 2026-10-31 09:08:56). A cold launch
reported `Status: ok`, `TotalTime: 281ms`; the foreground MainActivity was
verified at PID 30399. This confirms installation and launch only; trimming and
import UI behavior were not verified on the phone. The APK is
`data/play-save-import-20261031-final/private-release-installed/stimmyz-1.0.31-private-release.apk`,
SHA-256 `83749d6ec93f5ea44521e93c7eaf43b57d3f82b4f374f0a999c101341fbbe13f`.
