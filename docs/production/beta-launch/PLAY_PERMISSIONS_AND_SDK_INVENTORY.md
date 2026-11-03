# Permissions, SDKs and destinations — candidate inventory

Exact final package hashes and inspection results are in `RELEASE_CANDIDATE.md`. This inventory distinguishes available native capabilities from app-initiated use; an included network permission is not evidence of media upload or activated analytics. No new app permission was added by this handoff.

## Merged permissions

| Permission | Use / prompt |
| --- | --- |
| `android.permission.RECORD_AUDIO` | Requested on explicit microphone or playback-capture actions. Microphone uses foreground local recording; device playback uses AudioPlaybackCapture and this permission, without recording microphone audio in that source. Declining is recoverable. |
| `android.permission.FOREGROUND_SERVICE` | Normal permission for ongoing user-initiated playback capture. |
| `android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION` | Typed projection foreground service, API 29+ playback source; fresh system authorization per session. |
| `android.permission.POST_NOTIFICATIONS` | Contextual recording notification permission where required by Android; Stop remains part of the capture service notification. |
| `android.permission.INTERNET` | Library/platform network capability; app analytics transport is hard-disabled. Policy opens externally in the browser. No media upload API exists in the Play profile. |
| `android.permission.ACCESS_NETWORK_STATE` | Connectivity status from NetInfo/native libraries. |
| `android.permission.ACCESS_WIFI_STATE` | Native connectivity dependency capability; no location permission/SSID analytics added. |
| `android.permission.MODIFY_AUDIO_SETTINGS` | Audio mode/routing for local recording/playback. |
| `android.permission.WAKE_LOCK` | Native audio/platform dependency capability; not a background analytics job. |
| `android.permission.VIBRATE` | Native React Native/platform capability. |
| `dev.sarunas.soundboard.play.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Signature-protected AndroidX dynamic receiver permission, not a user runtime prompt. |

The package omits camera, overlay, broad external-storage/media-read/manage-storage permissions, microphone foreground-service type and background media-playback foreground-service type. Gallery/file import uses system pickers. Manifest image/video intent queries are dependency resolver visibility declarations, not CAMERA permission or a new camera feature.

Source: `app-play/app.json`, `app-play/plugins/{withDeviceAudioCapture,withPlayRelease}.js`, `src/media/{recording,deviceAudioCapture,localAudio,artwork,backup}.ts`, native `DeviceAudioConsentActivity.kt` and `DeviceAudioCaptureService.kt`. Final `permissions.txt` and both manifest dumps are package evidence.

## Components and startup

- Exported `MainActivity`: launcher plus `exp+stimmyz-play` scheme. App code does not import media or grant consent from arbitrary incoming URL content.
- Exported `androidx.profileinstaller.ProfileInstallReceiver`: protected by system `android.permission.DUMP`; not an unrestricted application data receiver.
- Private `DeviceAudioCaptureService`: only `mediaProjection` (`0x20`) foreground-service type; private `DeviceAudioConsentActivity`.
- FileSystem/ImagePicker/Crop providers are non-exported with explicit URI grants, not public file servers. Crop activities, AndroidX startup provider and disabled Google photo-picker dependency metadata service are non-exported.
- Expo updates are disabled in the merged manifest. The `CHECK_ON_LAUNCH=ALWAYS` metadata does not override `expo.modules.updates.ENABLED=false`. No account, ad SDK, automatic crash uploader or analytics startup request is configured.

## SDKs and network reachability

| Package/family | Candidate role | App-initiated destination |
| --- | --- | --- |
| Expo 57.0.13, React Native 0.86.2, React 19.2.3, Hermes | App runtime/native bridge | No app cloud API configured by the isolated profile |
| Expo Audio, react-native-audio-api 0.13.2, local soundboard-device-audio, FFmpeg 8.0.3 | Local recording/decode/render/playback | None; FFmpeg network/OpenSSL disabled and only file protocol enabled |
| Expo DocumentPicker/FileSystem/ImagePicker/ImageManipulator | Explicit system selection, local persistence and bounded gallery thumbnail | None; saved artwork URI resolves to an owned local file. Legacy Imgflip attribution URLs are metadata, not an active fetch path |
| NetInfo 12.0.1 | Connection status | No telemetry destination configured |
| PostHog core 1.61.2 / types 1.418.0 | Inactive proposed analytics capability; no React Native analytics SDK/autocapture/replay integration | Only allowed adapter route is `POST https://eu.i.posthog.com/batch/`, unreachable under the shipped closed policy |
| AndroidX/Media3/OkHttp/Okio/native transitive libraries | Platform/media/network infrastructure | Capability inventory, not proof of background connections; no packet capture was performed |
| External browser / email/share | User explicitly opens policy or feedback | `https://stimmyz.app/privacy/`, `mailto:support@stimmyz.app`; browser/mail provider metadata is outside the app transport |

Exact direct dependency versions are recorded from manifests/lock; actual selected Maven graph is retained with the final artifact. The source inventory and package scan reject Dev downloader sources/markers (`yt-dlp`, extractor, Python/QuickJS) from Play, preserving the separate Dev app.

JavaScript/build dependencies such as Expo CLI, glob, minimatch, node-forge and LightningCSS are distinguished from Android runtime code. Final security versions and audit results are listed in `RELEASE_CANDIDATE.md`. The existing offline notice inventory includes runtime plus Expo build-tool closure and 43 metadata-only notice records; it is not an exact R8 runtime SBOM or completed legal attribution review. FFmpeg source/signature/configuration/license evidence is retained alongside the candidate. Asset/native/Maven distribution rights remain owner-review items.

No sign-in/app-access credential is needed. No production analytics is activated. Provider IP/request metadata and actual retention cannot be inferred from the EU hostname or disabled GeoIP enrichment; future activation requires the owner decisions in `OWNER_ACTIONS.md`.
