# Nu’Ark operational decisions and product requirements

Recorded 13 December 2026 from the completed operations questionnaire and subsequent discussion. This document records the operating rules for product design. Proposed behavior and open questions are marked below.
See the [questionnaire and follow-up record](nuark-questionnaire.md) for the original questions, answers and where to resume.

The [company and accounting decision](../17-decisions/010-native-accounting.md) extends these requirements for Nu’Ark’s private limited company, taxation, staff costs and finance. Use the [implementation review](../18-progress/v0.1.59-baseline.md) to distinguish delivered features from agreed outcomes.

## Business context

- Bakery production happens in the basement. The café and sales outlet are on the ground floor. Staff work staggered shifts.
- The bakery chef produces batches. The chef or helper handles packaging, and the helper or barista can pack items for the outlet.
- Orders include dine-in, takeaway, delivery, phone orders, pre-orders and wholesale. Zomato and Swiggy are part of the operation. Payments include cash, UPI, card, split payments and advances.
- The initial priority was connecting production with sales to reduce waste. On 30 December 2026, the Owner moved [ordering and billing, including Zomato and Swiggy](../15-roadmap/ordering-and-billing.md), to the front of the delivery queue as [P10](../16-tasks/foundation/P10.md). The agreed stock and production rules apply to this work. The [P10 checklist](../16-tasks/foundation/P10.md#operating-scope) covers menu changes, orders and pre-orders, bills and tenders, stock movement, closing counts and delivery partners across both operations. The [baseline audit](../18-progress/ob01-ordering-billing-audit.md) distinguishes current practice coverage from remaining gaps.
- Later on 30 December the Owner requested [parallel website preparation and local gap fixes](../17-decisions/017-aur-counter.md) after explicit approval. Keep the OB-02A brief in force. Prove direct POS billing with AUR before further rollout. One transaction, one card, one discount and one primary-wallet credit. Target 1 January 2027, subject to the [release checks](../11-integrations/aur-launch.md).
- The [continuity addendum](../17-decisions/017-aur-counter.md#30-december-addendum--continuity-and-recovery) keeps confirmed member discounts and earning available locally when the website is down. Launch with digital cards only. Require automatic catch-up, an Owner recovery option and a Night Close comparison. Website ordering remains a future channel. The Owner subsequently authorized OB-02B and website AUR-01 only, together with removing the unused website SMS provider.
- **30 December.** Aurvenik remains the only planned POS. The Owner authorized [OB-02C-P](../16-tasks/foundation/OB-02C-P.md) and independent Nu’Ark SMS-01-W01. Recipe clearance is per installation and exact recipe revision with a human Owner decision. The [checkout rule](../16-tasks/foundation/OB-02C.md) subsequently passed [practice checks](../18-progress/ob02c-evidence.md). Keep purchasing, finished stock, pre-order authority and membership separate.
- **31 December · current priority.** After [OB-02D](../18-progress/ob02d-evidence.md), the Owner prioritized [Aurvenik billing with membership](../15-roadmap/ordering-and-billing.md#billing-and-membership-at-the-counter). Show the applicable saving before payment and print Nu’Ark membership and rewards on the receipt. Keep website work separate.

## Agreed stock and order rules

1. **Production and identification.** The chef records actual output and enters shelf life or expiry at production. Product barcodes are optional under the [updated stock decision](../17-decisions/002-finished-stock.md). Staff can choose a product by name. Support a unique code per unit and a shared batch code with a quantity. Preserve batch and expiry across locations.
2. **Dispatch and receiving.** The chef or authorized helper records dispatch for every bakery-to-outlet transfer. Track dispatched quantities as in transit until received. A cashier, barista or authorized helper accepts actual arrivals against the dispatch. Unaccepted units remain in transit. Staff can scan, type a barcode or short code, or select the item or batch and enter a quantity. A repeated entry for the same operation must avoid a duplicate stock movement.
3. **Sellable stock.** The outlet shows total available across locations and breaks it down into available at outlet and available in bakery, with in-transit and reserved quantities shown separately. Only unexpired, unreserved stock counts as available. Cashiers can request replenishment from the bakery. Staff must record receipt at the outlet before that stock can be sold. Expired stock is blocked at both locations. A date-only expiry is valid through the end of the stated local date. An explicit expiry time takes effect at that time.
4. **Reservations.** The first successful addition to an order reserves the available outlet quantity immediately. Another order cannot claim it. A completed sale deducts it once. Removing or cancelling it releases eligible untouched stock. Prepared or damaged items follow the waste process. Open reservations remain visible at shift close. Recheck expiry before fulfilment. For advance or custom orders, staff decide case by case whether they can confirm or need the chef to check. A future production commitment can be tracked until physical stock is available to assign.
5. **Closing and carryover.** Count stock by location at night and reconcile expected stock, physical counts, sales, reservations, outstanding transfers and documented waste. Saleable leftovers stay where they are and carry forward. Flag and report every unexplained shortage. The owner or Executive Chef resolves it from an admin account, with the original count and outcome preserved.
6. **Wastage and disposal.** Staff capture photo evidence on a phone or a camera connected to the POS, with item or batch, quantity and reason. The owner or Executive Chef declares wastage from an admin account before disposal. Expired stock remains visible in the physical count until disposed of, with zero sellable quantity. Documented waste and unexplained shortages appear separately.

### First operational example

Produce 10, receive 7 upstairs and sell 5. Before any other activity, closing should show 5 sold, 2 available upstairs and 3 downstairs. If the outlet counts one instead of two, show one documented waste only when supported by the waste record, or one flagged shortage if unexplained. If two orders compete for the last available unit, only the first successful addition reserves it.

## Batch sales and permissions

Individual-unit or bulk tracking applies to the bakery-to-outlet transfer. On receipt, POS uses the shared barcode and quantity balance for each batch. Each scan adds one unit and reserves it immediately for that cart or bill. A completed sale deducts one unit per scan from the batch. The first order to reserve two available outlet units gets both. [Cart recovery](../10-modules/18-pos/cart-recovery.md) preserves that priority. No automatic expiry applies to carts. A signed-in admin can release an abandoned reservation with a recorded reason. Product expiry always applies. A later order can still see three in the bakery and request replenishment.

If two batches of ten each send eight each, the cashier can see both complete batch records. The outlet starts with eight available per batch and the bakery has two remaining per batch.

Use separate accounts and permissions for the Chef, Cashier and Executive Chef or Owner. Chef permissions cover production and dispatch. Cashier permissions cover receipt, replenishment requests, sales and closing counts. Executive Chef or Owner permissions cover approvals already defined for waste, discrepancies and refunds. Give helpers their own accounts with the dispatch or receipt permissions they need. Keep second sign-off configurable.

**Open permissions gap at v0.1.59.** The Executive Chef can review waste. The [shortage decision](../10-modules/32-shifts/stock-shortages.md) currently requires the Owner. Preserve the intended authority above and address it explicitly in [P04](../15-roadmap/development.md). Test scoped access without sharing an Owner login or granting unrelated privileges. Advance refunds remain planned. [Decision 015](../17-decisions/015-employees-and-access.md) defines the P04 scope and the separate shortage permission.

**Resolution in v0.1.85.** The Owner can now grant an Executive Chef authority to review shortages at the bakery, the outlet or both. [Assignment steps](employees.md) and [practice results](../18-progress/p04-evidence.md) show how the stock decision stays separate from a cash close or second signature.

## Live MIS, forecasting and AI

- Live MIS updates from operational changes throughout the shift. The background forecast revisits material changes in demand and supply and recommends quantities and production times by product. The chef reviews and decides what to produce. Actual output creates stock.
- Base the forecast on what the café sells, confirmed orders and due times, and what the business wants to sell or promote. Account for unreserved stock, expiry, existing production, sales by channel, stockouts and waste. Compare weekday, month, season and year, with holidays, movable festivals, wedding seasons, local events, closures, promotions and customer occasions such as birthdays and anniversaries. Support additional useful signals as evidence accumulates.
- Preserve timestamped history tied to stable product, order, batch and location records. Retain the reasoning, inputs and freshness of forecasts and compare them with the chef’s decisions and actual results. Keep confirmed orders separate from forecast demand and avoid counting them twice.
- The operational database supplies exact counts and outcomes through validated business operations. Retrieval-augmented generation (RAG) supplies context such as chef notes, campaign plans and event reviews. AI explains recommendations using both. Manual and AI workflows share validation and approval rules.

## Customers and campaigns

- Include customer profiles, order history, optional customer-provided occasion dates, contact preferences and marketing permissions. Support anonymous walk-in sales.
- Design for AI to plan audiences, draft and schedule promotional content, run approved campaigns and measure results. Planned campaigns feed production forecasts. Available stock, shelf life and capacity inform the offer. Record campaign timing, products, channels, offers and attributable orders.
- Future channels include WhatsApp Business and Instagram. Design for WhatsApp promotional messages with opt-ins and approved templates where required, and supported Instagram publishing. Paid ads, budgets, messaging capabilities and channel permissions need review when implementing. The owner reviews outbound campaigns before they run.

## First practice shift decisions

- The chef receives ingredients and packaging. Deduct production inputs when the batch or item goes into production. The owner or Executive Chef approves disposal of unused ingredients before discard.
- Sell by piece or by box. Pick the earliest-expiring eligible batch by default and record the actual batch when it differs.
- The barista handles closing reconciliation with the app across cash, UPI, card, advances and refunds. A second sign-off is required.
- For full and partial refunds, record amount, reason, method and payment reference when available. The barista or owner updates channel availability.
- Capture customer details during order placement, including online orders. Marketing should cover all channels in the design. Campaign priority is deferred.
- The agreed first trial is one batch through production, receipt, sale, waste if needed and location reconciliation. See the [practice shift](nuark-practice-shift.md).

## Production shortages

Show the ingredients and packaging the plan requires, what is available and what is short. Let the chef revise the quantity, split the batch or leave the plan pending. Keep the rule for approving against expected supplies open. Record the decision and reason alongside the shortage. Actual production records the output separately.

## Production ready time

Check ingredient and packaging availability. For croissants, base the earliest ready-time estimate on dough preparation remaining, proofing, oven space and work already underway. These factors can vary by batch. The chef reviews the estimated time before committing to it and updates batch progress and the expected ready time during the shift. Use in progress, expected ready time and actual output for the first workflow.

When a revised batch ready time falls after a promised pickup, flag the affected orders for the barista and show both times. The barista contacts the customer to agree on a revised pickup time. If the customer declines or cannot be reached, the barista handles the order case by case. The Executive Chef or an admin can approve an advance refund when an order is cancelled. Once approved, the barista can issue the refund and record that the money was returned. Refund to the original payment method by default. Record an exception when a different method is used.

## Configurable operating settings

- Configure how the trading day is defined and its cutoff. Use the configured trading day consistently for sales, reporting and reconciliation. The [practice rule](../17-decisions/004-trading-cutoffs.md) schedules future changes once sales or submissions exist.
- Configure who can provide the required second sign-off at closing. The barista submits the count and a second authorized person signs off.
- Configure when the advance is due and when the remaining balance is due. Staff see the applicable terms when taking the order.

## Open decisions

- How repacking pieces into boxes changes stock.
- Production planning inputs for ingredients, packaging, capacity and lead times.
- Delivery-platform entry and integration scope, historical imports, and the order of campaign channel rollout.
- Technical design, deployment and hardware details follow the operational review.
