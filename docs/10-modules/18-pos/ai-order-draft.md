# v0.1.4 · Take an order by tap or prompt

**Outcome** — A cashier can build and correct one unpaid order on the point-of-sale screen, switching between typing and tapping without losing work.

## Demonstration

Start each comparison with an empty basket and note today's sales and order count. Keep the basket visible while the cashier types. Show the proposed changes and total beside **Apply to order** and **Cancel**.

| Action | On screen | By prompt | Expected result after approval |
| --- | --- | --- | --- |
| Build the basket | Choose Takeaway, tap Cappuccino twice and Sourdough Loaf once | “Two cappuccinos and one sourdough loaf, takeaway.” | Takeaway, 2 × ₹120 and 1 × ₹60, total ₹300 |
| Correct a quantity | Tap minus once on Cappuccino | “Make that one cappuccino.” | Takeaway, one of each item, total ₹180 |
| Check sales | Open Sales | “What are today’s sales?” | The draft has not changed the day's total or order count |

Run the first row by prompt and the second by touch. Clear the unpaid draft and reverse the input methods. Confirm cash **once** through the existing checkout. Both sales views should now show an increase of ₹180 and one order. A checkout retry must return the original receipt.

## Build in small steps

| Task | Responsibility | Stop when |
| --- | --- | --- |
| POS-007 | Set a target basket from menu IDs, quantities and service type using the same rules as the screen. | The first example produces ₹300. Applying the same target twice leaves two coffees and one loaf. |
| POS-008 | Turn a typed order into a validated proposal using the configured default model. | The cashier sees a priced preview. “One cake” asks which cake. Unknown items and invalid quantities leave the entire basket alone. |
| POS-009 | Apply or cancel one reviewed proposal. | Apply updates the existing editable basket once. Cancel changes nothing. If the basket changed while AI was working, require a fresh review. |
| POS-010 | Resolve a correction against the current basket. | The second example works even when the original order was entered manually. Service type and unrelated lines stay intact. |

**Counter demo** — Open **Order with AI**, type a request and choose **Review order**. Both paths use the shared [basket rules](../../../shared/basket.ts). Manual and prompt-based clearing retain the service type. A new sale starts with the configured default. Only the typed request goes to the configured model. Use explicit item names and English commands for clearing and service changes.

[Browser checks](../../../tests/order-draft.spec.ts) cover both directions, cancellation and stale replies. [Model checks](../../../tests/order-model.test.ts) and [route checks](../../../tests/order-api.test.ts) cover simulated model responses, request validation and separation from checkout. [Wording checks](../../../tests/order-wording.test.ts) compare the requested names, actions, quantities and service against the proposed edits in sequence. Use “Make that one cappuccino” to reduce a quantity. “Remove the cappuccino” removes the entire line. Partial removals and unfamiliar phrasing can require clarification. The cashier must check the entire proposed order before approval.

## Boundaries and verification

Use the POS basket, shared catalog and assistant interfaces. The model proposes item names, quantities and service type. Aurvenik resolves exact products and prices locally. Reject model-supplied prices, payment instructions and unsupported actions. A pending cash payment cannot be edited. No new database tables, printing, inventory or model selection are needed.

Test missing or ambiguous items, duplicate approval, stale proposals and a model timeout. The cashier must still be able to finish manually. Run `pnpm lint`, `pnpm test` and `pnpm test:e2e`. Record the live sales comparison and response time separately under the [working agreement](../../00-index/working-agreement.md).
