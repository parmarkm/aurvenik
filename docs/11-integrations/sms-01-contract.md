# SMS-01 · Membership OTP delivery and Owner diagnostics

31 December 2026 · W01–W03 verified in isolation · Provider access, sending and connected diagnostics remain outside this approval

[Joint sequence](ark-launch.md) · [Device authentication](ark-sync-v1.md#connection) · [Membership continuity](ark-continuity.md)

**Decision requested.** Let Nu’Ark issue and verify membership codes, with StartMessaging delivering the SMS. Let the Aurvenik Owner inspect a redacted result. Keep the existing private tester site isolated. No provider credential, OTP or customer phone crosses the POS diagnostic interface.

## Ownership and sequence

| Responsible module | Owns | Boundary |
| --- | --- | --- |
| Nu’Ark membership | Consent, verified destination, purpose, session, challenge, expiry and successful verification | Calls one delivery operation. A provider response never signs anyone in. |
| Nu’Ark SMS service | Effective mode, recipient restrictions, send limits, attempt history and status | Selects exactly one configured adapter. No customer, discount or wallet writes. |
| StartMessaging adapter | HTTPS field mapping, credentials, timeouts and conversion of provider responses | Replaceable through documented operations. Never selects a recipient, changes the code or retries through another provider. |
| Aurvenik | Local Owner permission, outlet selection, diagnostics, offline presentation and audit | Outbound reads only. P07 customer verification, device authentication and ARK membership remain separate. |

Nu’Ark W01 at `314d772` and [W02 at `0b31638`](https://github.com/parmarkm/nuark/blob/0b316386b32cc92d132a263649fc5ad810650972/horizons/SMS-01-W02-evidence.md) passed independently of Aurvenik. W02 exercised simulated responses in one test process. All five application and test package profiles exclude that adapter. No application sender was enabled. The [W03 results](https://github.com/parmarkm/nuark/blob/274b73a5068ff2424b403172bf226bf3373aefe8/horizons/SMS-01-W03-evidence.md) cover the eight simulated cases. Membership preserved a single owner of a phone number during contention. Review the temporary 503 and subsequent 409 before public use. Quota examples do not establish provider enforcement. Resend and phone-change guidance exists only in the test fixture. [Aurvenik OB-02D](https://github.com/parmarkm/aurvenik/blob/main/docs/16-tasks/foundation/OB-02D.md) concerns local booking rights only. A connected status read requires the local ARK-01 trust path after OB-03, a separately approved SMS permission and both implementations. Complete one approved brief per repository at a time.

**Initial use.** Registration and passwordless sign-in use the existing login challenge. A phone change keeps its separate purpose and recent-session check. A later ARK-02 ID lookup must resolve the destination on the server. ARK-03 requires separate proof for each eligible family member. New family journeys, redemption, order alerts, delivery updates, promotions and any POS-initiated send require their own approvals. No membership SMS uses the ARK sync queue.

## Configuration on Hostinger

The six names below describe a future sending adapter. W01 only checks for delivery conflicts. The standalone, private and WEB-01 profiles accept absent settings, empty key and list values, `false` for enablement, `SIMULATOR` for mode and the exact provider and base URL below if supplied. Private packages refuse conflicting settings. The isolated ARK-01 device build rejects any `SMS_` or `STARTMESSAGING_` variable, even a disabled flag. The ordinary site keeps delivery off. No combination selects a real sender. Nu’Ark must enforce these controls independently of the provider. A key labelled for testing can still send billable SMS. Never add a live key to a simulator. If one is present, remove it from that application's runtime settings before any deployment. If exposure is suspected, revoke and replace it. Never include the value in the review record.

| Name | Rule for a future SMS-01 build |
| --- | --- |
| `SMS_PROVIDER` | `STARTMESSAGING` selects this adapter only in a permitted sending profile. It cannot activate delivery alone. |
| `STARTMESSAGING_BASE_URL` | Permit only `https://api.startmessaging.com` for this adapter. No redirects, credentials, custom paths or browser overrides. |
| `STARTMESSAGING_API_KEY` | Required only for an approved sending profile. Use different keys for UAT and production. Inject at runtime on the Nu’Ark server only. |
| `SMS_ENABLED` | Exact `true` permits evaluation of the other gates. Missing or `false` permits no provider connection. Invalid values are configuration errors. |
| `SMS_MODE` | Exactly `SIMULATOR`, `UAT` or `PRODUCTION`. The deployed build, trusted host, database and environment must independently match the mode. |
| `SMS_ALLOWED_NUMBERS` | UAT only. Comma-separated exact, canonical Indian mobile numbers including +91, restricted to consenting testers. Reject an empty list, blanks, duplicate or malformed entries, wildcards and ranges. Never publish this list. |

| Deployment | Enabled and mode | Recipient and effect |
| --- | --- | --- |
| Existing locked private package, WEB-01 or isolated ARK-01 | Always locked | Keep the tester gate and OTP blocks. A variable cannot unlock it. |
| Isolated simulator | `false` and `SIMULATOR` | Fictional records only. No provider secret or recipient allowlist. Simulated codes stay inside the gated fixture. No network delivery. |
| Dedicated private user acceptance test (UAT) | `true` and `UAT` plus explicit test authorization | Require tester access, isolated data, dedicated key, exact allowlist and approved spend limit. Check the normalized destination again immediately before every send, including a replacement phone. |
| Approved public release | `true` and `PRODUCTION` plus explicit launch authorization | Separate production key and approved production binding. Only eligible, user-requested service codes. No UAT list, test screen, fixed code or simulation transport. |
| Disabled, conflicting or incomplete configuration | No network sends | Show a safe disabled or configuration error state. No automatic fallback to another sender or a mock. |

Never infer production from a missing setting. The Owner retired the unused previous provider on 30 December. This supersedes its compatibility requirement. Keep the injectable test sender. A simulator carrying a credential or a production mode on a test host is a fault. No provider request may leave that profile, including diagnostics. Keep the public café site and ordinary POS checkout available.

**Owner administration.** In the approved deployment environment the Owner reviews the mode, delivery lock, allowlist readiness, usage against budget and configuration faults without seeing secret values or recipients. “Review SMS configuration” opens the same restricted checklist as **SMS service → Configuration review**. “How do I pause SMS?” opens the shutdown procedure. A prompt cannot change any setting. Only the authorized hosting administrator may enter, replace or remove a key through private server configuration. Apply changes to every worker and verify the resulting mode without a test send. Never send on startup, saving, refreshing or changing a setting.

## Provider interface

Keep the current membership sender callable as `sendOtp(phone, otp)`. Inject the approved delivery service at server startup. Define the following internal operations in the SMS module before wiring an adapter. The POS and browser cannot call them.

**Compatibility finding.** Keep `sendOtp` null when disabled. The current caller treats any fulfilled call as success, even a resolved `false`. A future adapter must resolve only for validated acceptance of the current attempt. Reject all other outcomes to the caller, including ambiguous ones. Preserve the difference between denial and uncertainty inside the SMS service. Bind one immutable operation and policy context per request without global mutable state. The caller must recheck currency and eligibility before enabling a challenge.

| Proposed operation | Minimum input | Allowed result |
| --- | --- | --- |
| `sendCode` | Opaque operation ID, policy revision, canonical destination and transient six-digit string | Accepted with a private message reference, definite rejection with a safe reason, or uncertain outcome. Only a current accepted attempt can enable verification. |
| `checkDelivery` | The saved private message reference, bound to the adapter that accepted it | Accepted, delivered, failed or unknown with an observation time. Keep transport errors private. |
| `readSmsConfiguration` | Current authorized website Owner and scope | Mode, lock state, presence checks, allowance readiness, budget state and safe corrective guidance. No key values, lists or member data. |

The adapter must pass the same fixture tests before replacement. Preserve approved existing sender callers. Record a missing provider capability explicitly. Keep verification, eligibility and provider-specific decisions with their own modules.

## One send and one verification

1. A person requests a code on the applicable screen. Validate the request, destination, purpose, session, rate limits and environment before issuing a challenge. Return a neutral response for unknown or disallowed identities. Use a separate opaque attempt reference for diagnostics.
2. Membership creates a six-digit code and a time-limited proof. Preserve leading zeroes. Give the selected adapter the normalized destination, transient code and one operation ID. Keep the existing challenge and browser response contract. Neither the raw code nor a provider receipt belongs in browser logs, prompts or durable queues.
3. Under the [StartMessaging OTP reference](https://startmessaging.com/otp-api), use `POST /otp/send`, the server-only `X-API-Key` header, `X-Idempotency-Key` for this attempt, `phoneNumber` and a string `variables.otp`. Verify the account supports this exact custom-code flow before enabling it. If unsupported, stop for design review. Never silently switch code generation or verification to the provider.
4. Accept only the documented successful response with an unambiguous `data.messageId`. Map the provider reference privately to the internal attempt. A valid acceptance may mark only the current challenge sent. The website verifies the human-entered code once under the existing purpose, session, attempt and expiry rules. Do not call the provider verification endpoint in this design.
5. A bounded background check may query `GET /messages/:id` using the stored provider message ID. Convert sent to `ACCEPTED`, delivered to `DELIVERED` and failed to `FAILED`. Unknown, malformed or timed-out responses cannot prove delivery. Stop polling on a terminal result or the approved deadline. Ignore stale responses. Conflicting terminal reports require review. No poll can create or validate a challenge.

**Provider qualification.** Before using the account, confirm the send response schema, message lookup field, idempotency scope and retention, delivery status vocabulary, timeout limits and charges on the selected route. Do not substitute the envelope request ID or verification ID for the message ID. Use a test double for malformed and lost replies. No real fault injection. These field mappings are based on the published reference. No account-specific capability has been tested.

**W02 boundary.** Compare the published sample with fictional responses in memory. Require a well-formed response tied to the originating call and an eligible current attempt. The provider request and verification identifiers do not establish correlation with a local challenge. Keep the existing sender null in every application package. Only the injected test caller can observe simulated acceptance. W02 introduces no provider credentials, hosted simulation, delivery polling, Owner diagnostics or Aurvenik permission. Members keep the same manual and local AI sign-in guidance. Production and multi-worker retry rules below are later requirements.

**W03 boundary for review.** Exercise the existing Membership handlers with a disposable local database and an injected in-memory sender. A login challenge can establish a pending application or a returning member session. A change requires the same recently verified member session at request and verification. A successful request cannot itself authorize either account action. A replacement invalidates the older challenge even if the new send fails. Preserve the original membership on failure.

Test the seven local rate buckets and single-use proof under contention. Report the two delivery ceilings below separately from website enforcement. Local help may explain the next permitted step. The person requests delivery, supplies the code, consents and submits. Keep the proposed help cases within the isolated exercise. No deployed sender, provider account, POS diagnostic, card activation or new shared payload is authorized.

### Failure and retry rules

- Keep the local five-minute lifetime, five verification attempts, 60-second resend delay and existing phone, network and global quotas. Also enforce the documented ceilings of three OTPs per five minutes per number and 20 OTP sends per second per account across workers. Honour any stricter route or account limit. Confirm account limits before UAT. A provider-managed verification limit applies only to that provider workflow.
- Bind one internal operation to one destination, challenge, purpose and configuration revision. Enforce the approved test budget atomically across concurrent attempts. Stop at the cap, including uncertain submissions awaiting cost reconciliation. Reject changed input under the same ID. Serialize concurrent duplicates. Reuse the original result if known. Limit any transient retry to one additional attempt in the same request, with the same payload and idempotency key, only after proving provider deduplication and while the challenge is current. Recheck authorization. No new send on refresh, restart, delivery lookup or reconnection.
- Stop on bad credentials, invalid template, refusal, exhaustion or throttling. Respect the cooldown and any longer retry interval. If acceptance is uncertain, record `UNKNOWN`, invalidate that unconfirmed challenge and surface a safe recovery instruction. Never retain the code for later replay. Recovery from a crash must not revive an orphaned challenge.
- An intentional resend needs another human action and a fresh eligible challenge after the cooldown. Invalidate the prior challenge. A late receipt cannot erase or validate a newer challenge. Changing mode or credentials invalidates pending challenges from the old configuration. Preserve completed evidence.

## Owner status exchange

These proposed version 1 reads are separate from the ARK-01 empty pull. They require no sync cursor change. An Owner action reads the last recorded evidence. It cannot open a provider connection, reveal a secret or initiate an SMS.

| Operation and route | Request | Restricted result |
| --- | --- | --- |
| `readSmsHealth` · `POST /api/v1/sms/health` | Version 1, installation and outlet references | `version`, `mode`, `state`, `observedAt`, `reason` |
| `readSmsDelivery` · `POST /api/v1/sms/delivery` | Same scope and an opaque `deliveryRef` selected from authorized records | `version`, `deliveryRef`, `status`, `observedAt`, `reason` |

The local backend rechecks the active Owner and outlet on every read. Bind each signed request to the registered installation, environment, outlet and a short-lived, server-verifiable Owner authorization with the required read scope. A browser role, tester password or device signature alone is insufficient. Before enabling either route, specify and prove issuance, revocation and replay handling for that authorization. Deny if the website cannot validate it or cannot map the record to this outlet. No search by phone or raw provider reference. Scopes must never default to all outlets.

**Fictional examples for both implementations.** The installation and outlet fields must match verified server context. A diagnostic reference is distinct from a challenge token or a provider ID. It grants no access by itself. The Owner selects a reference in a restricted website history view or enters the reference into the local private form. No POS list or customer search is implied.

| Read | Request body | Response body |
| --- | --- | --- |
| Health | `{"version":1,"installationId":"practice-01","outletId":"outlet-01"}` | `{"version":1,"mode":"SIMULATOR","state":"SIMULATED","observedAt":"2026-12-30T08:00:00Z","reason":"TEST_ONLY"}` |
| Delivery | `{"version":1,"installationId":"practice-01","outletId":"outlet-01","deliveryRef":"example-42"}` | `{"version":1,"deliveryRef":"example-42","status":"SIMULATED","observedAt":"2026-12-30T08:01:00Z","reason":"TEST_ONLY"}` |

Allowed reasons for the initial read contract are `NONE`, `TEST_ONLY`, `DISABLED`, `CONFIGURATION`, `RATE_LIMIT`, `UNAVAILABLE`, `PENDING` and `DELIVERY_FAILURE`. No provider text. Return null for unknown observation time or unavailable mode. Reject unsupported versions, extra fields and mismatched references. A fresh observation supersedes an older one in the same scope.

Health states are `DISABLED`, `SIMULATED`, `READY`, `DEGRADED` and `UNKNOWN`. Ready means configured for the approved profile. Delivery states are `SIMULATED`, `PENDING`, `ACCEPTED`, `DELIVERED`, `FAILED` and `UNKNOWN`. No state constitutes identity verification. Use UTC observations and enumerated reasons only. Keep the website configuration checklist separate from both POS response bodies. Show unknown when there is no evidence. Label stale information historical. Clear it on logout or scope change.

Reject untrusted requests with 401, unauthorized scope with 403, malformed input with 400 and unverifiable service state with 503. Do not distinguish missing and inaccessible references to unauthorized callers. Return private, no-store responses. No SMS data belongs on a receipt, customer timeline, reward transaction or sync event.

## Manual and AI boundaries

| Manual action | Equivalent request | Human decision |
| --- | --- | --- |
| Member sign-in or registration | “Help me request a sign-in code.” | Open the correct form. The person supplies the number or ID where supported, requests delivery and enters the code. |
| Change mobile number | “Help me verify my new number.” | Require a recent session and explicit verification of the new number. |
| Request another code | “Help me request a replacement code.” | Show the same eligible request screen and remaining wait. Only a person can submit a new request. |
| Owner → Configuration review | “How do I pause SMS?” | Open the redacted checklist. Only the hosting administrator can change settings. |
| Owner → SMS service | “Show Nu’Ark SMS health.” | Read the same scoped service status. Configuration and credentials remain under human control. |
| Owner → Delivery history → Selected attempt | “Check Nu’Ark SMS delivery.” | Read the selected result and safe recovery guidance. An AI suggestion cannot resend. |

Run local command handling before any optional model. Reject pasted credentials, private numbers and codes from prompt processing. No model access to raw request or response bodies, provider keys, OTPs, database rows or privileged settings. Test identical results, access denial, switching paths, cancelled reviews, role revocation and manual operation during a model outage. Credentials, consent, proof entry and final send approval stay with people.

## Release and recovery

- **No live test by default.** The provider's [testing guidance](https://startmessaging.com/blog/test-otp-locally-without-sms-cost) describes no OTP sandbox or test key. Use local doubles and an outbound network block. Never pass simulator numbers to a real gateway.
- **Before a real send**, confirm account and KYC status, exact approved sender, DLT entity and template mapping, delivery chain, applicable consents, budget, authorized test window and recipient with the Owner and provider. Record the review against [TRAI sender guidance](https://www.trai.gov.in/advice-to-senders). Separate transactional and promotional consent. No offers in service codes. Missing evidence keeps delivery disabled.
- **Secrets and audit.** Use restricted hosting settings or a secret manager, never client build variables, public files, Git, test fixtures or chat. Keep only scoped references, actor or system trigger, timestamps, coarse status, attempt count and outcome in redacted history. Restrict provider identifiers to the adapter. Define retention and purge tests before real use. Follow [OWASP secret management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- **Stop delivery** on an unauthorized destination, repeated billing, secret exposure or unexplained response. Disable sending, restart the affected workers, revoke the affected credential if needed, invalidate pending codes and verify zero outbound traffic. Reconcile redacted receipts and costs. Restore the prior locked build without restoring spent codes or secrets. Re-enable only after separate review.

Keep both copies of this document identical. Each repository has its own acceptance cases and must record results independently. Simulated acceptance cannot establish handset delivery. A controlled real send cannot authorize production, membership activation or connected checkout.
