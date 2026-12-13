# v0.1.12 · Ask AI from any page

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. In **Sales**, choose **Ask AI** and type “Add one sourdough loaf”. The counter opens a review using the unpaid basket. Confirm only after checking the proposed total. [Prompt examples](../07-ai/ask-aurvenik.md).

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 620 Vitest tests and 62 Chromium tests passed. Cancelling a request prevented late navigation. Declining to discard unsaved settings preserved the draft. |
| Isolated counter | Four coffees at ₹480 remained in the unpaid basket. Asking from Sales proposed ₹540. Applying added the loaf. Four paid receipts still totalled ₹590. The simulated HTTP server received 23 chat requests using the default alias across the full exercise. |
| Upgrade | A separate v0.1.3 database with settings and a ₹180 receipt was opened with the v0.1.10 store. After repricing and a second sale, two restarts and retries preserved exactly ₹370 across the two receipts. |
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

Next, plan a bread batch using today's date and an approved recipe. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
