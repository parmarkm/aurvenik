# v0.1.10 · Test the configured AI model

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Once the saved API is enabled, open **Settings → AI → Test AI workflows**. Run one sample or the [eight checks](../07-ai/02-providers/workflow-checks.md) and review pass or failure plus elapsed seconds.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript and Vite passed with 490 Vitest checks and 47 Chromium tests. Mismatch, cancellation and loss of the API were exercised separately. |
| Isolated counter | All eight samples passed against a simulated API. Comparing menu, sales, recipes and holds before and after the run showed identical records. The full exercise used the default alias for 19 calls. |
| Owner's LAN | The new checks have not been run against the owner's model. No speed or accuracy claim is made for it. The real sales comparison and outage trial in the [working agreement](../00-index/working-agreement.md) remain open. |

Next, support keyboard-style scanning at the counter and barcode entry by prompt. Use practice data with a single trusted operator.
