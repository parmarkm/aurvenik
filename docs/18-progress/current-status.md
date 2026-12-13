# v0.1.20 · Business logos and A4 invoices

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Use **Settings → Branding → Use Nu'Ark preset** to review the [supplied design](../09-core/configuration/branding.md). Save the design, make a practice sale and select **View invoice**. Try “Show the latest invoice” with Ask AI. This is a walk-in demo without tax calculation.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 896 Vitest tests and 96 Chromium tests passed. Browser checks covered desktop and mobile, two different uploads, pre-upload validation, failed upload recovery, AI drafts, print isolation and a missing logo. |
| Isolated counter | A simulated default API previewed the preset and a colour change. The cashier adjusted the draft manually and saved. A ₹530 A4 PDF and 80 mm receipt agreed. After another ₹60 sale, resetting branding and restarting left both sales and their distinct logo references intact. The latest invoice opened by prompt. A 100-line PDF contained every item once and repeated the headings on all seven pages. |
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

Next, check the approved logo sizes on the intended A4 and thermal printers and compare a prompt with Sales using the owner's LAN model. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
