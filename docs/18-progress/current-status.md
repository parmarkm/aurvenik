# v0.1.11 · Barcode entry

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Assign a numeric code to a menu item. Focus the POS search, then scan or type the code and press Enter. See [device checks](../10-modules/14-barcodes/counter-scanning.md).

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript and Vite passed with 555 Vitest and 56 Chromium checks. Leading zeros, duplicate codes, consecutive scans and an unavailable product were exercised. |
| Isolated counter | A simulated default model proposed assigning 00123456 to Cappuccino. After approval and restart, two keyboard scans produced ₹240. A reviewed prompt added two more for ₹480. Paid sales stayed at ₹590. |
| Upgrade | A separate v0.1.3 database with settings and a ₹180 receipt was opened with the v0.1.10 store. After repricing and a second sale, two restarts and retries preserved exactly ₹370 across the two receipts. |
| Pending trials | A physical scanner, printer, real model reliability and [practice shift checks](../00-index/working-agreement.md) are unverified. |

Next, let the top-level **Ask AI** open the relevant action preview from any page. Continue using isolated data and one trusted operator.
