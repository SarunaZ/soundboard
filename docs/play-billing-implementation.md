# Play Billing implementation notes

Status: local implementation only; Play Console product configuration and
license tester purchase evidence remain pending. The owner approved seven days
of offline Pro grace and confirmed product ID `stimmyz_pro_lifetime`. There is
no automatic beta grant. No real charge or Play Console mutation has been
made.

## Design

The Play app has a small Android-only Expo module at
`app-play/play-native-modules/soundboard-play-billing/`. It uses Google Play
Billing Library **9.1.0**, queried from the current Android Developers
integration page on 2026-11-02. There is no JavaScript IAP service wrapper or
server. JavaScript talks to the module through `src/monetization/playBilling.ts`.
Entitlement reads are synchronous and memory-only (`isPro()`); BillingClient
connection, product lookup, purchase query and restore run asynchronously.

The confirmed product ID wired in code is `stimmyz_pro_lifetime`. The owner
still needs to create its Play Console one-time **Buy** option. The UI receives
the native localized `ProductDetails` price; it does not invent a EUR price
when Play has no product details.

The local SDK inventory records `com.android.billingclient:billing:9.1.0` with
the license named in Google's published Maven POM: **Android Software
Development Kit License** at Google's terms URL. It is not labeled Apache-2.0.
The actual 9.1.0 AAR includes `third_party_licenses.txt` and
`third_party_licenses.json`; both full files and the POM are retained under
`app-play/src/data/billing-notices/` and appear in the offline About notice
viewer. `provenance.json` records retrieval URLs and SHA-256 hashes (POM:
`99B89F5001A3DF1971E5C5B8C3742F1C5197848A64C8105BBC81B4FA6299A545`; AAR:
`D28286D4E4C18725510980DE01211D9B72501E7146D96817FA0C9999AF9B0D22`; extracted
text: `C3F2BD185ED538FD885940ED40EA18F7CAF7202CBC28ECDFF2BE9B6F123C0E27`; JSON:
`24CC3013B45A588136EEE31A2B2252DB279D74D1874C9E728E36D2ECF6F71240`).
The POM also declares AndroidX Activity 1.2.3,
AndroidX Core 1.15.0, Android Data Transport 3.0.0 / 3.1.8, and Google Play
services base 18.5.0, basement 18.9.0, location 19.0.0, and tasks 18.2.0.
The generated offline notices include the Maven artifact and its publisher
license metadata; the final resolved Android Gradle graph and AAR notice
content are recorded in the native release inventory.

## Provider data and permissions

The app's billing code calls `BillingClient` to query the localized product,
launch Play checkout, query ownership, restore, and acknowledge. It does not
emit analytics events, initialize an analytics SDK, or call location APIs.
Google's 9.1.0 POM nevertheless includes Android Data Transport and Play
services Location in the Maven dependency closure. Those declarations alone do
not establish which telemetry those libraries or Google Play transmit, or that
location is collected. The R3 release artifact inventory resolves Billing
9.1.0 with Data Transport API 3.0.0, backend-cct/runtime 3.1.8, Firebase
encoders 17.0.0, and Play services Location 19.0.0 (plus Base 18.5.0,
Basement 18.9.0, and Tasks 18.2.0). The merged manifest includes
`com.android.vending.BILLING` and has no coarse, fine, or background location
permission. This records bundled SDKs and permissions; it does not establish
that these dependencies transmit location or telemetry. Review actual provider
behavior and the Play Data safety entry with the owner before release. The
exact artifact inventory is in
`data/pro-v1-review/TEST_EVIDENCE/NATIVE_ARTIFACTS/sdk-manifest-inventory.json`.

Google Play's Data safety guidance says a developer need not declare financial
transaction information collected directly by a payment service when the app
never accesses it and service collection is governed by the provider's terms;
the developer still must disclose relevant data the app/SDK receives (such as
purchase history or identifiers) and keep the Play listing consistent with the
privacy policy. Owner review is still required for the final Play Console
declaration and actual SDK behavior.

The module grants Pro only when the returned product ID matches and
`Purchase.purchaseState` is `PURCHASED`. `PENDING`, cancel, error, unknown
products and empty purchase callbacks do not grant Pro. A successful
`queryPurchasesAsync` reconciliation with no matching purchased item writes
verified Free, including an empty result. This supports restore and catches
revocation/refund when Play returns the updated ownership list. Non-consumable
purchases are acknowledged; a failed acknowledgement leaves Pro active and is
retried after 5 seconds, 15 seconds, 60 seconds, 5 minutes and then every 30
minutes for up to 48 hours, as well as on subsequent successful ownership
queries. The app never consumes the purchase. Duplicate purchase query/callback
state is idempotent at the entitlement level and acknowledgment is deduplicated
per token while a request is in flight.

## Client-only verification and offline cache

The implementation checks Play Billing's local `Purchase` object, product ID,
and purchase state. This is **on-device verification only**: it does not check
the purchase token with the Play Developer API, protect against a compromised
device/client, or learn about a refund while Google Play is unavailable. A
secure backend, account system, RTDN, and Voided Purchases API were not added.

