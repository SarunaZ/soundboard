# Foreground-service declaration — draft only

The required service is `dev.sarunas.soundboard.deviceaudio.DeviceAudioCaptureService`, private (`exported=false`) with type `mediaProjection`. It starts only after the user's Record device audio action and fresh Android authorization. The ongoing capture notification provides Stop. The app captures permitted playback audio locally; it does not upload recordings or capture screen images.

Interruption ends the capture session, releases AudioRecord/projection/writer resources and removes the notification. Valid completed audio can proceed to Trim; empty/protected/failed output is rejected. The callback handles Android/system-chip termination. Capture has a two-minute cap. This foreground service is necessary while the user plays a synthetic source outside Stimmyz. It is not an analytics/background-sync task. Microphone recording is foreground UI only, with no microphone foreground-service type; soundboard playback stops outside the foreground.

Package evidence and exact permissions are in `RELEASE_CANDIDATE.md` and `PLAY_PERMISSIONS_AND_SDK_INVENTORY.md`. Source references: `withDeviceAudioCapture.js`, `DeviceAudioConsentActivity.kt`, `DeviceAudioCaptureService.kt`, `SoundboardDeviceAudioModule.kt`, `src/media/deviceAudioCapture.ts`.

Reviewer video shot list, using the final approved signed build and synthetic audio:

1. Show version, Editor and the Record device audio action.
2. Show the fresh Android authorization sheet and accept it.
3. Show recording status and the ongoing notification while playing an allowed synthetic fixture.
4. Stop from the notification or system chip, return to Stimmyz and show the cleared recording state/notification.
5. Show valid captured audio in Trim, save and play it.
6. Start again to demonstrate fresh authorization; deny/cancel and show recovery. Demonstrate protected/unavailable input messaging separately.

No demo recording/upload or console declaration was submitted. Owner selects the applicable Play use-case category and supplies/approves the video after physical verification. [Google's declaration guidance](https://support.google.com/googleplay/android-developer/answer/13392821) and [Android MediaProjection requirements](https://developer.android.com/media/grow/media-projection) must be checked against the final console form.
