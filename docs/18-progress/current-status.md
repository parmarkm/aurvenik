# v0.1.34 · Counter and workspace navigation

**13 December 2026 · Practice build.** [Run locally and follow the shift](../../README.md#find-a-workflow) with `pnpm dev`. The cashier starts on the [counter](../05-ux-design/counter/checkout.png). **Workspaces** lists pages for the current role. Return via **Point of sale** with the cart, order type, search and category intact.

- **UX-034** covers navigation and visibility. Opening or dismissing the menu leaves records unchanged. Production controls appear before the printable plan. Completed batches show actual quantities, availability, **Transfers**, **Requests** and **Waste**. Night close explains the [account requirements](../00-index/staff-accounts.md) when submission is unavailable.
- **Verification** covers desktop and mobile navigation, keyboard dismissal, the sales and print regression suite, and a [three-account shift](../../tests/counter-shift.spec.ts) with the application server and an isolated database. A chef makes 10, the outlet accepts 7 and sells 5 for ₹300, the owner approves 1 damaged unit and the cashier counts 3 in the bakery and 1 at the outlet. A short count is flagged and a separate account signs. Repeat with `pnpm build` and `pnpm exec playwright test navigation.spec.ts counter-shift.spec.ts`.
- **Limits** include untracked products without a batch plan, cumulative material receipts, local demo permissions and a preview-only close without staff accounts. Scans use keyboard input and the photo uses a test file. The physical scanner, printer, camera and owner's AI endpoint still need a device trial. Next, check the prompt path for dispatch against the same transfer form.

# v0.1.21 · Receipt and invoice credit

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Open **Settings → Branding**, select **Use Nu'Ark preset** and choose **Receipt**. The [preview](../05-ux-design/counter/receipt-credit.png) places “Aurvenik by Auregrain” below the payment status and any merchant message. A custom business name remains at the top.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite and 25 focused Chromium tests passed. The tests covered both previews, checkout, AI lookup, legacy reprints, contact details, custom footers and multi-page invoices. |
| Isolated counter | A ₹300 sale produced a single 80 mm receipt PDF and a single A4 invoice PDF. Both ended with the same 7 pt credit, shown exactly once. The stored business name and order count were unchanged. |
| Upgrade | An isolated v0.1.3 database was opened with the v0.1.20 store. Settings and a ₹180 receipt survived repricing. A second sale, restarts and retries preserved exactly ₹370 across two receipts. |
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
| 0.1.17 | `9af5030` | Open and print the original saved kitchen ticket for an unpaid hold. |
| 0.1.18 | `8cc726b` | Test twelve default-model workflows using isolated examples. |
| 0.1.19 | `fa6e8c2` | Edit an AI example on mobile or desktop and follow the illustrated counter walkthrough. |
| 0.1.20 | `e6f8636` | Preview the Nu’Ark preset and print saved A4 invoices. |

Next, check the approved logo sizes on the intended A4 and thermal printers and compare a prompt with Sales using the owner's LAN model. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
