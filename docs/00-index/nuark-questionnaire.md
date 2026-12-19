# Nu’Ark operations questionnaire and follow-up

This is a readable record of the completed questionnaire and follow-up discussion. Questionnaire answers below retain the meaning of the form responses with spelling cleaned up. The [operational decisions](nuark-operational-decisions.md) describe the current rules.

## Initial questionnaire

| Question | Answer |
| --- | --- |
| Which orders do you take? | Dine-in, takeaway, delivery, pre-orders and wholesale. Catering was unchecked. |
| Where do you prepare and sell? | Basement bakery production. Ground-floor café and outlet. |
| What do you sell? | Cakes made to order. Cookies, cakes and pastries made in batches. Cold drinks bought for resale. |
| Who does what during a busy shift? | Barista takes orders and collects payment. Bakery chef prepares. The form cuts off after “Bakery Chef, He”. The follow-up clarified that the chef or helper packages, and the helper or barista can pack outlet items. |
| How do customers pay? | Cash, UPI, card, split payments and advances. Pay later was unchecked. |
| When does the business day end and what must match? | The form says “08 Hours till 23:00 hours”. Trading-day rules and the cutoff are configurable. Night reconciliation was confirmed in follow-up. |
| What should Aurvenik fix first? | Connect production with sales and reduce waste. |

## Order walkthrough from the questionnaire

| Question | Answer |
| --- | --- |
| What did the customer ask for and when was it due? | The response listed sources: counter, Zomato, Swiggy, phone and pre-orders. No single order or due time was supplied. |
| Who accepts the order and how is it received? | Barista or through an app. |
| When should stock change? | “Daily - Night”. The follow-up clarified that movements update as recorded and physical reconciliation happens at night. |
| When is money collected and how is an amount owed tracked? | Immediate payment for counter orders. Scan packaged items such as bread and cookies, or select items such as coffee, cakes, pastries and muffins. Advance and balance due timing are configurable. |
| What if the customer cancels? | Coffee already made is wasted. Some other items may be resold. |
| How do you know the order is done? | Served or handed over at the outlet, handed to the delivery partner, or delivered by staff. |
| What would you ask AI to do? | The question was unclear on the form. Follow-up established background forecasting, live MIS and AI-assisted campaigns as requirements. |

## Follow-up questions and outcomes

| Question | Outcome |
| --- | --- |
| Who makes, packs and moves stock? | The chef records actual output. The chef or helper packages. The helper or barista can pack outlet items. The barista or helper records receipt upstairs. |
| Can staff sell stock still downstairs? | Staff can see it and fetch it. Record what arrived at the outlet before selling it. |
| Must both sides scan each piece? | Originally required, product barcodes became optional at the owner’s request in [v0.1.45](../17-decisions/002-finished-stock.md). Support an individual code or shared batch code with quantity. Scan, type a code or enter a quantity. Dispatch and outlet acceptance are both required. Individual and bulk tracking apply to transfers. At POS, one batch barcode scan reserves one unit. |
| What happens when two orders need the last piece? | The first successful addition reserves it until removed, cancelled or sold. |
| How are night counts, shortages and waste handled? | Count both locations. Flag unexplained shortages for the owner or Executive Chef. Record waste with photo evidence from a phone or POS camera. An admin declares waste before disposal. |
| Where do leftovers go and what happens at expiry? | Carry forward at the same location. Expiry follows the batch or item and blocks sale at either location. Count expired items until admin records disposal. |
| Should checkout choose the earliest expiry, and what should packaging labels identify? | Use a batch barcode at POS and record the actual batch picked. Earliest expiry is the default. Pack conversions were raised and remain open. |
| Who confirms advance or custom orders? | Decide case by case based on the order. Staff can confirm or ask the bakery to check. |
| What should drive the production plan? | What the café sells, orders received and what it wants to sell. Live MIS and continuous background forecasting combine sales history, seasons, movable festivals, wedding seasons, holidays, customer occasions, promotions, stockouts and waste. |
| What should AI do with customer and marketing data? | Support customer records and future WhatsApp and Instagram campaigns. Connect campaign plans and results with demand, sellable stock and production. |
| What happens when ingredients or packaging are short? | Show the shortage and support a chef decision. Keep the approval rule open. |
| What determines the earliest ready time once supplies are available? | Dough preparation, proofing, oven space and work already underway. |
| Who updates batch progress during the shift? | The chef. The level of detail for stage updates remains open. |
| Who contacts the customer when a batch delay affects a promised pickup? | The barista contacts the customer to agree on a revised pickup time. |
| What if the customer declines the revised pickup time or cannot be reached? | The barista handles it case by case. |
| Who can approve an advance refund on a cancelled order? | The Executive Chef or an admin. |
| Who issues and records an approved refund? | The barista can return the money and record the refund after approval. |
| How should a refund be returned? | Default to the original payment method and record exceptions. |

