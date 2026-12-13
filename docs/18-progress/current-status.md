# v0.1.15 · Recover an interrupted hold

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. If the server reply is lost, choose [Retry hold](../10-modules/19-orders/held-orders.md) in the same tab.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite and 17 Chromium tests passed for hold recovery, checkout and routing. Both failure before saving and reply loss after saving were exercised. |
| Isolated counter | After the server saved Table 4, its reply was dropped. Reload and retry recovered the same hold. A later ₹60 bread sale used a fresh ID, preserving the saved coffee. |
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
| 0.1.13 | `d4f7b64` | Plan 10 packets with a dated snapshot of the approved recipe. |
| 0.1.14 | `eba6ca1` | Open an internal plan by barcode and print it. Code 39 decoding passed on 80 mm and A4 PDFs at 203 and 300 dpi. |

Next, reserve a resumed order during cash confirmation. Avoid opening the same order for payment in two windows. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
