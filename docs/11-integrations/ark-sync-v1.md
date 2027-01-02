# ARK sync v1 · Nu’Ark and Aurvenik

2 January 2027 · Step 1 · [Ownership](ark-continuity.md#ownership) · [Joint acceptance checklist](ark-launch.md#joint-acceptance-checklist)

Three separate capabilities have different credentials and permissions. The first is an existing read. The second is an isolated rehearsal. The third is the agreed business contract for later implementation. No route is activated by this document. OB-03E remains on hold.

## Counter lookup

**Existing single-device profile.** Only the authorized Mac server calls `POST https://nuark.in/api/membership/counter/lookup`. Keep the [deployed signing and gateway contract](https://github.com/parmarkm/nuark/blob/93d3cc5f650c030342c777c8e05dc3a1b69d67a1/horizons/ARK-counter-lookup.md#device-security) unchanged. It uses a separate RFC 9421 HMAC-SHA256 device signature, a 60-second lifetime, fresh nonce and private, no-store responses. Never reuse this key for sync. Exact UTF-8 JSON, maximum 512 request bytes. Fictional request and illustrative success follow.

```json
{"version":1,"method":"qr","value":"NUARK-7V4C4AB6","adult":true,"consent":true}
```

```json
{"version":1,"status":"match","maskedCard":"NUARK-•••AB6","displayName":"Amrit","wallet":"primary","profileBps":1000,"revision":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","preferences":[],"checkout":false}
```

- `id`, `qr` and `barcode` accept the complete literal `NUARK-` plus 6–8 uppercase alphanumerics or 16 uppercase hexadecimal characters. `mobile` accepts `+91` and ten digits starting with 6–9. Human permission and adult confirmation are required every time.
- HTTP 200 returns only the fields above. First name, last three card characters, `primary` or `family` role, 1000–1200 basis points in steps of 50, opaque 43-character base64url revision, empty preferences and `checkout: false`. Neither role nor suffix is an account key. Revision supports equality only. No enrollment, marketing consent, financial authority, offline cache or stable sync identifier follows from this read.
- HTTP 404 covers every miss including inactive or unconfirmed. Malformed input 400, authentication or replay 401, throttled 429, unavailable 503. Fail closed on timeout, unexpected shape, status or checkout value. Use the existing private comparison, including a fresh read bound to the same session and basket within five minutes. Clear on exit. The model can open the form only.

## Connection

For sync, Aurvenik initiates outbound HTTPS to the registered Nu’Ark origin. Verify server TLS, installation, environment, approved capability and outlet. No inbound café port, shared database, browser credential, redirect, query string or untrusted forwarded target. Bind and revoke one device key per environment and installation. Require the configured client certificate as well when bound. Check hosted support before connected staging. Never fall back to another environment or profile.

## ARK-01 · Empty pull for Owner review

The isolated website build supports the following example with a simulated installation. A connected Aurvenik pull is pending separate approval. The application-level request signature is mandatory in this build. A configured certificate binding adds a second check. No business payload is enabled.

| Field | Fictional practice example |
| --- | --- |
| Method and path | `POST /api/v1/sync/pull` over HTTPS with a verified server certificate, JSON only |
| Request | `{"version":1,"installationId":"practice-01","outletId":"outlet-01","after":0,"limit":10}` |
| Success | HTTP 200 · `{"version":1,"commands":[],"next":0,"pending":0}` · private, no-store |
| Meaning | An authenticated practice device reached an empty queue. The cursor stays at zero. No acknowledgement, registration, sale or wallet change occurred. |

Bind installation, environment and outlet to the credential in the registry. Compare them with the request and configured origin. Never trust the body to grant scope. Require v1, an exact schema, initial position zero and an integer limit of 1–50 for this empty rehearsal. Deny unsupported positions without advancing. Do not manufacture an empty success if storage or authentication is unavailable. Reject unsupported methods, other operations, query variations and oversized requests before business processing.

**Sync authentication.** Use the rehearsal’s Ed25519 profile. Check whether the actual TLS endpoint can enforce and forward verified per-device client identity. Where supported, require that binding too. For a common replay test, require [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421) signed requests in the practice profile even with mutual TLS. Use a reviewed implementation and pinned verification policy. Cover `@method`, `@authority`, `@target-uri`, `content-type` and [Content-Digest](https://www.rfc-editor.org/rfc/rfc9530) verified against the received body. Bind key ID, creation, expiry and a unique nonce. Verify the configured external target through a trusted edge. Reject untrusted forwarding headers. No automatic downgrade when a required check fails.

Allow a lifetime of at most 60 seconds and clock skew of at most 5 seconds. Reject expired, future beyond tolerance or malformed requests. Atomically consume the nonce per credential and environment across workers and restarts through expiry plus tolerance. Record successful contact only on acceptance. Retry a lost reply with a new signed envelope and the same logical position. A repeated envelope must fail even for an empty queue.

Use generic failures without device discovery or member data. Return 401 for invalid authentication or replay, 403 for a valid identity outside its scope, 400 for invalid authenticated input, 409 for unsupported version or position, 429 for throttling and 503 when trust or storage cannot be verified. A rejected request cannot change last successful contact, acknowledgement or business state. Security counters and redacted denial logs are separate. No device onboarding endpoint, secrets in examples, live trust decision or hosted capability is implied.

The isolated POST accepts up to 1,024 bytes. Use `application/json`, a SHA-256 Content-Digest, key ID in the same format as the installation ID and an unpadded base64url nonce of 22–64 characters. Its separate tester-only `GET /api/v1/sync/status` shows practice source, outlet, credential state, last contact and unknown pending before first success, zero after. No device authentication on this view. Aurvenik’s Owner status reads its own adapter. A tester session grants no staff access. No customer record crosses ARK-01.

## Exchange contract

**Business profile · designed, inactive.** Keep the empty profile permanently empty. Enable each business operation only on a separately approved binding after both adapters pass the same fixtures. Nu’Ark serves all routes. The Aurvenik worker initiates all requests. A site notification is a confirmed fact for a local view. It never asks the till to issue a card, take payment or run arbitrary instructions.

### Types and delivery

- Exact UTF-8 JSON objects. All listed keys required. `?` after a type permits JSON null. Reject unknown, duplicate or missing fields. Every POST under `/api/v1/sync/` includes `version: 1`, `installationId` and `outletId` plus the request fields below. Every HTTP 200 includes `version: 1` plus the result fields. No-store. Scope IDs match `^[a-z][a-z0-9_-]{2,47}$`. Business references are opaque, case-sensitive strings matching `^[A-Za-z][A-Za-z0-9_-]{0,47}$`. Never derive them from public card data.
- `n` is a nonnegative safe JSON integer. Positions start at zero, changes and revisions at one. `time` is an ISO UTC instant with milliseconds and `Z`. Periods are half-open. `month` is `YYYY-MM` in Asia/Kolkata. Monetary values use integer paise, rates use basis points. `units` is a canonical signed decimal integer string, no plus, leading zero or negative zero. **50,000,000 units = 1 Crumb**. Preserve fractions. No floats, rounded balance writes or additional spend carry.
- Use RFC 9421 Ed25519 as in ARK-01, with `sig` covering the five ordered components above and `created`, `expires`, `nonce`, `keyid`, `alg` in that order. Sign the exact body digest and target. Enforce configured origin, trust and replay policy before reading or changing business state. Keep secrets, OTPs, raw proofs, credentials, contact details, occasion dates, free text and item names out of sync. No payloads or identifiers in model context or ordinary logs.
- Keep two durable streams per environment and outlet with one authorized writing installation at a time. Preserve positions and business keys through key rotation or controlled installation replacement. `limit` is 1–50, `after` excludes the supplied position, `next` is the last returned position or `after` if empty. `pending` counts unacknowledged commands including the page. Page reads are repeatable and never acknowledge work. Advance a checkpoint only across contiguous durable acknowledgements. Keep local sales independent of delivery.

### Operations

| POST suffix and gate | Request fields beyond scope | Result fields beyond version and effect |
| --- | --- | --- |
| `pull` · ARK-02 | `after, limit` from the saved command acknowledgement | `commands: Command[], next, pending` in increasing sequence. Replay a lost page from the same position. |
| `results` · ARK-02 | `requestId, sequence, revision, outcome, reason, recordedAt` echoing one command | `requestId, acknowledged` with the last contiguous command position. `applied` with `reason: null` confirms local adoption. `conflict` with `gap`, `collision` or `stale` records review and leaves the position open. No website identity changes. |
| `events` · ARK-04 onward | `event: Event`, one immutable commercial projection at a time | `eventId, acknowledged` with the last contiguous event position after atomic projection and deduplication. No second ledger or payment. |
| `compare` · ARK-06 | `closeRef, closeRevision, from, until, commandThrough, eventThrough, eventPublished, snapshotRef, after, limit` | `snapshotRef, complete, commandThrough, eventThrough, commandPublished, totals, rows, next, more`. First page uses null snapshot and zero offset. Pin all later pages to that immutable window, revision and positions. |
| `snapshot` · ARK-07 | `runId, personRef, revision` bound to the reviewed missing source revision | `runId, command` returns the original identity or family notification at that revision. Never substitute a newer revision. Missing history blocks repair. Re-send commercial events from Aurvenik’s own journal. |

`acknowledged`, counts, revisions, sequence, offsets and stream positions are `n`. `recordedAt`, `from` and `until` are `time`. `complete` and `more` are booleans. The initial null `snapshotRef` is the only nullable reference in the comparison request. All other references above use the business reference type. Full recovery pages through comparison evidence and repairs only explicit selections. Use a bounded page per attempt with a resumable cursor.

### Nu’Ark to Aurvenik

`Command` has `requestId, sequence, kind, revision, submittedAt, verifiedAt, effectiveAt, people`. The three UTC instants preserve submission, source confirmation and effect. `kind` is `identity` (including profile, card, consent, suspension, reinstatement and closure) or `family` (confirmed addition, release or change). `revision` identifies this source change, equal to its sequence. `people` is a nonempty list of changed persons applied atomically. Send all affected relationships and profile inputs together. Each person occurs once. A family notification carries the whole affected household, including a departing person and their new primary reference. Never apply part of a change.

| Person fields | Meaning |
| --- | --- |
| `personRef, previousRevision, status` | Stable identity, required prior source revision for this person (zero on first adoption), then `active`, `suspended`, `withdrawn` or `closed`. On adoption the person advances to this command’s revision. |
| `primaryRef, familyRevision, linkRef` | Primary person reference, confirmed relationship revision and nullable continuous link interval reference. Solo points to self. The primary has no link reference. A rejoin uses a new interval. Map the primary to its one local wallet. |
| `adultVerified, mobileVerified, termsRef, consentRef` | Two booleans and nullable opaque evidence references. Only confirmed, permitted adults may be active. Retain evidence at source. A revocation purges lookup data and invalidates quotes without removing statutory records. |
| `birthdayEligible, anniversaryEligible` | Confirmed permitted profile flags, both boolean. Derive qualifying linked adults from confirmed relationships. Marketing choices do not count. |
| `maskedCard` | Nullable, same masked format as the counter read. Required for active local verification including mobile lookup. Only for private comparison. Never index by the suffix. |
| `cardTag, mobileTag, validUntil` | Nullable exact-match tags and exclusive UTC limit for local use. Use separate domain-bound HMAC-SHA256 keys for card and verified mobile, provisioned privately per outlet and environment. Tag the canonical full input with its own key, encode as unpadded base64url. Treat tags as personal data. No raw identifiers. Null invalidates that method. No offline use without valid evidence. |

A private local adapter resolves the input tags and returns the masked card through the existing member review operation. Never pass tags to the practice directory. Replace old tags and the masked ending on change. Do not reuse the device key. Retiring an identity sends a minimal tombstone with status, prior revision and required relationship references, false flags and null evidence, masked card, tags and validity. Deliver any necessary family reassignment in that same change. A first import or refresh uses the same validated records. An unresolved dependency blocks the affected household. Preserve the registration on Nu’Ark even if the counter cannot adopt it. Restrict private indexes by purpose, retention, encryption and role. Refresh before validity expires with a new source revision. Rebuild only from confirmed source records after rotation.

**V1-01 illustrative page.** Synthetic tags represent protected index values, never credentials. The first pull uses the same request shape as the empty rehearsal with an approved business binding. A lost response repeats the same revision.

```json
{
  "version": 1, "commands": [{
    "requestId": "Change1", "sequence": 1, "kind": "identity", "revision": 1,
    "submittedAt": "2027-01-01T09:00:00.000Z", "verifiedAt": "2027-01-01T09:01:00.000Z",
    "effectiveAt": "2027-01-01T09:01:00.000Z",
    "people": [{
      "personRef": "Person1", "previousRevision": 0, "status": "active",
      "primaryRef": "Person1", "familyRevision": 1, "linkRef": null,
      "adultVerified": true, "mobileVerified": true, "termsRef": "Terms3", "consentRef": "Notice1",
      "birthdayEligible": false, "anniversaryEligible": false,
      "maskedCard": "NUARK-•••AB6",
      "cardTag": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "mobileTag": "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBA",
      "validUntil": "2027-01-01T10:00:00.000Z"
    }]
  }], "next": 1, "pending": 1
}
```

```json
{
  "version": 1, "installationId": "practice-01", "outletId": "outlet-01",
  "requestId": "Change1", "sequence": 1, "revision": 1,
  "outcome": "applied", "reason": null, "recordedAt": "2027-01-01T09:01:01.000Z"
}
```

Result after adoption · `{"version":1,"requestId":"Change1","acknowledged":1}`. The example times set no production limit. A repeat after expiry may confirm delivery but cannot restore eligibility.

### Aurvenik to Nu’Ark

`Event` has `eventId, sequence, kind, walletRef, previousRevision, revision, causeRef, at, primaryRef, familyRevision, policyRef, month, rateBps, bonusBps, remainingPaise, validUntil, posting`. Use opaque references for wallet, original primary person, cause and policy. `at` is the effective time. `validUntil` is the exclusive entitlement limit, nullable to withdraw the display. Require the preceding wallet projection revision, then advance by one. `familyRevision` identifies the source relationship at the decision. Rates and remaining allowance are `n`. Publish only from committed records. Entitlement rates use R02. For a correction, quote the original rate and bonus and use null validity. An old sale or correction may update history and balance but cannot refresh eligibility. Publish a new entitlement against the latest confirmed relationship for future use.

| Kind | Payload and guard |
| --- | --- |
| `entitlement` · ARK-04 | `posting` is null. Publish applicable R02 terms and remaining allowance for display only. Expired, disputed or superseded projections cannot authorize anything. Withdraw the view when the link changes. |
| `sale` · ARK-05 after OB-03E release | `causeRef` identifies the original settled sale. `posting` captures the original payment and award once. Pending fiscal evidence or an unposted reward stays pending locally. |
| `correction` · ARK-06 | `causeRef` is the authorized correction. Reference the same receipt, presenter, original beneficiary and original sale event. Use only the reversed allocations. A partial reversal cannot exceed the remaining award or allowance. |

`posting` has `receiptRef, originalEventRef, presenterRef, paidAt, eligibleNetPaise, discountPaise, upliftPaise, baseUnits, bonusUnits, balanceUnits, ledgerRevision`. Only `originalEventRef` is nullable, null for the original sale. `paidAt` remains the original payment time. Amounts are nonnegative magnitudes with direction given by kind. The three unit values use exact decimal strings, with signed base and bonus deltas and the resulting balance. Ledger revision increases once per posting. `month` and `remainingPaise` describe the allowance period at event time. The original sale retains its historic policy, rate and links. Never apply an old beneficiary’s entitlement to the new household. Restrict receipt history to the presenter. Never expose the primary’s private ledger to another holder.

**Comparison boundary.** Each side states its own last contiguous acknowledgements in `commandThrough` and `eventThrough` for the requested window. Aurvenik supplies `eventPublished` and Nu’Ark independently supplies `commandPublished`, the highest position committed by each source before the original cutoff, including undelivered work. Do not infer these positions from the recipient. If either source cannot establish its position, stop with incomplete evidence. The relevant published position is nullable only when unknown. If either side’s acknowledgements fall short of either corresponding source position, return `complete: false`. For example, with command 8 confirmed at the website and only 7 received at close, two matching reports through 7 still mean pending. After delivery request a fresh snapshot for the original close, retain the first result and compare every page before declaring a match.

**Comparison evidence.** `totals` contains `activePeople, activeCards, links, sales, corrections, discountPaise, upliftPaise, openingUnits, baseUnits, bonusUnits, closingUnits`. Counts are `n`, net paise totals are signed safe integers and unit totals use exact decimal strings. `rows` contains ordered evidence by stream then position. Each row has `stream` (`command` or `event`), `sequence, reference, revision, at, fact`. Use the command’s effective time or event time. `fact` is the stored commercial event or the confirmed identity change with masked card, tags and evidence references omitted. Include opening active records and the intervening changes as of the saved cutoff. Compare Nu’Ark’s stored commands and received commercial projections to Aurvenik’s adopted identities and original financial records. Never substitute the sender’s claimed totals. Missing history or an unreachable position means `complete: false` with unavailable totals null. Page offsets count rows. A missing or changed page invalidates the comparison. Keep snapshots restricted and retain through the approved reconciliation and review period.

### Atomicity, failures and upgrades

1. Commit the owner’s change with its outbox. On delivery, commit the deduplication record, local projection and queued acknowledgement together. Scope keys by environment, outlet, direction and immutable request or event ID. Also enforce one underlying effect per source revision or sale/correction reference. Retry a lost response with fresh authentication and identical logical content. Return the saved outcome and current contiguous acknowledgement. Acknowledgement of a site fact confirms adoption only.
2. Deny malformed input (400), authentication or replay (401), out-of-scope operation (403), unsupported version, position, changed payload or revision gap (409), throttling (429) and unavailable trust or storage (503). Business profile errors have the exact shape `{"version":1,"error":"conflict"}` with a fixed code per status in the same order, `invalid`, `unauthorized`, `forbidden`, `conflict`, `throttled` or `unavailable`. No personal data in errors. Retry timeouts, 429 and transient 503 with bounded backoff and the same business key. Pause on trust failure. Quarantine incompatible records and dependent updates. Neither a gap nor an unverified response advances a cursor.
3. A conflict report is separate from the immutable command. After audited repair of the missing predecessor, send `applied` for the same command and store both outcomes. Never downgrade an applied acknowledgement. Handle collisions through Owner review at source. Never skip a position, replay a payment or invent a balancing event. Keep pending records durable across restart, sign-out and Night Close.
4. Version the boundary independently of private stores and `ARK-R02/1` calculations. Run both adapters against identical positive and negative fixtures and the prior supported reader. Reject unrecognized shapes. An incompatible change requires a new version, migration and overlap until old queues drain. Rotate or disable a binding without resetting progress. Rollback restores the last compatible adapter, leaving original records intact.

## Shared examples for acceptance

Use fictional cases on the approved stage only. No V1 case below represents a completed joint test. The [operating rules](ark-continuity.md) set the financial interpretation and the [checklist](ark-launch.md#joint-acceptance-checklist) records each gate.

| Case | Expected result |
| --- | --- |
| V1-01 · Laptop off | A verified adult receives one website card. Counter delivery stays pending. Pull twice, lose a result and restart. Acknowledge one person and card without reissuing either or re-collecting consent. |
| V1-02 · Family | A pending invitation changes nothing. Confirm a link, share the primary allowance, then release and retire the old family card. Preserve person and historic beneficiary. Rejoining creates a new interval. Six months changes nothing. Test a ₹200 uplift cap, month rollover, policy expiry and two-adult bonus loss separately. |
| V1-03 · Paid sale | With 13%, no qualifying bonus, zero opening balance and full allowance, ₹1,000 eligible before tax saves ₹100 lifetime plus ₹30 uplift. ₹870 net earns 17.40 Crumbs. Retry, reprint and concurrent delivery leave one posting. A second distinct paid bill may earn separately. |
| V1-04 · Reversal | After release, fully reverse V1-03 in the same month. Restore 3,000 paise to the original allowance and reverse exactly 870,000,000 units once. Repeat with partial returns and a later month. Never reopen a past allowance or move earned history. |
| V1-05 · Failure | Reject wrong scope, expired or replayed signature, altered payload, stale confirmation, duplicate card, unknown version, missing position and stacking. A delayed snapshot cannot undo suspension or reversal. Walk-in checkout remains available. |
| V1-06 · Connected | For 100 eligible registrations at least 95 show a confirmed website card and counter availability within five seconds of durable verified acceptance. Count timeouts. Confirm addition and release on both sides within five seconds each. |
| V1-07 · Saved card | Offline, scan QR and Code 128 and separately enter full ID and verified mobile. Resolve one confirmed adult. Exercise both ID lengths. Reject retired cards, second cards, unknown applicants and stale or incomplete evidence. Recheck across the IST month boundary. |
| V1-08 · Website down | Complete V1-03 locally when authorized. Restart before delivery. Reconnect and recover the same sale and 17.40 Crumbs once. Repeat connected and measure website visibility within five seconds of payment. |
| V1-09 · Close | Disconnect, sign with comparison pending, then append the result at the original cutoff. Detect a website change still unknown to the till, equal totals with swapped beneficiaries and [a mismatch](ark-continuity.md#night-close). Keep the signed original. |
| V1-10 · Recovery | Race Sync now with automatic adoption. Later test authorized selective retry, one-person resync and a full review across restart. Deny stale or unauthorized runs, audit each outcome and show a second clean run with zero outstanding work. |

**V1-03 wire example.** Illustrative future sale, after an acknowledged entitlement and with no intervening posting. No real receipt or member.

```json
{
  "version": 1, "installationId": "practice-01", "outletId": "outlet-01",
  "event": {
    "eventId": "Event2", "sequence": 2, "kind": "sale", "walletRef": "Wallet1",
    "previousRevision": 1, "revision": 2, "causeRef": "Sale42",
    "at": "2027-02-02T09:30:00.000Z", "primaryRef": "Person1",
    "familyRevision": 3, "policyRef": "R02", "month": "2027-02",
    "rateBps": 1300, "bonusBps": 0, "remainingPaise": 17000,
    "validUntil": "2027-02-28T18:30:00.000Z",
    "posting": {
      "receiptRef": "Receipt42", "originalEventRef": null, "presenterRef": "Person2",
      "paidAt": "2027-02-02T09:30:00.000Z", "eligibleNetPaise": 87000,
      "discountPaise": 13000, "upliftPaise": 3000, "baseUnits": "870000000",
      "bonusUnits": "0", "balanceUnits": "870000000", "ledgerRevision": 1
    }
  }
}
```

HTTP 200 after durable receipt · `{"version":1,"eventId":"Event2","acknowledged":2}`.
