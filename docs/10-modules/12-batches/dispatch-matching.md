# TRANSFER-002 · Match each delivery to its dispatch

**v0.1.49 · Practice shift.** A chef can send a quantity or identify individual pieces from a completed batch. The outlet accepts only the units that arrive. The [operating agreement](../../00-index/nuark-operational-decisions.md) keeps piece tracking within the handoff. POS continues to sell one unit of accepted batch stock per batch scan or manual addition.

## Run the handoff

Open **Workspaces → Batches** for production and owner accounts or **Workspaces → Receive products** at the outlet. Select a completed batch and open **Transfers**. A helper with the relevant permission can stand in for the chef or cashier. The same actions are available as local prompts when the model is unavailable. A prompt opens the review for the signed-in operator. It cannot confirm a count, supply evidence, start a print or approve disposal.

| Operator and action | Example prompt | Bakery / transit / outlet |
| --- | --- | --- |
| Chef records actual output of 10 | Record 10 units completed for batch 1 | 10 / 0 / 0 |
| Chef chooses **Individual pieces**, enters 1, 2 and 3 and confirms | Dispatch pieces 1, 2, 3 from batch 1 | 7 / 3 / 0 |
| Chef opens **Dispatch history** and selects **Piece labels** | Print piece labels for dispatch 1 of batch 1 | 7 / 3 / 0 |
| Chef sends 4 using **Bulk quantity** | Dispatch 4 units from batch 1 | 3 / 7 / 0 |
| Cashier chooses dispatch 2 and accepts all 4 | Receive 4 units from dispatch 2 of batch 1 | 3 / 3 / 4 |
| Cashier receives pieces 1 and 3 from dispatch 1 | Receive pieces 1, 3 from dispatch 1 of batch 1 | 3 / 1 / 6 |
| Either checks the partial delivery and follows up on piece 2 | Show dispatches for batch 1 | 3 / 1 / 6 |
| Cashier confirms piece 2 when it arrives before expiry | Receive piece 2 from dispatch 1 of batch 1 | 3 / 0 / 7 |

After five sales the count should be 10 produced, 5 sold, 2 at the outlet and 3 in the bakery. Only unreserved, unexpired outlet units are available to charge. The original batch number connects these counts to closing.

- **No scanner required.** Enter whole quantities or a comma-separated list of piece numbers. In piece mode, a keyboard scanner can enter a full transfer code followed by Enter for each piece. Review before confirming. For example, U000001003 is piece 3 of batch 1. Print only pending pieces, using the same codes on reprint. At POS use P000001 or select the item. U codes are for handoff only.
- **Partial delivery.** Match the original dispatch, even if a later dispatch arrives first. Each confirmation covers one dispatch. History shows staff, timing, accepted quantities and any remaining pieces. Keep a discrepancy open until the missing units are accounted for. Never treat a short delivery as a sale or an approved disposal.
- **Expiry while in transit.** If piece 2 arrives late, use “Receive expired piece 2 from dispatch 1 of batch 1” or “Return expired piece 2 from dispatch 1 of batch 1” for the real destination. Provide a reason and photo. [Waste review](expired-transfers.md) still requires an admin. A rejected report leaves the arrival or return in place. No expired piece becomes sellable.

## Recovery and compatibility

A dispatch picks unused numbers within actual output. The store checks stock after waste and shortages, requested count, dispatch membership, duplicate pieces and expiry. If the reviewed balance changed, refresh and review again. The browser retains an uncertain submission in the current tab for the same operator. On retry the store compares the authorized actor, batch, action and validated payload against the original movement ID. A matching retry returns its original result and the screen reloads live balances. Closing the tab may lose an unconfirmed request. Check history before entering another.

The existing dispatch and receipt APIs now accept optional piece numbers and an expected opening balance. Receipts link to a dispatch UUID, displayed as a stable number within the batch. Older clients can omit the link for a single open dispatch. When several are open the server asks the operator to choose. The new command table reserves earlier operation IDs on upgrade. Existing receipts stay intact. An older retry without a historical response returns the current batch. Unlinked dispatch receipts are marked as inferred, oldest first. Direct stock receipts never consume a dispatch. Earlier bulk expired-transfer requests retain their ordered allocation. No process guesses piece identities.

## Checks

Run the [store checks](../../../server/store/stockMovement.test.ts), [upgrade test](../../../server/store/movementLog.test.ts), [prompt and identity checks](../../../shared/transfer.test.ts) and [desktop and phone practice](../../../tests/piece-transfer.spec.ts). Include a lost reply after commit, a stale competing submission, different operators, expiry during transit, a rejected disposal and a repeat print. The browser tests simulate keyboard scans and check print layout. Confirm physical scanners, printer margins and label readability on site before live use.
