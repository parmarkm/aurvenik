# CLOSE-002 · Keep missing stock off sale

**Outcome in v0.1.42** — When a submitted count is short, the missing quantity at that location stays unavailable until an admin records a decision.

**Access in v0.1.59** — Only the Owner role can confirm a shortage decision. The Executive Chef can review waste. The [agreed shortage permission](../../00-index/nuark-operational-decisions.md) was recorded for [P04](../../15-roadmap/development.md).

**Access from v0.1.85** — The Owner can also [authorize an Executive Chef](../../00-index/employees.md) separately for each position. Open **Workspaces → Stock shortages** as the assigned chef, or ask “Review shortage 12” with a real number. Only reports from assigned positions appear. An unavailable number and an out-of-scope report give the same response. Cash totals, sign-off and settings stay in Night close.

## Try the same batch with two accounts

Use [practice accounts](../../00-index/staff-accounts.md), a cashier and a separate admin. Designate the admin as the second signer. Produce 10 loaves, send and receive 7, and sell 5 for ₹300. Leave the remaining units untouched. For this exercise, skip the waste report in the usual practice shift.

| Step | Screen or prompt | What to check |
| --- | --- | --- |
| 1. Cashier counts | **Workspaces → Night close**. Enter ₹300, 3 in the bakery and 1 at the outlet. Try “Set outlet count for batch 1 to 1”. | The outlet expected 2. The draft shows **Short 1**. Count everything physically present, including reserved, expired and damaged goods awaiting disposal. |
| 2. Cashier submits | **Submit for second sign-off** | POS immediately offers 1 at the outlet and shows 3 more in the bakery. Scanning the outlet batch twice cannot reserve 2. The dashboard flags the shortage. |
| 3. Admin checks | **Night close → Stock shortages** or “Show stock shortages” | Check the report number, location, original count, cashier and time. The list covers all days. Signing the count leaves the hold in place. |
| 4a. A loaf is located | **Mark found** or “Mark shortage #1 as found” | Enter a reason and confirm. With no other restrictions the outlet has 2 again. With several missing units, enter the quantity actually located. A linked report keeps the rest on hold. |
| 4b. A second count confirms a loss | **Confirm missing** or “Confirm shortage #1 as missing” | Enter a reason and confirm the loss. The next count expects 1 at the outlet. **10 produced = 5 sold + 3 bakery + 1 outlet + 1 missing.** Waste remains zero. |
| 5. Check the record | **Resolved shortages** and **Open saved close** | The reviewer, time and reason are recorded. The original count and any signature remain unchanged. |

Choose one outcome for each report. Use the actual report number in the prompts. The [local shortcuts](../../../shared/closingPrompt.ts) open the same review form during a model outage. A cashier can see a discrepancy. The Owner or an Executive Chef assigned to that position can decide it. Approval and the designated second signature are separate actions.

For an example with **two** missing loaves, see the [owner’s desktop screen](../../05-ux-design/counter/stock-shortage.png) and [partial recovery on a phone](../../05-ux-design/counter/stock-recovery-mobile.png). The cashier counted zero. The owner found one behind the display. Confirming this recovery keeps the other loaf unavailable.

## Conflicts and recovery

- A reservation keeps its place. If two carts reserved one each and only one remains, the first can pay. The [other cashier](../../../tests/shortage-reservation.spec.ts) sees **Check outlet stock** with a request for owner review. No sale is recorded. Check any cash already received and select **Review order** to keep the cart. Find the stock, receive enough of that batch, or explicitly change or release the affected order. Additions join the end of the queue. Open carts saved before this version have no recorded sequence. When those carts compete for insufficient stock, staff must resolve the conflict.
- A pending waste report also sets units aside. If the count omitted a damaged unit still present, mark just that unit found before approving disposal. Keep the photo and approval in **Batches → Waste**. A confirmed loss cannot consume units already reserved or set aside for waste.
- A higher count never releases an earlier hold automatically. Found stock remains subject to reservations, waste and expiry. Overcounts and cash differences stay visible for investigation. This feature never adds surplus units, cancels an order or records waste.
- A failed response can leave the outcome uncertain. **Retry decision** repeats the same request. After reloading, check **Resolved shortages** before resubmitting. The list refreshes on server updates, focus and reconnect. Automatic refresh pauses during a decision. Use **Refresh** to recheck stale counts or a conflict.

## Contract and scope

[Closing](../../../server/store/closing.ts) saves the count and [new holds](../../../server/store/reportShortages.ts) in one transaction. For each batch and location, the new hold is the positive difference between expected and counted units after subtracting outstanding holds. Confirmed losses already reduce the expected quantity. Repeating a submission or recount cannot hold the same gap twice. A stale draft requires review.

[Shortage review](../../../server/store/shortages.ts) accepts a report number, unique operation ID, decision, review reason and the quantity found for a multi-unit recovery. The server checks the signed-in role, resolves the stored location and rechecks authority and conflicts at confirmation. The same command, actor and ID return the original decision. Changed inputs, a different actor or a second decision on a resolved report fail. Balances feed [POS reservations](../../../server/store/stockPriority.ts), dispatch, replenishment, waste, the dashboard and later counts.

On first startup the app creates the shortage table and checks the latest submitted physical count per batch. Older superseded counts stay in history. Review any imported gaps against subsequent movements before confirming them. No prior approval is inferred. The practice build covers finished batches. Stock rules before a first plan, expired transfers, physical device checks and external notifications are separate work.

## Verification

```sh
pnpm build
pnpm exec vitest run server/store/shortage*.test.ts server/store/stockPriority.test.ts shared/closingPrompt.test.ts --maxWorkers=2
pnpm exec playwright test tests/stock-shortage.spec.ts tests/shortage-reservation.spec.ts tests/late-sale.spec.ts tests/stock-pos.spec.ts --workers=2
```

The exercise is complete when a new cart cannot take the missing loaf after sign-off or restart, both review paths preserve the original count, and a retried decision leaves one durable outcome.
