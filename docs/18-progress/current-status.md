# v0.1.13 · Plan a bread batch

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Use **Batches** or **Ask AI** to [plan ten packets](../10-modules/12-batches/planning.md) and review ingredients and projected expiry.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 699 Vitest and 70 Chromium tests passed. Covered concurrent retries, response loss, stale versions, midnight and navigation at 12 screen widths. |
| Isolated counter | A simulated default model proposed ten Sourdough Loaf packets for 13 December. Saving preserved 20 December as the projected expiry and four recipe ingredients across a restart. Four sales still totalled ₹590. |
| Upgrade | An isolated v0.1.3 database was opened with the v0.1.13 store. Settings and a ₹180 receipt survived repricing. A second sale, restarts and retries preserved exactly ₹370 across two receipts. |
| Pending trials | A physical scanner, printer, the owner's LAN model and [practice shift checks](../00-index/working-agreement.md) remain unverified here. |

## Working releases

| Version | Git revision | Try it |
| --- | --- | --- |
| 0.1.4 | `57fac03` | Review an order by prompt, then correct it by tapping. |
| 0.1.5 | `b386f35`, `8550da7` | Manage menu items and recheck prices before payment. |
| 0.1.6 | `20965e3`, `46b34a9` | Compare product sales. Try an incomplete or conflicting order request. |
| 0.1.7 | `a44afd4` | Reopen a receipt and print through the system dialog. |
| 0.1.8 | `68089cb` | Hold and resume an unpaid order by name. |
| 0.1.9 | `4e2f189` | Review ingredient suggestions and versioned weight changes. |
| 0.1.10 | `acd0d35` | Test the default model using eight isolated sample requests. |
| 0.1.11 | `ab44b0f` | Assign a barcode and scan it in the counter search. |
| 0.1.12 | `b86a35e` | Ask for a change from any page and review it in the relevant module. |

Next, use an internal barcode to reopen and print an existing plan. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
