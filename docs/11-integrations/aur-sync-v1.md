# AUR sync v1 · Proposed exchange for P10

30 December 2026 · Design for isolated practice. No endpoint is active under this contract. Keep the two Markdown copies identical. Each application implements its own adapter and tests against the same examples.

## Connection

Aurvenik on the laptop initiates outbound HTTPS on port 443 to private Hostinger staging. The laptop stays on loopback. No inbound router rule or database access across systems. Confirm server identity and certificate validity. Prefer a unique client certificate per installation if the TLS endpoint can enforce mutual TLS. Verify that capability first. For AUR-01 use HTTPS with a registered device key and [HTTP Message Signatures](https://www.rfc-editor.org/rfc/rfc9421) covering method, authority, target, body digest and freshness. Reject expired or replayed requests. Rotate and revoke credentials, separate test and live identities, and bind each device to its environment and outlet. Reject unauthenticated requests before returning data. A tester login alone never grants device access.

## AUR-01 · Empty pull for Owner review

Only the private website side is proposed for the next implementation. The local Aurvenik adapter waits for OB-02 and OB-03. No current application serves this contract. Use the following shared case before introducing any business payload.

| Field | Fictional practice example |
| --- | --- |
| Method and path | `POST /api/v1/sync/pull` over HTTPS with a verified server certificate, JSON only |
| Request | `{"version":1,"installationId":"practice-01","outletId":"outlet-01","after":0,"limit":10}` |
| Success | HTTP 200 · `{"version":1,"commands":[],"next":0,"pending":0}` · private, no-store |
| Meaning | An authenticated practice device reached an empty queue. The cursor stays at zero. No acknowledgement, registration, sale or wallet change occurred. |

Bind installation, environment and outlet to the credential in the registry. Compare them with the request and configured origin. Never trust the body to grant scope. Require v1, an exact schema, initial position zero and an integer limit of 1–50 for this empty rehearsal. Deny unsupported positions without advancing. Do not manufacture an empty success if storage or authentication is unavailable. Reject unsupported methods, other operations, query variations and oversized requests before business processing.

**Proposed practice authentication.** Check whether the actual TLS endpoint can enforce and forward verified per-device client identity. Where supported, require that binding too. For a common replay test, require [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421) signed requests in the practice profile even with mutual TLS. Use a reviewed implementation and pinned verification policy. Cover `@method`, `@authority`, `@target-uri`, `content-type` and [Content-Digest](https://www.rfc-editor.org/rfc/rfc9530) verified against the received body. Bind key ID, creation, expiry and a unique nonce. Verify the configured external target through a trusted edge. Reject untrusted forwarding headers. No automatic downgrade when a required check fails.

For review, allow a lifetime of at most 60 seconds and clock skew of at most 5 seconds. Reject expired, future beyond tolerance or malformed requests. Atomically consume the nonce per credential and environment across workers and restarts through expiry plus tolerance. Record successful contact only on acceptance. Retry a lost reply with a new signed envelope and the same logical position. A repeated envelope must fail even for an empty queue.

Use generic failures without device discovery or member data. Return 401 for invalid authentication or replay, 403 for a valid identity outside its scope, 400 for invalid authenticated input, 409 for unsupported version or position, 429 for throttling and 503 when trust or storage cannot be verified. A rejected request cannot change last successful contact, acknowledgement or business state. Security counters and redacted denial logs are separate. No device onboarding endpoint, secrets in examples, live trust decision or hosted capability is implied.

## Operations

The following table describes the full future exchange. AUR-01 proposes only the empty pull above. Later briefs must authorize any business commands, results or events.

| Proposed POST route | Input | Response and durable effect |
| --- | --- | --- |
| `/api/v1/sync/pull` | Authenticated installation, outlet, last acknowledged position and bounded limit | Ordered pending commands with request ID, kind, schema version, expected revision, verified time and minimum consented payload. Fetching alone never completes a command. |
| `/api/v1/sync/results` | Original request ID, outcome, reason code and confirmed entity reference and version when accepted | Persist the decision once. Return the last contiguous acknowledged position. Retryable failures stay pending. Preserve conflicts for review. |
| `/api/v1/sync/events` | Event ID, kind, entity reference, increasing revision, causation ID and authorized card, eligibility or wallet snapshot | Accept once and acknowledge the ID. Do not replace newer state with older data. On a gap request a refreshed snapshot and show the last confirmed time. |

Use UTC instants, integer paise, whole Crumbs and a rate in basis points. Scope identifiers to the environment and outlet where applicable. A verified registration carries the original submission instant, separate verification evidence reference and notice version. Never transport OTPs, passwords, payment secrets or raw proofs. Validate payload, role, ownership and record version at each operation. Limit logs to redacted references and outcomes.

Hostinger commits the pending request before acknowledging the browser. Aurvenik stores each decision with the local effect and queues its response in the same transaction. Publish confirmed views after commit. A dropped response, restart or concurrent retry reuses the same business ID and payload with fresh transport authentication. Reject changed content under a used ID. Deny invalid credentials or scope, reject unsupported versions, hold stale revisions for review and retry temporary failures with bounded backoff. Never skip unresolved work or replay a sale to repair transport.

## Shared examples for acceptance

| Case | Expected result |
| --- | --- |
| V1-01 · Laptop off | One verified application shows pending. Pull twice, lose the response and restart. One identity and one card appear after confirmation. No extra consent or membership arises. |
| V1-02 · Family | A later joiner shares the family code. The scanned person’s own verified registration starts six calendar months in India. Before expiry use the approved current family rate. From the boundary use 10% for life. A test registration on 15 January at noon expires on 15 July at noon. Pending edits have no effect. |
| V1-03 · Paid sale | Use a fictional 13% quote on ₹1,000 eligible before tax and no prior carry. ₹130 off leaves ₹870. At one Crumb per ₹50, credit 17 Crumbs and ₹20 carry to the primary wallet. Retry, duplicate notification and reprint leave totals unchanged. A different paid bill may earn separately. |
| V1-04 · Reversal | Fully reverse that bill after the presenting member leaves. With no intervening spend restore the original wallet to zero points and zero carry. Duplicate reversal has no further effect. |
| V1-05 · Failure | Refuse wrong site, stale approval, changed payload, duplicate card, stacked discounts and forged or replayed authentication. An outage preserves pending work and the walk-in path. An older snapshot cannot undo a reversal. |

The sample rate is a fixture. Before enabling actual offers, approve family weights, cap, date precedence, month-end handling, eligible items, rounding and offline eligibility. Retain one bill, one card and one discount. Reconcile the immutable sale ID, original beneficiary, applied rate, policy version, discount, eligible net, reward and any reversal at close.
