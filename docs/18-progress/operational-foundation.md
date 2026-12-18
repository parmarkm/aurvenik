# Nu’Ark operational foundation · v0.1.46–v0.1.50

**18 December 2026 · Practice release.** A chef, a barista and an owner can follow one batch from production to a signed close, including a partial delivery and a lost cart. All three use the same running instance. Cashiers start at **Point of sale**. Production and reporting stay under **Workspaces**.

## Try the five changes

| Version | Screen path | Example in Ask AI | What to verify |
| --- | --- | --- | --- |
| [v0.1.46](../10-modules/18-pos/cart-recovery.md) | Held orders → Open carts | Show open carts | Recover from an empty order. The original stock picks and service type survive. An admin can release an abandoned order with a reason. |
| [v0.1.47](../10-modules/33-reports/activity-log.md) | Workspaces → Activity log | Show activity for batch 1 | An authenticated admin can trace staff, time, batch, receipt and related changes. History begins on upgrade. |
| [v0.1.48](../10-modules/12-batches/production-lifecycle.md) | Batches → open a plan | Set batch #1 stage to proofing · Print batch label #1 | Check actual quantity, ingredients, dates and batch code before printing. Reprinting adds no stock. |
| [v0.1.49](../10-modules/12-batches/dispatch-matching.md) | Batches → Transfers | Receive pieces 1, 3 from dispatch 1 of batch 1 | Choose either a bulk count or individual pieces on dispatch. The outlet can accept a partial delivery. Only accepted stock is eligible for checkout. |
| [v0.1.50](../../tests/operational-foundation.spec.ts) | Point of sale → Charge | Review cash checkout | The server rechecks stock before cash collection. Another terminal cannot take control during the short payment review. A person must confirm cash. |

Use actual record numbers. A product barcode is optional. During handoff, type counts or piece numbers, or scan transfer codes. At POS select the item or scan the shared batch code once per unit. The local shortcuts work with AI enabled and an unavailable provider. They use the same permissions, previews and commands as manual controls. Only the application queries the database.

## Three-account practice shift

The [integrated browser test](../../tests/operational-foundation.spec.ts) starts from an empty, temporary database. The owner creates the accounts and a ₹60 loaf without a menu barcode. The chef records a recipe with a 10-unit yield, flour, water and bags. The test uses a simulated India clock and a sample file for photo evidence.

| Event | Bakery | In transit | Outlet on hand | Sold | Approved waste |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chef confirms output, expiry the following day | 10 | 0 | 0 | 0 | 0 |
| Chef sends pieces 1, 2 and 3, then four in bulk | 3 | 7 | 0 | 0 | 0 |
| Barista accepts pieces 1 and 3 | 3 | 5 | 2 | 0 | 0 |
| Barista accepts the bulk dispatch and finally piece 2 | 3 | 0 | 7 | 0 | 0 |
| Barista reserves five, closes the tab and recovers the cart | 3 | 0 | 7 | 0 | 0 |
| One cash receipt for five loaves | 3 | 0 | 2 | 5 | 0 |
| Owner approves disposal of one damaged loaf | 3 | 0 | 1 | 5 | 1 |

**Balance** — 10 produced = 3 in the bakery + 1 at the outlet + 5 sold + 1 approved disposal. The barista counts ₹300 and the owner signs. After a restart, the receipt links, quantities and signatures persist. After expiry, the four remaining units stay on hand with zero available for sale. The [original practice day](../../tests/practice-day.spec.ts) also checks lost replies and the configured trading-day cutoff.

[Finished label](../05-ux-design/counter/foundation-label.png) · [Partial delivery](../05-ux-design/counter/foundation-arrival.png) · [Cart recovery](../05-ux-design/counter/foundation-recovery.png) · [Owner activity](../05-ux-design/counter/foundation-activity.png)

## Verification and rollout

Run these from the repository root with Node.js 24, pnpm and Chromium available.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright test tests/operational-foundation.spec.ts tests/practice-day.spec.ts --workers=1
```

Keep the existing business records authoritative during practice. Stop the old process and back up its data directory before upgrading. Check the version under **Workspaces**. The command `PORT=3100 pnpm dev:demo` uses the separate practice counter with sample bread. The integrated test creates its own database and accounts and needs no staff passwords or AI key.

- **Recovery** — Check Sales first if cash may have changed hands. Reopen the last server-confirmed basket. Unsaved keystrokes and older carts that never reached the server cannot be recovered. The 90-second cash review has a 30-second server margin. Stock holds do not time out.
- **Upgrade** — In a separate v0.1.45 database we saved a paid sale, two dispatches, two partial receipts and an interrupted reservation. Reopening it twice preserved the sale, reserved units and balance still in transit. Pre-upgrade receipts without dispatch links use an explicitly marked oldest-first allocation. Unowned legacy reservations need an admin.
- **Before live use** — Validate scanner input, physical print margins and readability, camera capture and the configured LAN model on the actual devices. Confirm recovery from a business backup. Test concurrent use on the intended network and measure longer histories before relying on them for forecasting. No messages, promotional campaigns or live payments are sent by this trial.
