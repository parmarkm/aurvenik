# P07 · Customer verification record

## Before coding · 21 December 2026

Checked [current status](current-status.md), [roadmap](../15-roadmap/development.md), [working agreement](../00-index/working-agreement.md) and the [P07 brief](../16-tasks/foundation/P07.md) against GitHub main at v0.1.91 (`92f026e`). The GST check has an optional customer field. The cart, cash checkout, holds and daily receipts have no customer association. These records cannot establish identity or consent. Keep historical sales anonymous. P07 adds a private registry and opt-in links for new paid sales.

CUS-01 through CUS-09 are pending. The documentation-only revision changes no software, stock, provider configuration or app version. Review the updated links, anchors, scope and whitespace before publication. No external contact is authorized.

## v0.1.92 · Independent rules

| Cases | Verified in isolation |
| --- | --- |
| CUS-01 to CUS-04 | Profile parsing, phone normalization, optional billing and occasion fields, purpose-specific choices, revision checks and invalidation on number changes. |
| CUS-05 | Phone proof is bound to a challenge. The delivery adapter defaults to disabled. Exercised it with simulated transport only. |
| CUS-06 to CUS-09 | Existing counter unchanged. Customer storage, authenticated interaction, local commands and sale links await the next release. |

Tested the isolated release tree with `pnpm exec vitest run shared/customers server/customerOtp` (15 passing), `pnpm build`, `pnpm lint` and Playwright checkout and company-counter (5 passing). Existing size warnings remain. `AURVENIK_BASE_SHA=4a05c39 pnpm check:drift` passed, including 783 action checks, zero runtime cycles and compatibility against both pinned baselines and the preceding revision.
