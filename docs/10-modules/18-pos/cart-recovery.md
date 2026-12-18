# POS-013 · Recover an interrupted cart

**v0.1.46 · Practice build.** A cashier can resume the same order from another terminal without giving up its place in the reservation queue. A cart stays open until someone explicitly clears, holds, pays or releases it. Elapsed time alone never releases stock.

## Practice with two terminals

1. Sign in as the cashier, add the last outlet loaf and a coffee, and choose **Takeaway**. After the update completes, the other terminal shows no loaf available.
2. On a fresh terminal, sign in as the same cashier and open **Held orders → Open carts** or ask “Show open carts”. The list shows the cart code, operator, last update, service, lines and reserved batches. Check the total at current menu prices.
3. Select **Recover** or ask “Recover cart AB12CD34” with the real eight-character code. Review before choosing **Confirm recovery**. Complete any existing order in the destination tab first. A cart can still be open at the original terminal. Check for any cash already taken.
4. Try charging from the old tab. The app rejects that copy. Reload the new tab and check the same batch, service and items. Charge once. If the result is uncertain, retry the original checkout and verify the receipt before collecting more cash.
5. In a separate trial abandon the cart. A signed-in admin selects **Release**, or asks “Release cart AB12CD34”. Check that nobody is paying and the customer no longer expects the items. Record the reason, tick the verification box and confirm. The units return to availability only if still eligible.

## Contract and limits

- The existing stock reservation saves the complete current basket, including made-to-order lines, operation ID, service, authenticated username, server time, batch picks and queue positions. A pending network update can be retried in the original tab. Another device sees only the last committed change.
- Cashiers can review and recover their own carts. Admins can recover across accounts. Recovery rotates the edit token while preserving the order ID and picks. Payment, hold and edit operations reject a stale version. A named hold continues through its existing payment claim workflow.
- A release records the actor, time, cart, original version, command and reason. A retry of a confirmed recovery or release returns the original result, and reusing a command for a different decision fails. A release never records a sale.
- Existing reservations without staff identity require an admin for cross-device recovery. Check the default **Dine in** service on older records. Older made-to-order carts that never reached the server cannot be recovered after the tab is lost. The local demo shares one operator identity and requires staff setup for admin release.
- [Cart operations](../../../server/store/carts.ts) use the same transaction rules for direct entry and [prompt review](../../../shared/cartPrompt.ts). The model never selects an order ID. Ambiguous short codes require manual selection.

Run `pnpm build` and `pnpm exec playwright test tests/cart-recovery.spec.ts tests/stock-pos.spec.ts tests/checkout.spec.ts`. The [two-terminal exercise](../../../tests/cart-recovery.spec.ts) includes a lost reply, a stale terminal, mobile release, AI offline and manual checkout. Confirm device behavior with a separate practice database before real service.

## v0.1.50 · Cash review after recovery

Select **Charge** or ask “Review cash checkout” and select **Charge**. Before the cash dialog opens, the server checks the cart version, operator, prices, outlet picks, expiry and shortage priority. Only collect cash when that dialog is open. A second terminal cannot edit, hold, take over, release or collect the same cart during review.

**Cancel** ends the payment claim. A disconnected terminal has up to 120 seconds of server protection, including a 30-second margin after the 90-second review window. Only the cash claim expires. The cart and its place in the stock queue stay intact. The server checks the order again at checkout. If a payment response is lost, retry that checkout and reconcile any cash already taken before continuing.

Verify with `pnpm exec vitest run server/store/carts.test.ts server/store/stockPriority.test.ts` and the two-terminal exercise above.
