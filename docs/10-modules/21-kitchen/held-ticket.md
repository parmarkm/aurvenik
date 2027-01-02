# KOT-001 · Print the saved kitchen order

**v0.1.17 · Single counter practice.** A cashier can preview and print a price-free kitchen order ticket (KOT) for an active [held order](../19-orders/held-orders.md).

1. Add two cappuccinos for takeaway and hold them as **Table 4**. Add bread to the next customer's basket.
2. In **Held orders**, select the chef hat next to Table 4. Or choose **Ask AI** and type “Print kitchen ticket for Table 4”. “Reprint KOT for Table 4” uses the same lookup.
3. Check the saved label, ticket number, original hold time in India, service type and two cappuccinos. The bread and prices must be absent.
4. Click **Print ticket**. The counter rechecks that this hold remains open and displays the system print dialog. Choose the printer or cancel. Reopening and printing again uses the same ticket number. Check the kitchen before making another copy.
5. Confirm the new customer's basket and sales total have stayed unchanged. After discard or payment, a fresh lookup of the closed hold fails.

## Contract

The local store takes a copy of the active item names and quantities when the hold is saved. The hold sequence supplies the ticket number. The model returns the lookup intent and exact label. The application matches the held order and reads its ticket by ID. A renamed item keeps the original name. During upgrade, earlier active holds get ticket details only if the menu still has the same revision.

The ticket represents the saved version of the order. Unsaved changes after resuming are excluded. Check amendments with the kitchen. Closing a hold removes its ticket details. The original printing workflow has no progress or automatic printing. The separate queue below preserves these printing limits. Browser printing cannot verify paper delivery.

Run `pnpm test` and `pnpm test:e2e`. Inspect [snapshots and upgrades](../../../server/store/holdTickets.test.ts), [request checks](../../../tests/kitchen-intent.test.ts) and [manual and prompt printing](../../../tests/kitchen.spec.ts). Verify the physical device separately.

## Preparation and handoff

[OB-02F brief](../../15-roadmap/ordering-and-billing.md#ob-02f--kitchen-preparation-and-handoff) · [v0.1.116 practice checks](../../18-progress/current-status.md#p10--ob-02f--v01116) · Ordinary held orders only.

Sign in with an active account. Before saving the hold, the Owner assigns the outlet under **Workspaces → Staff → Employees → Set up sites**. Verify the site before confirming because site assignments are permanent. Tickets from an unknown outlet stay outside the queue. Hold sends the instructions to staff at the mapped site. Printing stays optional.

1. Hold two Cappuccinos. Check the KOT number. Go to **Workspaces → Dashboard → Kitchen queue** or ask “Show kitchen queue”. Use “Show kitchen ticket 12” to check one KOT. Staff see quantities and service without prices or private order names.
2. Bakery, Executive Chef or Owner checks the current revision, selects Start or asks “Start preparing kitchen ticket 12” and confirms when work begins. When the order is ready, review “Mark kitchen ticket 12 ready” and confirm on screen.
3. Checkout can occur before or after preparation. If the cashier changes the order, stop and compare the latest revision with work already done. Confirm preparation again only after reconciling the food. A cancellation stops work. Contact the kitchen directly and use the [cancellation procedure](../18-pos/kitchen-cancellation.md).
4. Once **Ready** and paid, the Barista, Café operator or Owner compares the KOT and actual goods. Choose handoff or ask “Hand off kitchen ticket 12”. Confirm once at the physical exchange. Rechecking the number shows when staff recorded it. No automatic print or new charge.
5. If disconnected, verify the same number before proceeding. Choose **Check later** to leave the queue. Reopen it under the same login in this tab and select **Retry same confirmation** to recover the original result. Never repeat delivery based on an old screen. Reconcile uncertainty, missing mapping or unverified legacy tickets with the Owner. Pre-orders continue through [their own pickup check](../18-pos/preorder-permissions.md#record-a-handover).
