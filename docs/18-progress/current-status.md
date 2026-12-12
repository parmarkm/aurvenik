# v0.1 · Counter sale

**12 December 2026 · Development demo** — [Launch instructions](../../README.md) · [Acceptance brief](../10-modules/18-pos/v0.1-counter-sale.md)

The first working version covers a cash sale on one local counter. The starting documentation revision was `32c24dd`. Use the same checkout demonstration for the next change.

| Check | Evidence |
| --- | --- |
| Build and dependencies | Frozen install, lint, strict TypeScript and Vite build passed with Node 24 and pnpm 11.25.0. |
| Business operations | 24 Vitest checks passed across store, API and assistant. Tests include simultaneous retries, request conflicts, rejected products and the Indian day boundary. |
| Browser | Two Chromium tests passed. Desktop checkout recovered a lost response after reload. Mobile search, quantity correction, cancellation and direct lookup worked with AI disabled. |
| Process restart | Stopped and restarted Fastify with the same test data. A retry still returned one ₹180 sale. A new purchase brought the total to ₹360. A second server could not open the active directory. |
| Local model | Adapter tested with simulated Ollama replies only. No live LAN model was configured. |

**Next task** — Verify the read-only query on the owner's LAN model against the displayed amount and count. Include an unsupported request and disconnect the model to confirm that manual checkout remains available. Record the model, prompts, outcomes and latency before calling v0.2 complete.

The [practice and live rollout checks](../00-index/working-agreement.md) remain open. No live payments, physical hardware, multi-user trials or customer data were involved.
