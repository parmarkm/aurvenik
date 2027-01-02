# Aurvenik development plan

**Start with [current status](18-progress/current-status.md).** It identifies the runnable version, the one next task and open field checks. The [working agreement](00-index/working-agreement.md) governs development and rollout.

| To answer | Use |
| --- | --- |
| What comes first in P10? | [Nu’Ark and Aurvenik integration](15-roadmap/ordering-and-billing.md#delivery-order) · [Ownership](11-integrations/ark-continuity.md#ownership) · [Exchange contract](11-integrations/ark-sync-v1.md#exchange-contract) · [Joint acceptance checklist](11-integrations/ark-launch.md#joint-acceptance-checklist) |
| Which returns can staff practise? | [Completed non-member retail sale refunds and returns](15-roadmap/ordering-and-billing.md#ob-03g--completed-sale-refunds-and-returns) |
| What is the latest ordering workflow? | [Kitchen preparation and handoff](15-roadmap/ordering-and-billing.md#ob-02f--kitchen-preparation-and-handoff) |
| What can staff practise now? | [Record pre-order collection once](15-roadmap/ordering-and-billing.md#ob-02e--record-pickup-once) · OB-03E remains on hold |
| Which billing outcomes still need approval? | [Member earnings, receipts, corrections and reconciliation](15-roadmap/ordering-and-billing.md#billing-and-membership-at-the-counter) |
| How will the counter serve members during an outage? | [Digital cards, discounts, rewards and Night Close](11-integrations/ark-continuity.md) · [Owner recovery](11-integrations/ark-counter.md#owner-recovery-controls) |
| How will membership SMS differ from counter OTP? | [SMS-01 Owner diagnostics](16-tasks/foundation/SMS-01.md) · [Shared delivery controls](11-integrations/sms-01-contract.md) · [P07 counter OTP](16-tasks/foundation/P07-OTP.md) |
| What was working before accounting development? | [v0.1.59 implementation review and gaps](18-progress/v0.1.59-baseline.md) |
| Which business rules must survive? | [Questionnaire](00-index/nuark-questionnaire.md), [operating decisions](00-index/nuark-operational-decisions.md) and [company and accounting decisions](17-decisions/010-native-accounting.md) |
| What does the Owner record before opening the books? | [P01-A company profile](10-modules/01-master-data/profile.md) |
| How do we practise company accounting? | [Books](10-modules/30-finance/books.md) · [P02 release briefs](16-tasks/foundation/P02.md) |
| How do we issue, correct or reprint a sale and see what is due? | [Sales and billing](10-modules/30-finance/billing.md) · [P08 evidence](18-progress/p08-evidence.md) · [Automatic POS billing](18-progress/p08a-evidence.md) |
| How do we take and apply an advance? | [Pre-order advances](10-modules/30-finance/preorder-advances.md) |
| How do we reconcile the drawer? | [Counter payments](10-modules/30-finance/counter-payments.md) · [Collections by payment method](10-modules/32-shifts/collections.md) · [P09 scope](16-tasks/foundation/P09.md) |
| What protects a customer and who handles a request to erase their profile? | [Privacy procedure and live-use gates](10-modules/26-customers/privacy.md) |
| How does a cashier record a consenting customer and find their paid orders? | [Customers at the counter](10-modules/26-customers/customers.md) |
| What depends on what? | [Phases P01–P15 and the first five tasks](15-roadmap/development.md) |
| How do we implement one change and prove it? | [Architecture](TECHNOLOGY-ARCHITECTURE.md), [coding rules](../AGENTS.md) and [release checklist](13-testing/release-checklist.md) |

Aurvenik will run one food business with two or three people. A cashier should be able to correct an order during a rush, a baker should be able to label a batch, and the owner should be able to reconcile sales. All three should see the same records over the local network.

**Build one feature at a time. Give the coding assistant one independently testable behavior at a time.** Each new business action needs equivalent [screen and AI workflows](00-index/working-agreement.md) that share the same operation and leave the same result.

See the [Nu’Ark operational decisions](00-index/nuark-operational-decisions.md) for the agreed workflows and longer-term AI requirements.

## What success looks like

- **Service continues without internet.** The local server, network and printers stay available. If the server becomes unreachable, show which actions are unconfirmed. Recover their status before offering a retry.
- **AI shares the same operations from the start.** Verify the LAN query when the model is available. Staff can continue through the same screens if the model is unavailable.
- **Measure usability during a shift.** Compare an order, correction and product sales lookup against the previous Aurvenik release on the same hardware. Record taps or keystrokes, errors and recovery steps. Aim for faster completion with no increase in errors.
- **A retry never creates another sale, stock movement or recipe revision.** An intentional second order must still work.

## Build sequence

Keep the [original checkout](10-modules/18-pos/v0.1-counter-sale.md) running throughout. POS remains the primary workspace for counter staff. Place administrative work under the existing workspaces and settings. Reuse the shared design on desktop and mobile.

**2 January 2027 · P10.** Complete the Nu’Ark integration before unrelated development. Step 1 updates the existing documents in both repositories only. Next, compare a consenting adult’s actual card on the Mac in read-only mode and stop before payment. **OB-03E remains on hold** until the Owner records the result and explicitly releases it. Follow the [delivery order](15-roadmap/ordering-and-billing.md#delivery-order) for the separately approved integration checks.

Keep the [existing phase dependencies](15-roadmap/development.md). The company and site records, balanced books, dated tax rules and staff permissions support sales and settlement. Zomato, Swiggy, broader finance and costing stay queued.

## Recipe task breakdown

This is a worked example of task size. Use the [current handoff](18-progress/current-status.md) to choose work.

> Change the egg in the pineapple cake recipe from 250 g to 300 g.

The [recipe editor](10-modules/06-recipes/counter-recipes.md) starts with [one quantity update](tasks/REC-001.md). Each row is a separate coding task with its own stopping point.

| Task | Single behavior | Proof |
| --- | --- | --- |
| REC-001 | Set the mass of a selected ingredient in memory | Applying 300 g twice leaves 300 g. The original line still holds 250 g. |
| REC-002 | Resolve a recipe from the catalog | Two cake sizes return a choice. Neither is silently selected. |
| REC-003 | Resolve the ingredient within that recipe | A missing egg line produces a clear error. |
| REC-004 | Check the expected existing mass | A current value of 275 g conflicts with the requested starting value of 250 g. |
| REC-005 | Render a change preview | The editor shows the cake variant, egg and 250 g → 300 g. |
| REC-006 | Record approval for a specific proposal | Approval cannot be applied to a different quantity or version. |
| REC-007 | Commit one approved revision | Lost responses and concurrent retries create one revision. A competing edit prevents a stale overwrite. |
| REC-008 | Interpret a LAN prompt as a proposed edit | The model supplies 250 g as the expected value and 300 g as the target. It cannot save the record. |

Test the assembled workflow through the manual editor and the LAN assistant on identical sample data. Both must reach the same business operation and produce the same revision.

The later examples exercise different risks. “Today's sales by product” tests the definition of a business day and the handling of refunds. “Prepare ten bread packets” tests the boundary between planning production, recording completion and printing labels.

## Decisions and field checks

Preserve [three active accounts including the Owner](00-index/staff-accounts.md), [configurable trading cutoffs](17-decisions/004-trading-cutoffs.md) and the [configured API default model](07-ai/02-providers/api-configuration.md). Test actual devices, LAN performance and shift recovery before rollout. The [accounting decision](17-decisions/010-native-accounting.md) lists the facts needed before real financial use.
