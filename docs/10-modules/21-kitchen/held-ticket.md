# KOT-001 · Print the saved kitchen order

**v0.1.17 · Single counter practice.** A cashier can preview and print a price-free kitchen order ticket (KOT) for an active [held order](../19-orders/held-orders.md).

1. Add two cappuccinos for takeaway and hold them as **Table 4**. Add bread to the next customer's basket.
2. In **Held orders**, select the chef hat next to Table 4. Or choose **Ask AI** and type “Print kitchen ticket for Table 4”. “Reprint KOT for Table 4” uses the same lookup.
3. Check the saved label, ticket number, original hold time in India, service type and two cappuccinos. The bread and prices must be absent.
4. Click **Print ticket**. The counter rechecks that this hold remains open and displays the system print dialog. Choose the printer or cancel. Reopening and printing again uses the same ticket number. Check the kitchen before making another copy.
5. Confirm the new customer's basket and sales total have stayed unchanged. After discard or payment, a fresh lookup of the closed hold fails.

## Contract

The local store takes a copy of the active item names and quantities when the hold is saved. The hold sequence supplies the ticket number. The model returns the lookup intent and exact label. The application matches the held order and reads its ticket by ID. A renamed item keeps the original name. During upgrade, earlier active holds get ticket details only if the menu still has the same revision.

The ticket represents the saved version of the order. Unsaved changes after resuming are excluded. Check amendments with the kitchen. Closing a hold removes its ticket details. This demo has no kitchen queue, dispatch status or automatic printing. Browser printing cannot verify paper delivery.

Run `pnpm test` and `pnpm test:e2e`. Inspect [snapshots and upgrades](../../../server/store/holdTickets.test.ts), [request checks](../../../tests/kitchen-intent.test.ts) and [manual and prompt printing](../../../tests/kitchen.spec.ts). Verify the physical device separately.
