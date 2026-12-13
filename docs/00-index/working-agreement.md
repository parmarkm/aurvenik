# How we document, build and roll out Aurvenik

**Version 1.1 · Screen and AI workflows · 13 December 2026**

**One working application, one visible improvement at a time.** Start with a counter sale shared by restaurants, bakeries and cafés. Keep that sale working as we add features for up to three users. The owner can try each version and decide what matters next.

The owner asked for the [brief and runnable v0.1 checkout](../10-modules/18-pos/v0.1-counter-sale.md). Going live is a separate decision.

## 1. Write only what the next change needs

Start with three short references. Reuse the [product plan](../PLAN.md) for the **product vision**, confirm the [architecture baseline](../TECHNOLOGY-ARCHITECTURE.md), and write the **v0.1 brief** with the demonstration, expected results and exclusions. Start building as soon as those checks are clear.

| When | What to maintain | Where it belongs under `docs/` |
| --- | --- | --- |
| Selecting a workflow | One row per capability with its source, verification status, Aurvenik priority and evidence of coverage | `02-research/` |
| Preparing a feature | One brief pairing the screen steps with a real prompt, shared operation, expected result, permissions, confirmation and failure cases | Owning feature in `10-modules/` |
| Preparing a coding task | One testable behavior, allowed edits, exclusions, retry behavior, test and stopping point | In the brief, or `16-tasks/` for a separate handoff |
| Changing a shared rule | The decision, why it changed and affected interfaces | `17-decisions/` |
| Finishing an iteration | Runnable version, launch instructions, test results, limitations and next task | One current entry in `18-progress/` |

The developer updates the relevant entries alongside the change and links to the original rule or test. Research Petpooja and comparable products one workflow at a time. Keep unverified capabilities visible and continue building while evidence is pending.

### Every new business action needs a screen path and an AI path

For each action, start with the same starting state and specify the outcome a user should see through either path. A cashier can start by typing and finish by tapping, or the reverse, without re-entering the order.

- Both paths call the same business operation with the same validation, prices, permissions and retry rules. The assistant interprets the request. Aurvenik resolves the records and calculates the result.
- Reads show the application's figures. For changes, preview the proposed result and ask for confirmation. A prompt cannot bypass a required human step such as confirming cash received.
- Before marking a feature complete, compare both paths, demonstrate a switch between them and verify that manual work continues if AI fails. Record any remaining gap with the feature.

See the [decision](../17-decisions/001-screen-and-ai.md) and [proposed order-taking example](../10-modules/18-pos/ai-order-draft.md).

## 2. Keep the application runnable

1. **Choose one outcome.** The owner sets priorities. The developer proposes the smallest demonstration that proves the outcome and records assumptions that affect business results.
2. **Build it through the application.** Connect the screen, business operation and storage needed for that outcome. Introduce shared infrastructure when a working feature needs it. Follow the [single-responsibility rules](../../AGENTS.md) for every task. Keep unfinished behavior disabled.
3. **Verify both paths.** Exercise the manual flow with the model unavailable. For supported prompts, verify the LAN model reaches the same authorized operation and produces the expected result. The model never supplies executable SQL. External providers are optional and require permission for the data sent.
4. **Demonstrate and record.** Run the new checks and the original counter sale. If either fails, keep the previous working build available and fix the regression. On success, identify the working Git revision, report untested integrations and show the owner how to repeat the demo.
5. **Use the feedback.** Record issues as small tasks. Prioritize data loss, incorrect amounts and blocked service ahead of new capabilities. Routine implementation choices stay with the developer.

## 3. Use one demonstration to judge progress

Once prerequisites are installed, one command must start the local app with isolated sample data. Begin with no sales for today. Repeat these checks for each candidate build.

| Check | Expected result |
| --- | --- |
| Add two coffees at ₹120 each and a loaf at ₹60. Correct the coffee quantity to one and record cash. | One receipt preview for ₹180. Today's total increases by ₹180. |
| Retry that checkout after a lost response, then restart the application. | The same sale and receipt survive. The increase is still ₹180. |
| Deliberately sell the same items again. | A second sale is recorded. The total increase is ₹360. |
| Ask for today's sales with a LAN model connected. | The assistant and screen agree on the stored total. With the model offline, the cashier can keep selling. |

**v0.1** must pass the first three checks and expose the same read-only sales operation to the screen and assistant. Try the fourth check when a LAN model is available. Record it as untested otherwise. The demo needs no physical printer or cloud account.

**v0.2** must also pass the fourth check against a real LAN model. Keep the most recent working build available while verifying it.

## 4. Roll out in stages

| Stage | Evidence before advancing |
| --- | --- |
| Development demo | Run the checks for the version on sample data. Show the owner the result and known limitations. |
| Practice shift | Keep the existing process authoritative. Use isolated data and never charge customers twice. Test up to three simultaneous users, internet loss, corrections and required devices. Compare order counts, payments and closing totals. |
| Switch to live use | Resolve discrepancies. Verify applicable taxes, receipts, permissions and payment handling. Rehearse backup restoration and fallback. The owner chooses when to switch after reviewing the evidence. |

For each live update, record the working version, take a backup and check migration compatibility. Recheck a sale and reconcile totals after updating.

**If a sale is lost, duplicated or mispriced**, pause affected writes, preserve records and switch to the previous operating procedure. Reconcile transactions since the last verified total before resuming. Only roll back software against a compatible database. Never overwrite newer sales with an older backup. A printer failure calls for checking the existing job and reprinting if needed, never repeating checkout.
