# Recipe sale clearance · v0.1.107

30 December 2026 · P10 [OB-02C-P](../../16-tasks/foundation/OB-02C-P.md) · [Practice results](../../18-progress/ob02cp-evidence.md)

The Owner clears a measured made-to-order recipe across the outlets on one installation. v0.1.107 recorded decisions only. From [v0.1.108](../../18-progress/ob02c-evidence.md), a [new payment](../18-pos/sale-readiness.md) requires current approval and sufficient usable stock. Withdrawal pauses new payments for affected orders. Existing paid receipts remain available.

## Try it on a practice copy

1. Sign in as Owner. Open **Recipes**. Select a made-to-order product such as **Cappuccino**. On a phone use **Menu item**. Some practice stores have no drink recipe. If needed, create a fictional one-serving recipe with 18 g Coffee beans and 120 g Milk. Save it. Use **Edit packaging** to record one Cup per serving if applicable. These are practice figures only.
2. Open **Sale review**. Check the product ID, version, ingredient weights for the whole yield, packaging per serving and the latest decision. The Owner, Executive Chef and Bakery account can inspect this review. Only the Owner can decide. The counter roles cannot enter it.
3. Select **Review for sale**. Confirm the listed packaging or explicitly select **None required** for an empty list. If a material is missing, exit and correct the recipe first. Select **Confirm approval** only after checking the quantities. **Cancel** leaves the record unchanged. The app reads the latest state after a save.
4. Check **Decision history**. It identifies the actor, recipe version, decision order and India time. Change the yield or packaging through the normal recipe editor. The prior decision is retained and the new version needs a fresh review.
5. To revoke current clearance, choose **Sale review → Withdraw clearance**, enter a short reason and select **Confirm withdrawal**. Avoid personal details. For a retired item use **Sale reviews for archived or resale items**. Previously settled sales remain untouched.

## Local AI access

| In Ask AI or Recipe AI | What opens | Human step |
| --- | --- | --- |
| “Show the sale review for Cappuccino” | The same current recipe and decision history | Choose the item manually when its full name is ambiguous. |
| “Prepare Cappuccino for sale approval” | The Owner’s packaging review | Check the quantities, select the packaging decision and confirm. |
| “Review withdrawing Cappuccino from sale” | The Owner’s withdrawal review | Supply a reason and confirm. |

These requests work without an external model. Select an item manually and ask for its review, or start with a prompt and complete the decision on screen. A request cannot confirm, select an ambiguous item, change the recipe, authorize stock or grant a new role.

## Recovery

- **Stale review.** Close it, refresh Recipes and compare the current details. A menu, recipe or decision change can invalidate the review. Never transfer the prior choice to a different item or version.
- **Unconfirmed response.** Use **Retry decision** for the identical request. After closing the view or restarting, inspect history before acting. A replay returns its original decision. The latest view may show a subsequent withdrawal.
- **Unavailable or invalid data.** Keep clearance unconfirmed. Fix missing yield, ingredient or packaging identities in the owning workspace. If staff access changed, sign in again. An approved recipe gives no assurance of stock availability.
- **Upgrade.** Stop writers, close the store, back it up, upgrade an isolated copy and compare receipts, menu, counts, recipes and clearance history. Keep one writer per installation. Any rollback must preserve and reconcile later decisions, especially withdrawals. Never overwrite a working store with an older copy.
