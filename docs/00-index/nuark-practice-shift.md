# Nu’Ark first practice shift

The first trial follows one bakery batch through production, outlet receiving, sales, waste if needed, and night close. Use practice stock and payments. See the [agreed operating rules](nuark-operational-decisions.md) and [questionnaire](nuark-questionnaire.md).

Use a fresh `pnpm dev` database for these counts. Complete [owner setup and staff permissions](staff-accounts.md) before production. Check the [stock rule and optional barcode](../10-modules/14-barcodes/stock-rules.md) before starting. The `pnpm dev:demo` coffee exercise already includes 12 loaves.

The table describes the target workflow. The [v0.1.40 shift audit](../18-progress/nuark-practice-audit.md) records exactly which parts ran, the observed balances and the unresolved exceptions. After the normal shift, try the [v0.1.41 late-sale exercise](../10-modules/32-shifts/late-sales.md) and the [v0.1.42 short-count exercise](../10-modules/32-shifts/stock-shortages.md) separately. This build handles cash. UPI, card, advances and refunds are pending.

| Step | Depends on | What staff should see |
| --- | --- | --- |
| Chef receives ingredients and starts production | Product, recipe and available ingredients and packaging | Inputs deducted once when production starts. The batch shows in progress and an expected ready time. |
| Chef records 10 actual units | Production record, barcode choice and expiry | 10 in the bakery. Outlet sellable quantity is still zero. |
| Chef or helper dispatches 7, then outlet staff accept 7 | Match the physical count to the dispatch using a barcode or manual entry. | 7 sellable upstairs and 3 downstairs. Repeating a receipt does not add stock twice. |
| Barista sells 5 | Unexpired outlet stock and order reservations | 5 sold, 2 available upstairs and 3 downstairs. Competing orders cannot both reserve the same last unit. |
| Record waste if needed | Photo, reason, quantity and approval | If an admin declares one outlet unit waste, 1 remains upstairs and 1 is documented waste. An unexplained missing unit instead appears as a flagged shortage. |
| Barista reconciles and obtains second sign-off | Physical counts by location, sale and payment records, waste and pending movements | Compare counted and expected quantities and review cash, UPI, card, advances and refunds. Carry eligible leftovers forward in their current location. |

The baseline reconciles as **10 produced = 5 sold + 2 at the outlet + 3 in the bakery**. If one outlet unit is documented waste, it reconciles as **10 = 5 sold + 1 at the outlet + 3 in the bakery + 1 waste**. Try a separate [expiry in transit](../10-modules/12-batches/expired-transfers.md) exercise. Send 7, record 4 expired arrivals and 3 returns. Check that all 10 stay off sale and that each location counts the goods until an admin approves disposal.

The build order follows the handoffs above. Production and inventory supply the outlet stock that checkout needs. Sales, movements and waste then feed closing and the live MIS. Customer orders and campaigns can add demand context as those workflows are introduced.

Set the trial trading-day cutoff and second signer before taking the first payment. Try the [cutoff change](../10-modules/32-shifts/trading-cutoff.md) separately after sign-off. If the trial includes a pre-order, use settings to specify when the advance and balance are due. Check that sales and reconciliation use the configured cutoff and closing requires the configured second signer.

See the [Production to POS build brief](production-pos-build.md) for the implementation sequence and acceptance checks.

## Deployment and setup requirements

- Production and POS are the initial build scope. Both use one shared Aurvenik instance and a common stock record. Authorized staff can connect from different physical locations, including remotely. Hosting, connectivity loss behavior and backup arrangements are still open.
- Use generic scanners, printers and cameras where supported by the device and browser. Preserve typed barcode and manual quantity entry. Test actual peripherals during the practice shift.
- The owner will provide the trial product, recipe and other business data directly in Aurvenik. The practice workflow must include in-app setup before the first batch starts.
- Verify that Chef, Cashier and Executive Chef or Owner can sign in with separate accounts and that role permissions apply on separate devices, that receiving updates the shared outlet quantity, and that two POS sessions cannot reserve the same last piece.
