# CLOSE-001 · Reconcile a late sale

**Outcome in v0.1.41** — A second signer can approve only the reviewed submission when its expected cash and paid order count still match the sales for that trading day. A later sale keeps its own receipt and triggers a fresh count. Earlier counts and signatures remain available.

**Operating choice for the practice build** — Keep the POS available. A late payment calls for correction and a second signature. This lets a barista serve a customer while the owner is reviewing the close. Confirm the approach with the owner before live use.

## Practice with two sessions

Use a disposable database with a cashier and a different designated signer. Keep the same trading day for steps 1–5.

| Step | Screen or prompt | Expected result |
| --- | --- | --- |
| 1. Cashier sells a ₹120 coffee | Confirm cash. Open **Workspaces → Night close**. Enter ₹120 or ask “Set counted cash to ₹120”. Enter all physical counts. | **Submit for second sign-off** saves the cash and stock snapshot. |
| 2. Owner opens the submission | **Refresh** or “Sign night close” | The owner can review the saved count. The prompt cannot sign. |
| 3. Cashier takes another ₹120 before the owner approves | The owner attempts **Sign off close** on the older screen. | Approval stops. Refresh to see **Recount required**, ₹120 previously expected, ₹240 now expected and the additional receipt. |
| 4. Cashier recounts | Select **Refresh** or ask “Recount night close”. Re-enter the physical counts and cash. Try “Set counted cash to ₹240”. | The counts start blank. **Submit recount** records a separate submission against the exact earlier one. The original appears under **Earlier submissions**. |
| 5. Owner checks the replacement | Refresh, review the amounts and receipts, then choose **Sign off close**. | One current signature covers the revised ₹240 and two orders. A stale request cannot sign this replacement. |
| 6. Sell another coffee after signing | Leave the signed close open while the cashier confirms another ₹120. | The signed screen checks for changes and shows ₹360 with **Recount required**. The earlier signature stays attached to ₹240. Repeat the review with a fresh count. |

The current and previous trading periods and **Open saved close** use the same check. Refreshing a submitted close or asking for a recount keeps the submitted date even if the cutoff passes while the screen is open. Select **Current trading day** to switch to the new period. When investigating a past day, use its saved date. Sales use its original cutoff. Physical stock represents the time of the new count. Review the saved counts before submitting a correction for an older day.

## Contract and boundaries

- **Read** — [Closing review](../../../server/store/closingReview.ts) compares committed sales with the saved order count and cash in integer paise. An exact match keeps the submitted snapshot. A difference supplies a new preview, stock requirements and late receipt numbers, amounts and times. The report uses the app's append-only receipt order, including two receipts at the same clock instant.
- **Submit** — [The store](../../../server/store/closing.ts) must receive the prior submission ID, a fresh command ID, the reviewed version, counted cash and complete physical counts. The current configured second signer must be distinct from the person submitting. A changed preview requires review again. A transaction appends the old record to [history](../../../server/store/closingHistory.ts) and saves the replacement. The only automatic database addition is the history table. Existing closes are checked when opened.
- **Sign** — The server requires the trading day and exact submission ID. A missing ID requires reloading a pre-upgrade tab. It checks the designated account and re-reads sales inside the signature transaction. A superseded unsigned submission cannot be signed. A retry of an already completed signature returns that signed record, even after a later recount.
- **Repeat** — The same submission ID, actor and inputs return the stored count without duplicating history. Reusing it for a changed count fails. Neither a recount nor a signature issues a payment, prints a receipt or adjusts physical inventory.
- **Updates** — On a signed close the app listens for server changes, checks on focus or reconnect and periodically refreshes. During a draft or while reviewing an unsigned submission, use **Refresh**. The server check still applies if live updates fail. A closed screen cannot notify anyone.
- **Scope** — The correction covers committed cash sales only. Stock differences, changes to trading-day rules across reports, non-cash settlements, refunds and external notifications have separate requirements. A count can record an actual physical difference from expectations.

## Verification and stopping point

Run from the repository root after installing dependencies.

```sh
pnpm build
pnpm exec vitest run server/store/closing.test.ts server/store/closingRecount.test.ts server/store/staffDirectory.test.ts shared/closingPrompt.test.ts --maxWorkers=2
pnpm exec playwright test tests/late-sale.spec.ts tests/closing-prompts.spec.ts tests/night-close.spec.ts tests/practice-day.spec.ts --workers=2
```

Stop when the [store tests](../../../server/store/closingRecount.test.ts) and [two-session trial](../../../tests/late-sale.spec.ts) demonstrate a refused stale signature, separate approved correction, visible earlier counts, fresh stock quantities, no duplicate effects on retry and detection of a sale after signature. Also verify the [original cash demo](../../../tests/checkout.spec.ts).
