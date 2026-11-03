# Owner actions

No Play submission, publication, provider mutation, external email, production analytics activation or signing-key use is authorized by this work. These are the decisions/actions that cannot be completed autonomously.

## Blockers before distributing the analytics-OFF candidate

| Priority | Owner action / exact question | Evidence or setting | Consequence if missing |
| --- | --- | --- | --- |
| P0 | Key custodian: authorize the existing signing procedure and confirm upload-key/Play App Signing identity. Do not send plaintext keys in chat. | Unsigned APK/AAB and hashes in `RELEASE_CANDIDATE.md`; existing release runbook | `SIGNING_BLOCKED`: unsigned output cannot be installed as a normal app or submitted. |
| P0 | Owner/tester: authorize/use the final signed candidate on isolated test profiles and complete the physical scenario matrix, especially all three sources, system stop/lock/background, permission revocation, offline restart, repeated save, library/boards, ZIP round-trip, accessibility and OEM transfer. | `TEST_RESULTS.md`, signed artifact hash and device/API records | Current-artifact physical acceptance is a release blocker; historical phone records are insufficient. Never reset the owner's real library. |
| P0 | Owner/privacy reviewer: approve the final analytics-OFF policy and actual controller identity, contacts, website hosting/log processing, support retention and deletion procedure. Approve the honest single-Continue Privacy fallback and resulting screenshots. | `PRIVACY_POLICY_RECONCILIATION.md`; live draft still contains placeholders | Published disclosures are not ready for this binary; no deployment has occurred. |
| P0 | Play owner: confirm intended audience selections (16–17 and adults), exact EU countries, content rating, app identity, availability of version code 32 for the intended upload, testing track, Data safety answers across every active distributed artifact, reviewer notes and mediaProjection declaration/video. | The Play draft files in this directory; owner-controlled Console | `PLAY_SUBMISSION_READY=BLOCKED`; no console values were inferred or submitted. If code 32 is consumed, increment/rebuild/reverify before the approved upload. |
| P0 | Owner/distribution reviewer: approve final asset rights and third-party attribution, including native/Maven notice records and FFmpeg LGPL distribution/source obligations. | Existing `asset-rights-inventory.md`, dependency/native audits and candidate provenance; metadata-only notice entries remain | Technical license inventory is not legal/rights clearance. Complete review before external distribution. |

## Only before any future analytics-enabled beta

| Priority | Owner action / exact question | Evidence or setting | Consequence if missing |
| --- | --- | --- | --- |
| P0 for enablement | Owner + qualified privacy reviewer: approve a documented individual eligibility strategy compatible with no age-question onboarding. How is eligibility actually satisfied without inferring it from Play targeting or an opt-in tap? | `BETA_PRIVACY_DECISIONS-2026-10-30.md`, `productAnalytics.ts` device activation policy | Device policy remains hard OFF. Environment booleans are not an eligibility strategy and must not be used to bypass this decision. |
| P0 for enablement | Approve the three-event schema, precise UTC collection start/end dates, duration, purpose and updated consent/disclosure. | `PRIVACY_AND_PLAY_DECLARATIONS_DRAFT.md`, synthetic payload and tests | Missing/invalid dates/eligibility keep the feature OFF. Per-event IDs cannot support unique-user, retention or user funnel claims. |
| P0 for enablement | Provider/account owner: verify actual PostHog project/region, plan, processing terms, retention, deletion mechanism and deletion evidence; decide handling of historical QA events. | Provider console/contracts and historical project evidence | No fixed purge or remote-deletion claim is supported. No settings or remote data were changed. |
| P0 for enablement | Authorize isolated QA of a subsequently reviewed analytics-enabled build and inspect actual transport/withdrawal/storage interruption/restore on Android. | Proposed contract tests are local mocks/interception, not an authorized live-enabled binary | `ANALYTICS_ENABLEMENT_READY=BLOCKED`; no real tester collection may be activated from the present work. |

## Operational checks owned outside engineering

- From an outside mailbox, manually send harmless messages to `support@stimmyz.app` and `privacy@stimmyz.app`, receive them, reply through the intended branded route, and inspect From/Reply-To and authentication headers. Confirm that the private inbox address is not exposed and record the actual provider/retention facts. No external email was sent during this pass.
- After approved distribution, use Play vitals/statistics for aggregate stability/adoption and voluntary tester feedback. Do not enable hidden telemetry or treat these as feature-level analytics. No recurring monitor or remote integration was created.
