# Privacy and Play declarations — draft, not submitted

The release candidate uses the safe analytics-disabled fallback. Welcome opens an honest Privacy information screen with **Continue to Stimmyz**. The two explicit analytics choices remain implemented behind the service's full configuration/policy gate. No age question is added and no user is assumed eligible because Play targets 16+.

## Proposed transport contract, inactive in this candidate

| Event | Only allowed application properties |
| --- | --- |
| `creation_started` | `source`: `device`, `mic`, `file` |
| `sound_saved` | `source`: `device`, `mic`, `file` |
| `creation_failed` | same `source`; `stage`: `permission`, `capture`, `import`, `trim`, `save`; `error_class`: `permission_denied`, `unavailable`, `invalid_media`, `limit_exceeded`, `storage`, `capture_failed`, `processing_failed`, `save_failed`, `unknown` |

Each event uses a fresh random UUID `distinct_id`; timestamp and the two fixed privacy properties accompany the event. No stable installation/session identity, user/profile association, filenames, board/sound IDs, names, raw errors, URLs, audio, artwork, ages or arbitrary properties are transmitted. Such counts do not measure unique users, retention or user-level funnels. Secure random unavailability drops events rather than using an unsafe identity fallback; platform behavior must be checked before any future activation.

See [`evidence/synthetic-batch.json`](evidence/synthetic-batch.json) for an actual final-sanitizer output with a synthetic public token and UUID. It was written locally; no request was made. [`evidence/shipped-analytics-off.json`](evidence/shipped-analytics-off.json) exercises the actual shipped service with all environment gates set and fetch intercepted: effective OFF, zero calls. Local SDK tests intercept the real core adapter's serialized requests; they are not live production ingestion or packet capture.

Consent format is v3 (`explicitOptIn` and `notWithdrawn`), distinct from completion marker v1. Legacy v1/v2 opt-ins are rejected. Configuration requires explicit enablement, approved **and satisfied** eligibility, valid start/end dates, time within that window, current explicit consent and an open device activation policy. The shipped device policy is hard false. Environment eligibility booleans are test/configuration inputs, not a deployed method for determining a person's eligibility; no future activation is authorized by their presence. Clock rollback latches collection closed for the process. Every creation/queue/dispatch boundary checks its gate. Expiry or withdrawal revokes the transport and discards pending data; requests already accepted by a provider cannot be recalled.

## Declarations and owner decisions

- [`PLAY_DATA_SAFETY_DRAFT.md`](PLAY_DATA_SAFETY_DRAFT.md): artifact-specific data conditions, candidate/future capability distinction, active-track caveat and provider questions.
- [`PLAY_FGS_DECLARATION_DRAFT.md`](PLAY_FGS_DECLARATION_DRAFT.md): mediaProjection use case and reviewer shot list; no video uploaded.
- [`PLAY_PERMISSIONS_AND_SDK_INVENTORY.md`](PLAY_PERMISSIONS_AND_SDK_INVENTORY.md): merged permissions, exported components, SDKs and destination reachability.
- [`PRIVACY_POLICY_RECONCILIATION.md`](PRIVACY_POLICY_RECONCILIATION.md): retrieved live policy, source discrepancies and proposed correction text. Nothing deployed.
- [`PLAY_REVIEWER_NOTES.md`](PLAY_REVIEWER_NOTES.md): no-sign-in instructions and synthetic-media review steps.
- [`OWNER_ACTIONS.md`](OWNER_ACTIONS.md): signing/physical acceptance, privacy approval, Play audience/regions/forms, rights and optional future analytics enablement.

Target/compile SDK 36 is intentional. [Google's current API requirement](https://support.google.com/googleplay/android-developer/answer/11926878) was checked on 30 October 2026 and requires API 36+ for new/update phone apps from 31 August 2026. Final Console audience selections, exact EU countries, content rating, Data safety classification and foreground-service declaration remain owner-controlled. Native 16 KiB evidence is recorded in the candidate report; no physical 16 KiB device test is claimed.

Historical PostHog QA events, processor terms/plan, retention/deletion, contact retention and branded replies remain unverified owner/provider facts. Default OFF is a safe collection fallback, not proof that every disclosure or other active release is covered. No provider settings/data, Play settings, policy site, mail service or production analytics were changed.
