# P04 · Practice verification

[Decision](../17-decisions/015-employees-and-access.md) · [Eight acceptance examples](../16-tasks/foundation/P04.md)

## Starting review

Compared `d7f6189` with F06, F07 and the operating decisions. Named roles, three active logins, switching, account revision checks and denials exist. Missing capabilities include a separate employee register, operating site assignments and scoped Executive Chef shortage approval. Initial EMP-001 through EMP-008 pending. Reviewed the roadmap, owning workflows, architecture, links and whitespace. The documentation change leaves v0.1.83 runnable without behaviour changes.

## v0.1.84 · Employee assignment policy

| ID | Implementation | Result |
| --- | --- | --- |
| EMP-001 | [Assignment rules](../../shared/workforce/change.ts) and [role ceiling](../../shared/workforce/authority.ts) · [fixed examples](../../shared/workforce/authority.test.ts) | All 23 tests passed. Seven role ceilings, inactive users, invalid duties, stable links, separate or shared sites, stale revisions, archive and restoration. No payroll grant. |

Ran the isolated staged code with Node 24 and pnpm 11.25.0. The first checks found a duplicate export, a narrow UUID type in the test and a compatibility failure on the transitive generic action contract. Removed the duplicate, used the mapping type in the test and kept the session extension in the shared staff adapter. Preserved the core modules and compatibility checker. `pnpm check:drift` passed against P02, v0.1.79 and `b9087c3`. `pnpm lint` and `pnpm build` passed with the existing test size and bundle warnings. Seven Chromium checks passed in checkout, company counter and staff switch, including retry, restart and a separate second sale. No new storage, screen or prompt in this increment.