The native module stores the last successful Play SDK ownership check in
app-private SharedPreferences, excluded from backup. Its timestamp records when
the app last received a successful SDK ownership result; it is not a claim of
remote-server verification freshness. A cached Pro purchase grants offline
access through the inclusive seven-day boundary (`age <= 7 days`). A future
timestamp is rejected, and any later timestamp expires Pro to standard Free
behavior until a successful ownership check restores it. A successful empty
ownership query immediately writes verified Free and revokes grace.

The seven-day deadline is anchored to monotonic elapsed time after it is
evaluated on cold start or confirmed by a successful ownership check. Refreshing
or repeated unverified errors preserve the existing grace deadline; they cannot
restart it. If the wall clock moves behind the verification timestamp, offline
cache access is denied. The in-session expiry timer does not depend on the wall
clock after it starts, so clock rollback cannot extend a running grace window.
Pending and canceled checkout never grants Pro. No beta or development-only
purchase grant exists. When grace expires, saved sound and playback preference
data remains intact; Free playback uses its effective defaults without
deleting the stored Pro preference.

## Native and automated evidence

The checked official guidance supports Billing 9.1.0 and automatic service
reconnection, says to query purchases on successful connection/resume to handle
missed callbacks and pending transitions, and recommends backend validation
where available. Expo documents that IAP requires a development build and is
not available in Expo Go. A dedicated development/native build and Play license
tester account are required for end-to-end purchase evidence. R4 compiled the
native Billing module and produced unsigned APK/AAB artifacts. The retained
`ExpoModulesPackageList.kt`, shrinker mapping, and APK/AAB DEX scans confirm
both native modules are registered and packaged. The exact R4 AAB passed
`bundletool validate` with official bundletool 1.18.3 (release digest verified);
the R4 APK copy also passed `apksigner` v2/v3 verification with a disposable
local QA key. R4 is an intermediate QA build: a restore-path quota regression
was found during fixture restore, so a corrected build is required before final
smoke testing. No Play Billing sandbox purchase or restore has been exercised.
UI tests and pure state/quota tests are not evidence of a real purchase,
restore, or acknowledgment. R4 hashes, dependency checks, DEX/manifest
inventory, bundle validation, and QA signature evidence are in
`data/pro-v1-review/TEST_EVIDENCE/NATIVE_ARTIFACTS/`.

Before the owner-approved grace update, the R4 fresh Docker run passed all 49
script tests and 8 billing entitlement tests. Its audit gate passed the
node-forge/deepmerge regressions and accepted only the exact deepmerge advisory
covered by the local patch. R7 must rerun the full suite against the final
source.

Current JavaScript billing coverage is in
`app-play/src/monetization/monetization.test.mjs` (8/8 passing): synchronous
cached entitlement updates, quotas and stored preference retention,
exact-product/PURCHASED gating, empty-query revocation, inclusive seven-day
cache boundary, future-timestamp denial, repeated uncertain refreshes, expiry,
and pending/cancel exclusion. The native pure policy and monotonic-deadline
coverage is in
`app-play/play-native-modules/soundboard-play-billing/android/src/test/java/dev/sarunas/soundboard/playbilling/BillingOfflineGracePolicyTest.kt`;
three JVM tests pass in isolated Gradle. TypeScript and StageOnly checks also
pass. R7 should run the module's Android `testDebugUnitTest` task as part of its
full build.

## References

- [Google Play Billing integration](https://developer.android.com/google/play/billing/integrate) — current integration and 9.1.0 dependency; 8.0+ automatic service reconnection; localized product details; current purchase flow and lifecycle recommendations. Checked 2026-11-02.
- [One-time product lifecycle](https://developer.android.com/google/play/billing/lifecycle/one-time) — pending/purchased handling, backend verification recommendation, acknowledgment, three-day acknowledgement window, RTDN and voided purchase behavior. Last updated 2026-10-15.
- [Expo in-app purchase guide](https://docs.expo.dev/guides/in-app-purchases/) — IAP requires custom native code/development builds and is not configurable in Expo Go; lists `expo-iap` as an option. Last updated 2026-09-25.
- [ProductDetails one-time purchase offer details](https://developer.android.com/reference/com/android/billingclient/api/ProductDetails.OneTimePurchaseOfferDetails) — localized formatted price, offer token, and rental details are queryable. Last updated 2026-05-19.
- [Google Maven POM for billing 9.1.0](https://dl.google.com/dl/android/maven2/com/android/billingclient/billing/9.1.0/billing-9.1.0.pom) — inspected directly for its license declaration and compile dependencies.
- [Android SDK license terms](https://developer.android.com/studio/terms.html) — license URL supplied by the billing 9.1.0 POM.
- [Google Play Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469) — payment-service transaction-data condition and developer responsibility for other relevant SDK data. Checked 2026-11-02.
