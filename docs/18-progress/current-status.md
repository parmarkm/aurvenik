# v0.1.1 · Counter settings

**12 December 2026 · Development demo** — [Launch instructions](../../README.md) · [Settings brief](../09-core/configuration/counter-settings.md) · [Checkout brief](../10-modules/18-pos/v0.1-counter-sale.md)

Open **Settings** to configure General, AI and Receipts on one local counter. The previous checkout revision was `451b1be`. Continue to use the same cash sale demonstration after each change.

| Check | Evidence |
| --- | --- |
| Build and dependencies | Frozen install, lint, strict TypeScript and Vite build passed with Node 24 and pnpm 11.25.0. |
| Business operations | 52 Vitest checks passed across store, API and assistant. They cover duplicate checkouts, independent settings, validation, model discovery and receipts saved by the earlier version. |
| Browser | Six Chromium tests passed, including a lost checkout response, mobile model selection, current basket preservation and recovery from settings load and save failures. |
| Process restart | All three sections survived a Fastify restart. Retrying returned the original ₹180 receipt with its original name and address. A new purchase with the model offline used the new details and brought the total to ₹360. |
| Local model | A simulated Ollama HTTP server supplied the model list and classified a sales question. The screen and assistant agreed on one ₹180 order. No live LAN model was configured. |

**Next task** — Verify the read-only query on the owner's LAN model against the displayed amount and count. Include an unsupported request and disconnect the model to confirm that manual checkout remains available. Record the model, prompts, outcomes and latency before calling v0.2 complete.

The [practice and live rollout checks](../00-index/working-agreement.md) remain open. No live payments, physical hardware, multi-user trials or customer data were involved.
