# P07 · Optional verification settings

**21 December 2026.** The Owner requested an optional OTP switch with gateway setup and role-based access after [P07](P07.md) v0.1.93. [F05 and F07](../../17-decisions/010-native-accounting.md), [staff authority](../../17-decisions/015-employees-and-access.md), the [module rules](../../17-decisions/013-module-boundaries.md) and [release checks](../../13-testing/release-checklist.md) apply. Stop at this customer follow-up. No P08 work or live delivery.

## Outcome and boundaries

An Owner can enable, configure and disable customer verification in **Workspaces → Settings → OTP**. Currently delivery is fixed at server startup and the general settings read serves all signed-in roles. Move privileged reads behind the existing admin permission. Give ordinary screens only the operational preferences they need. Keep gateway configuration out of that response, receipt snapshots, prompt context and audit messages.

| Case | Entry and operation | Acceptance |
| --- | --- | --- |
| OTP-01 | Owner · Settings → OTP or “Open OTP settings” | Off on a fresh installation. Existing valid environment configuration works until the first saved override. Only the Owner can inspect or modify settings. Reject unauthorized direct requests and private prompts. Switching accounts clears drafts. |
| OTP-02 | Owner · switch on or “Enable customer OTP” | Require a valid HTTPS gateway URL and bearer token. Show the proposed state. Saving needs explicit approval. Never send a test message on save. Reject malformed, credential-bearing or unsafe URLs. Never echo a key. |
| OTP-03 | Owner · edit or “Configure OTP gateway” | A new endpoint requires a fresh token. Allow replacing the token. Keep credentials outside business records in private server storage. Use revision checks and actor-bound operation IDs. Test stale edits, collisions, retry, restart, failed saves and redacted audit. |
| OTP-04 | Owner · switch off or “Disable customer OTP” | Disabling clears the saved configuration, overrides legacy startup settings and invalidates pending challenges without a restart. Re-enabling requires fresh credentials. Preserve earlier proof and customer choices. Never block walk-in sales. |
| OTP-05 | Owner, Café or Barista · Verify phone or “Verify customer phone” | Show availability only. With service off, prevent sending and verification. When enabled, retain per-send permission and a human-entered code. Exercise delivery with a synthetic adapter. Recheck current authority and isolate pending codes across configuration changes. |

The private gateway settings contract is separate from ordinary preferences. Settings prompts only open a local form or prepare a change. Reject pasted secrets and mixed instructions before any model call. Never send a real OTP during this work. Keep gateway approval, consent practices and live rollout with the Owner. Record results in the [P07 evidence](../../18-progress/p07-evidence.md).
