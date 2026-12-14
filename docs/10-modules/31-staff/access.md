# STAFF-001 · Manage access during a shift

**Outcome.** An owner creates the first administrator in the local app, assigns staff roles and can withdraw access. [Screen steps and prompts](../../00-index/staff-accounts.md) share the same account form. The local demo is available only on loopback before setup. Keep the account password outside prompts.

**Contract.** The staff module defines five roles for up to three active people. Fastify authenticates the actor, enforces role checks before sensitive reads or writes and validates a directory revision and operation ID. A single PGlite transaction stores the credential verifier, role and audit event. Active counter accounts feed closing preferences. A pending signer is protected. Passwords never appear in the roster, audit result or printed records.

**Repetition and scope.** Repeating an authorized operation returns the saved directory without revoking a newer session. Reusing an ID with different input and editing a stale roster both fail. A new access change ends the affected person's existing sessions. The first admin and an admin resetting their own password must sign back in. External identity providers and remote recovery are outside this workflow.

**Evidence and stop.** Run `pnpm test server/directory.test.ts server/store/staffDirectory.test.ts server/staff.test.ts` and `pnpm test:e2e tests/directory.spec.ts tests/counter-shift.spec.ts`. Stop when separate accounts work after review, retries are safe, a demoted account must sign back in, and unauthorized sales and staff requests fail from the UI and API.
