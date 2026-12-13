# v0.1.17 · Kitchen order tickets

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. [Hold a takeaway order](../10-modules/21-kitchen/held-ticket.md) as Table 4, then ask “Print kitchen ticket for Table 4”. Check the original quantities before printing.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 236 focused Vitest and 22 Chromium checks passed. The print layout showed all 100 items without prices or controls. A closed hold blocked printing. |
| Isolated counter | The simulated default API opened KOT #0001 with Table 4, takeaway and one cappuccino. The 80 mm PDF excluded prices. A second window was unable to collect cash while the first was confirming. Payment recovery preserved four sales totalling ₹590. |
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
| 0.1.15 | `83c5387` | Retry a hold with the original request after losing the reply or reloading the tab. |
| 0.1.16 | `b0280cc` | Reserve a resumed order for one payment window at a time. |

Next, extend the default-model checks to the new actions. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
