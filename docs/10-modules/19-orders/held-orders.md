# v0.1.8 · Hold and resume a counter order

**ORD-001** — A cashier can set a named unpaid basket aside, serve another customer, and resume the original order, even after a restart. **Held orders** is beside **Charge**, or in the bottom bar on a phone. Names are labels only. “Table 4” names the order. A [kitchen ticket](../21-kitchen/held-ticket.md) can be printed separately.

| Manual step | Prompt in Held orders | Confirmation and outcome |
| --- | --- | --- |
| Add a takeaway cappuccino and enter Table 4 in Order label | Hold this order as Table 4 | **Hold order** saves the ₹120 basket and clears the counter. Sales are unchanged. |
| Complete a ₹50 chai for another customer. Open Held orders and select Table 4 | Resume Table 4 | **Resume order** brings back the takeaway cappuccino. Sales have risen by only ₹50. |
| Add a ₹60 loaf and confirm ₹180 cash | Add a loaf in Order with AI, then confirm cash manually | The held entry closes with the receipt. The two completed orders increased sales by ₹230. |
| Use the bin on a different unpaid entry | Discard Table 4 | **Discard order** permanently closes the selected hold. No sale or payment is created. |

**Boundaries** — Use unique labels up to 40 characters and avoid personal details. You can resume only into an empty, new basket. Saved quantities and service are retained. Check current prices before charging. Remove archived items. After resuming, edits stay in the current tab until paid. **Put back** leaves the initially saved version available and discards local edits after confirmation. Closing the tab also loses unsaved edits. A hold has no stock or financial effect.

**Retries** — Hold and checkout share one order ID. A hold retry cannot recreate an order after payment or discard. A repeated discard remains closed. A checkout transaction closes the hold and writes the receipt together. Check **Held orders** and **Sales** after an uncertain response. The demo assumes one trusted operator. A payment reservation protects one saved hold across windows.

[Storage checks](../../../server/store/holds.test.ts) · [API checks](../../../tests/holds-api.test.ts) · [Screen and prompt comparison](../../../tests/holds.spec.ts).

## ORD-002 · Recover a hold after a lost reply

**v0.1.15**. A hold proposed by prompt or entered manually uses the same save. If the reply is lost, **Check held order** blocks other edits. **Retry hold** sends the original label, service, products, quantities, menu revision and operation ID again. The same tab retains the approved request across reloads. Once the hold is confirmed, the cashier gets an empty basket with a fresh ID.

In the [browser tests](../../../tests/hold-retry.spec.ts), interrupt the request before or after the server saves. Reload, retry and verify exactly one saved order. A following bread purchase must never remove the already held coffee. After closing a tab, check held orders and sales before starting again.

## ORD-003 · Reserve a held order during cash confirmation

**v0.1.16**. Resume Table 4 by tapping the name or asking “Resume Table 4”. Check the order and choose **Charge**. Before anyone takes cash, Aurvenik verifies prices and asks the server for exclusive access to the held order. The assistant cannot collect or confirm payment.

| Case | Expected outcome |
| --- | --- |
| Two updated windows try to charge the same held order | One can confirm. The other sees **Payment unavailable**. Verify who has the cash before proceeding. |
| The first operator cancels | The app asks the server to release this reservation. Another operator can retry after release. |
| The confirmation sits idle | The confirmation closes within 90 seconds in an active window. The app also rechecks the deadline on focus and before submission. An abandoned reservation expires after 120 seconds on the server. |
| A reply is lost after payment | **Retry checkout** repeats both order and reservation IDs, including after a same-tab reload. Never collect cash again on retry. |
| Another window tries to discard the order | An active reservation prevents discard. Checkout closes the hold and its reservation within the sale transaction. |

The server accepts the former request shape for previously unreserved orders and completed-sale retries. Reload all clients after updating. This protection covers the same saved hold. Separately entered baskets and staff identities require separate controls before a practice shift.

[Database races and upgrade checks](../../../server/store/holdClaims.test.ts) · [Two windows, cancellation and timeout](../../../tests/hold-claim.spec.ts)
