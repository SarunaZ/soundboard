# Play Data safety — draft only

Use this with the **exact candidate** described in `RELEASE_CANDIDATE.md`, not as a submitted form. The distributed artifact is analytics OFF; the proposed analytics capability below is dormant and does not justify activating collection. Owner must account for other active distributed artifacts, especially the previous consented QA build.

| Data / action | OFF candidate | Proposed later enabled beta / questions to confirm |
| --- | --- | --- |
| Recordings/imported audio, filenames, sound/board metadata, artwork | Local app processing/storage. No media upload API. Explicit ZIP/share destination is selected by the user. | Never included in analytics. |
| Usage events/app interactions | No dispatch: device activation policy hard false, default build flag false. | Optional creation start/save/failure counts only, used for analytics; assess Play's App activity categories. |
| IDs | No persistent analytics ID is created; legacy identity/summary files are removed best effort. | Fresh random per-event UUID `distinct_id`; no intentional cross-event/user identity. Assess Play device/other-ID category rather than calling this anonymous. |
| Diagnostics/errors | No automatic crash reporting or unrestricted error uploads. Analytics diagnostics are default OFF and allowlisted. | Enumerated failure source/stage/error class only; no messages, paths or stack traces. |
| Network metadata | Opening the policy launches an external browser. Feedback launches the user's email/share route. Android/Play operate their platform services separately. No packet capture was performed. | EU HTTPS ingestion necessarily exposes network/request metadata such as source IP to the network/provider despite GeoIP enrichment being disabled. Provider facts/retention must be verified. |
| Email/contact messages | User explicitly chooses to compose/send; no automatic logs/media/identifiers attached. | Operator contact handling, forwarding providers and retention need approval. |

Proposed enabled-beta transport is `POST https://eu.i.posthog.com/batch/` with TLS, `$geoip_disable=true`, `$process_person_profile=false`, no profiles/autocapture/replay/screens/URLs. This is not end-to-end encryption. Queue is memory-only, bounded to 50 rows with 24-hour sanitation TTL; withdrawal wipes it and attempts to abort requests, which cannot unsend accepted data. Collection ends at an approved finite UTC cutoff. Provider storage retention/deletion is **not** the queue TTL or collection cutoff.

Do not select “no data collected” solely because this installation or build defaults OFF. Confirm all active track artifacts and SDK behavior first. The final answers, optionality, purpose, processor/service-provider sharing classification, identifiers, encryption, deletion and any ephemeral-processing claims require owner approval. No 30/90-day retention or instant remote deletion has been verified.

Google requires this form for closed/open/production distribution; an app exclusively on the internal testing track is exempt. These distinctions were rechecked against [Google's Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469) on 30 October 2026. Local-only processing is distinguished from off-device collection there. This file does not certify compliance or authorize submission.
