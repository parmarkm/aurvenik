# CLOSE-002 · Keep paid sales on their original trading day

**v0.1.45 · Development demo.** An administrator can change closing time without moving the open day's sales. Keep the POS running during the change. [Decision and upgrade limits](../../17-decisions/004-trading-cutoffs.md).

## Try it in a practice database

1. Before the first sale or submission, open **Workspaces → Night close → Close settings** and set the cutoff to 02:00 IST. Choose the second signer and **Save close settings**.
2. Sell two coffees at ₹120 each. Check ₹240 in **Sales**, **Dashboard** and **Night close**. With AI configured, compare “Tell me the total sales today”. Submit and sign from separate accounts.
3. In **Close settings**, change the cutoff to midnight. Alternatively ask “Set trading day cutoff to 00:00”. Verify the form and select **Save close settings**. Until saved, the request only edits the form. If saving fails, retry the same value.
4. Check the **Scheduled cutoff** date. The signed close, receipt count and ₹240 stay together. Check **Previous trading day** and **Open saved close** after rollover. A late payment within the original period must appear for [recount](late-sales.md).

The example below uses the simulated clock in the [desktop and phone tests](../../../tests/cutoff-change.spec.ts). The change is saved at 01:30 IST on 14 December, still inside the 13 December trading day.

| Trading day | Opens at | Ends just before | Result |
| --- | --- | --- | --- |
| 13 December | 13 Dec 02:00 | 14 Dec 02:00 | Both coffees stay on 13 December |
| 14 December | 14 Dec 02:00 | 15 Dec 00:00 | A 22-hour day bridges the change |
| 15 December | 15 Dec 00:00 | 16 Dec 00:00 | A midnight payment belongs here |

[Desktop settings](../../05-ux-design/counter/cutoff-desktop.png) · [Mobile settings](../../05-ux-design/counter/cutoff-mobile.png)

## Contract and evidence

The settings request keeps its two fields, `cutoff` and `secondSigner`. The server calculates dates and saves the change in a transaction. The closing view shows the pending date separately. Both reports and sign-off use the same inclusive start and exclusive end. The dashboard shows the time the current trading day ends. Payment, receipt printing, inventory adjustments and expiry rules are unchanged.

The [schedule tests](../../../server/store/cutoffSchedule.test.ts) cover both directions, duplicate saves, cancellation, two successive changes, a zero-sales submission, late payments and the exact boundary. A simulated model routes the sales question to the same read as the screen. The [upgrade tests](../../../server/store/cutoffUpgrade.test.ts) check earlier records and repeated initialisation.

```sh
pnpm exec vitest run server/store/cutoffSchedule.test.ts server/store/cutoffUpgrade.test.ts server/store/closingRecount.test.ts
pnpm build
pnpm exec playwright test tests/cutoff-change.spec.ts tests/late-sale.spec.ts tests/closing-prompts.spec.ts
```
