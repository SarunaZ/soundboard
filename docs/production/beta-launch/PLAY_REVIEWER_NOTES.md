# Play reviewer notes — draft only

No sign-in, account, paywall or access credential is required. This candidate uses the analytics-disabled beta fallback. First launch shows Welcome → Privacy information → Continue to Stimmyz. Settings shows usage sharing unavailable. All creation/playback/backup features remain available; no age questionnaire is introduced.

1. Start with synthetic audio and an isolated test profile. Do not clear an existing tester's library to simulate first run.
2. Editor → Record device audio. Accept Android's capture authorization and any contextual microphone/notification permission required by the platform. Start a synthetic playback source which explicitly allows capture, return and Stop. Trim, name and save. Android may show screen-sharing wording although this feature saves audio only. Some apps prohibit playback capture; protected/empty input produces a recoverable explanation instead of bypassing restrictions. Device audio capture requires API 29+, while other app functions support min SDK 24.
3. Editor → Record your voice. Grant microphone permission on that action, record a synthetic tone or voluntary test phrase, Stop → trim → save. Microphone recording is foreground-only and leaving the app cancels it.
4. Import audio or video → system file picker → choose a synthetic WAV/MP3/M4A/AAC or supported audio-bearing video. Cancel returns safely. Sources are limited to five minutes/32 MiB; saved trim selections to 60 seconds.
5. Save in Library, assign to a board, play/stop, change volume/repeat/boost, edit/reorder pads, switch boards and choose gallery artwork. Preserve fixture originals. Repeat offline after restart using an approved signed installation.
6. Settings → Backup & restore → choose an export directory → export ZIP. Restore that fixture ZIP and confirm merge without losing existing media. Do not expect analytics consent or onboarding state to be restored.
7. Settings → Send feedback opens an explicit email/share action. No automatic attachment or submission occurs. The policy opens in an external browser.

This unsigned candidate has not been installed during this pass. Before submission, attach the exact signed artifact/version, final reviewer screenshots and foreground-service demo. Use `PLAY_FGS_DECLARATION_DRAFT.md` for the shot list. These notes do not authorize Play submission.
