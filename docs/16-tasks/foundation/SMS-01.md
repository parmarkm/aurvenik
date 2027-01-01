# SMS-01 · Check Nu’Ark SMS delivery from Aurvenik

30 December 2026 · [P10](P10.md) · **Owner review only. All checks pending.** [Current handoff](../../18-progress/current-status.md) · [Shared contract](../../11-integrations/sms-01-contract.md) · [AI coverage](../../07-ai/operation-coverage.md#sms-01--proposed-owner-reads)

**Outcome.** The Owner can tell whether Nu’Ark has recent SMS service evidence and what happened to one existing delivery attempt without exposing a phone number, sending a message or approving an identity.

**Order of work.** [OB-02B](OB-02B.md) remains the next local brief for review. The website has its own ARK-01 empty pull and status brief. Neither has implementation approval. Finish OB-02, OB-03 and the authenticated local [ARK-01 rehearsal](../../11-integrations/ark-counter.md) before connecting SMS diagnostics. Verify the corresponding website reads and the Owner authorization contract first. Obtain separate approval for this work. Complete the health read and its checks before starting the delivery lookup. Preserve the [existing release gates](../../17-decisions/017-ark-counter.md).

## Existing customer verification stays separate

At `f2bc31a`, v0.1.105, [P07-OTP](P07-OTP.md) provides optional counter verification under **Settings → OTP**. The [local gateway](../../../server/customerOtp/delivery.ts) posts its own code with bearer authentication and expects an explicit acknowledgement. Its [runtime](../../../server/otpSettings/runtime.ts) and [settings port](../../../server/ports/otpSettings.ts) do not expose Nu’Ark membership delivery status.

Keep P07 permissions, gateway, token storage, prompts, enrolled proofs and existing callers unchanged. Never enter a StartMessaging key in P07. Do not translate a counter proof into a membership proof, migrate settings, send through both services or switch providers on failure. Nu’Ark owns the membership challenge, verification, provider credentials and delivery tracking. An SMS delivery report cannot verify a member or authorize a benefit.

## One review on screen and through AI

Open **Administration → Integration → Nu’Ark → SMS** as an active [Owner](../../../modules/staff/index.ts) with the `admin` permission at the mapped outlet. Only the Aurvenik server calls the Nu’Ark private API over outbound HTTPS.

| Screen and local prompt | Proposed operation | Evidence presented |
| --- | --- | --- |
| **Service status** · “Show Nu’Ark SMS health” | `readSmsHealth` → `POST /api/v1/sms/health` | Show the locally selected environment alongside the returned mode, service state, observation time and safe next step. Distinguish simulation, disabled delivery and unavailable evidence. |
| **Delivery status** · “Check Nu’Ark SMS delivery” | `readSmsDelivery` → `POST /api/v1/sms/delivery` | Select or enter one opaque Nu’Ark attempt reference in the private form. Display the recorded disposition and observation time for that attempt. An accepted send can still be awaiting delivery. |

Use the same typed reads, role checks and results for both paths. Handle these intents locally even with the model off. With no selection, open the exact reference field and wait. Reject mixed requests, private inputs and requests to send, resend, enable or verify before model dispatch. Keep delivery references, raw provider responses, credentials and personal details out of prompts, model context and general logs. Preserve the [existing OTP commands](../../../shared/actions/otp.ts).

## Contract and failure handling

- The integration module owns the two reads behind a narrow port. Inject the device transport, clock and test adapter. Bind the operator, deployment, installation and outlet to authenticated server context. Nu’Ark must verify device identity **and** delegated Owner scope for the requested outlet and record. A device credential alone confers no diagnostic permission. If delegated access cannot be proved, deny the read. ARK-01 and the membership sync cursor remain unchanged.
- Validate the versioned response against the shared contract. Health returns `version`, `mode`, `state`, `observedAt` and `reason`. Delivery returns `version`, `deliveryRef`, `status`, `observedAt` and `reason`. Match the selected reference and render only recognized states and safe reasons. Reject malformed or mismatched replies. Both reads use existing evidence without polling the provider.
- Recheck access on every read and before display. Refuse cross-outlet or unavailable references without disclosing whether they exist. Clear the view on logout, revocation or context switch. Ignore cancelled, late or superseded replies. No search by phone or member is available through this interface.
- On timeout or interruption show **Unavailable**. An already displayed result may remain as dated history only in the same authorized session and scope. With no prior evidence show **Unknown**. Never infer delivery from a successful connection. A retry reads the same record using fresh transport authentication. No retry can issue an OTP, advance a queue, replay checkout or update a wallet.
- Restrict edits to the new integration read port and adapter, server authorization and composition, Owner view, local action registration, tests, guides and evidence. Keep business data with its owner. No new billing dependency, direct provider call, inbound POS connection, shared database, credential management or change to registration, redemption or [offline service](../../11-integrations/ark-continuity.md).

## Acceptance after approval

| ID | Required observation |
| --- | --- |
| SMS-01-A01 | Compare screen and prompt health results from the same fixture. Exercise DISABLED, SIMULATED, READY, DEGRADED and UNKNOWN with source and timestamp. Repeat with AI unavailable. No provider traffic. |
| SMS-01-A02 | Hide both operations from every non-Owner role. Exercise direct request denial, missing delegated authority, wrong outlet, revoked device and session changes during a read. Neither cached nor late data leaks. |
| SMS-01-A03 | Open the delivery form both ways. Switch between screen and prompt, cancel, select a fictional reference and distinguish SIMULATED, PENDING, ACCEPTED, DELIVERED, FAILED and UNKNOWN. Missing or inaccessible records reveal no identity. Verify keyboard, desktop and mobile access. |
| SMS-01-A04 | Interrupt the response, retry concurrently, restart and refresh. A later observation supersedes earlier evidence. No code, send, verification, queue movement, sale or credit results. Inspect redacted diagnostics and confirm private input never reaches a model. |
| SMS-01-A05 | Replace the fixture adapter through the public port with the approved private Nu’Ark reads. Compare both results and authorization failures. Preserve P07 on/off, counter verification and ordinary checkout with SMS unavailable. Record connected evidence separately. A fixture alone cannot pass this check. |

## Evidence and stop

After approval add focused tests at the proposed paths below. Use synthetic records and a test transport with real delivery disabled. Run from the repository root on a clean practice copy. Substitute the reviewed pre-change Git revision for `REVIEWED_SHA`.

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run tests/sms-diagnostics.test.ts server/customerOtp server/otpSettings server/store/otpSettings modules/operations/otp.test.ts modules/operations/customers.test.ts server/assistant/promptAccess.test.ts server/staff-policy.test.ts server/ports.test.ts --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright test --workers=1 --timeout=90000 tests/sms-diagnostics.spec.ts tests/otp-settings.spec.ts tests/customer-otp.spec.ts tests/settings-access.spec.ts tests/customer-checkout.spec.ts tests/checkout.spec.ts
pnpm docs:actions
pnpm lint
pnpm build
AURVENIK_BASE_SHA=REVIEWED_SHA pnpm check:drift
```

Follow [module checks](../../13-testing/module-checks.md) and the [release checklist](../../13-testing/release-checklist.md), including the ₹180 sale, retry, restart and distinct second sale reaching ₹360. On a mismatch disable the new reads and preserve the previous customer workflow. Record both Git revisions, permissions, test inputs, observed results and open checks for each ID. Update the handoff, version and verified guide only with implementation evidence. Commit and verify the GitHub revision. Stop for review without live SMS or deployment.
