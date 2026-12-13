# Aurvenik development plan

**Product vision · First iteration** — [v0.1 counter sale](10-modules/18-pos/v0.1-counter-sale.md). The [working agreement](00-index/working-agreement.md) defines demonstration checks and rollout criteria.

Aurvenik will run one food business with two or three people. A cashier should be able to correct an order during a rush, a baker should be able to label a batch, and the owner should be able to reconcile sales. All three should see the same records over the local network.

**Build one feature at a time. Give the coding assistant one independently testable behavior at a time.** Each new business action needs equivalent [screen and AI workflows](00-index/working-agreement.md) that share the same operation and leave the same result.

See the [Nu’Ark operational decisions](00-index/nuark-operational-decisions.md) for the agreed workflows and longer-term AI requirements.

## What success looks like

- **Service continues without internet.** The local server, network and printers stay available. If the server becomes unreachable, show which actions are unconfirmed. Recover their status before offering a retry.
- **AI shares the same operations from the start.** Verify the LAN query when the model is available. Staff can continue through the same screens if the model is unavailable.
- **Measure usability during a shift.** Time the same order, correction and product sales lookup in Petpooja and Aurvenik on comparable hardware. Record taps or keystrokes, errors and recovery steps. Aim for faster completion with no increase in errors.
- **A retry never creates another sale, stock movement or recipe revision.** An intentional second order must still work.

## Build sequence

Begin with the counter sale and sales lookup in the [working agreement](00-index/working-agreement.md). Research and test subsequent workflows as they enter development. Add features one at a time to the running application. Use each demonstration to prioritize the next improvement.

## Recipe task breakdown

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

## Decisions still open

Use three concurrent people as the working ceiling. Confirm how staff share devices, the trading-day cutoff and sales definitions during the shift walkthrough. Select the local model and hardware drivers after testing the available machines and peripherals.

See [technology and integration decisions](TECHNOLOGY-ARCHITECTURE.md) and [the coding rules and task template](../AGENTS.md).
