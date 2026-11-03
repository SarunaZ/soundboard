# Privacy policy reconciliation — draft, not approved for publication

Read-only retrieval of `https://stimmyz.app/privacy/` returned HTTP 200 on 30 October and was refreshed on 31 October 2026. Evidence: `data/beta-launch-qa-20261031/live-policy.html` and `live-policy-headers.txt` (earlier snapshot retained separately). The visible policy remains an October 25 draft and matches the material shortcomings in `website/src/pages/privacy/index.astro`. No website source, deployment or remote service was changed.

| Current policy issue | Candidate behavior / proposed correction |
| --- | --- |
| Assumes no analytics SDK; says release SDK audit has not happened | PostHog core 1.61.2 is a packaged dependency, but the device activation policy is hard OFF. Distinguish packaged capability from actual data collection. Never describe a future enabled artifact as covered by this OFF-only statement. |
| Backup is described as a question | Android backup/transfer exclusions and `allowBackup=false` are configured and package-inspected as reported in `RELEASE_CANDIDATE.md`. OEM transfer behavior is untested. Explicit user ZIP export contains media/boards/preferences, excludes consent/onboarding/analytics state, and external copies persist independently. |
| Removing a board assignment and deleting a sound are conflated | Removing a pad assignment preserves its Library sound. Library deletion removes app-owned sound data; external originals and exported ZIPs are outside that deletion. |
| Intended age audience is left undecided | Owner's intended EU audience is 16–17 and adults. No age question or verification is implemented. This audience label is not analytics consent eligibility. Analytics stays OFF. No 13+ claim was found in the retrieved policy/source. |
| Hosting provider left undecided | Current response identifies Vercel. A response header does not establish operator contract, full log retention, subprocessors or transfer basis; obtain those facts before approving wording. |
| Support retention described generally | Incoming privacy forwarding to Gmail was owner-confirmed in the prior decision record; outgoing branded replies, operator retention and deletion procedure remain unverified. No test email was sent. |
| Controller identity | The source and live draft name Šarūnas Zubė, operating as Stimmyz, and `privacy@stimmyz.app`. Owner must confirm these are the final controller/contact details. |

## Proposed replacement copy for owner review

> This Stimmyz Android beta keeps optional usage analytics disabled. The app includes an inactive analytics library; it does not send usage events in this build. Welcome and Privacy explain this before first use, and Settings shows analytics unavailable. Recording device playback, microphone recording, importing, trimming, saving, playing, boards, artwork and ZIP backup work without analytics. No account or age question is required.
>
> Sounds, imported copies, gallery thumbnails, boards and preferences are processed and stored locally. Device audio capture requires Android's authorization for each session and works only where Android and the source app permit capture. Microphone access is requested when you choose microphone recording. File and image selection use Android pickers.
>
> Android automatic backup and device transfer are excluded by the app's backup configuration; behavior across all manufacturers has not been physically verified. You may explicitly export a ZIP containing saved media, boards and preferences. It excludes analytics consent, analytics identifiers and first-run completion. External source files and ZIPs you export remain under your control and are not removed by deleting an in-app sound or uninstalling Stimmyz.
>
> Send feedback opens your email app or Android share sheet only after you select it. Stimmyz attaches no sounds, logs or device identifiers automatically. You choose the message content and whether to send it. Opening the privacy website sends a normal browser request to its hosting provider. Contact and website processing, retention, recipients and applicable rights must be described using the operator facts approved below.

Do not remove the live draft warning or publish this text until the owner approves the policy, hosting/contact facts and the exact distributed artifact. Any later analytics-enabled version requires a new reviewed disclosure and consent/eligibility strategy. Do not promise anonymity, unique-user statistics, instant remote deletion or a 30/90-day purge. Provider retention/deletion and historical QA events remain separate owner/provider tasks.