## Consolidated operational questions

The answers to this round are recorded below.

1. **Stock and labels.** Can staff pick the batch expiring first by default and record the actual batch when they pick another? Do you sell both individual pieces and boxes made from those same pieces?
2. **Ingredients and purchasing.** Who receives ingredients and packaging? When should ingredients be deducted in practice, such as when the chef takes them or when actual production is recorded? What do you do with unused ingredients?
3. **Production progress.** Should the chef record stages such as preparing, proofing and baking, or only track in progress, expected ready time and actual output?
4. **Night close.** Who counts the bakery and outlet, and who signs off? What time defines the end of the trading day? What cash, UPI, card, advance and refund totals must match?
5. **Pre-orders and payments.** When do you collect an advance and the balance? Should each full or partial refund record the amount, reason, method and payment reference when available?
6. **Delivery and wholesale.** Which channels should staff enter manually at first, and which need integration early? Who updates availability when an item sells out?
7. **Customer records and history.** What customer details do you already collect? What past sales, production or event records can we use for forecasting?
8. **Marketing and forecasts.** Which events and promotions most affect demand? Which channel and campaign should we support first?
9. **First practice shift.** Which parts of production, receiving, sales, wastage and closing must work together before staff can trial Aurvenik?

| Question | Answer |
| --- | --- |
| 1 | Pick earliest expiry first by default. Record the actual batch when it differs. Support sales by piece and by box. |
| 2 | Chef receives ingredients and packaging. Deduct inputs when the batch or item goes into production. Owner or Executive Chef approves disposal of unused ingredients before discard. |
| 3 | Chef records in progress, expected ready time and actual output. |
| 4 | Barista handles closing reconciliation with the app. Cover cash, UPI, card, advances and refunds. A second sign-off is required. Trading day, cutoff and second signer are configurable. |
| 5 | Record amount, reason, method and payment reference when available for full and partial refunds. Advance and balance collection timing are configurable. |
| 6 | Barista or owner updates availability. Which channels start with manual entry or integration is open. |
| 7 | Capture customer details when placing orders, including online orders. Available historical records for forecasting are open. |
| 8 | Cover all channels in the design. First campaign and priority events are deferred. |
| 9 | Agreed to trial one batch through production, outlet receipt, sale, waste if needed and night reconciliation. |

The follow-up confirmed separate Chef, Cashier and Executive Chef or Owner accounts and permissions. Cashiers can see bakery quantities and request replenishment.

See the [practice shift](nuark-practice-shift.md) for dependencies and expected results.

## Later business direction · 19 December 2026

Nu’Ark runs within a private limited company. The owner wants café and bakery accounting inside Aurvenik, including item-level supplier tax, retail and wholesale sales, same-state and interstate activity, staff cost and financial intelligence. Registration arrangements may change. Preserve the original questionnaire answers above as history. [Decision 010](../17-decisions/010-native-accounting.md) records this follow-up and the business facts still to collect. Resume development from [current status](../18-progress/current-status.md).
