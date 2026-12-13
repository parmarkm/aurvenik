# v0.1.7 · Receipt lookup and printing

**13 December 2026 · Development demo** — [Start](../../README.md) with `pnpm dev`. Try **Ask AI → Last receipt** or **Sales → Receipts**. Select **Print receipt** to open the system dialog. See [printing checks](../10-modules/20-billing/receipt-printing.md).

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 337 Vitest checks and 34 Chromium tests passed. They include stricter checks for omitted items, unexpected actions and incorrect model quantities. |
| Counter comparison | A simulated default model classified the request for #0001. The recovered PDF contained one ₹120 cappuccino, a ₹60 loaf, the ₹180 total, takeaway, date and cash marker. The manual lookup found the same receipt. Today's sales stayed at ₹360. |
| Browser printing | Chromium's 80 mm and A4 PDF output preserved 100 lines in a long receipt. An explicit print action was required for both a new receipt and a reprint. No physical printer or driver has been tested. |

Next, hold and resume an unpaid order without affecting the sales total. [v0.2 verification](../00-index/working-agreement.md) on the owner's LAN is still open. Use isolated sample data.
