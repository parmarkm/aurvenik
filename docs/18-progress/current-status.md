# v0.1.2 · LiteLLM default route

**13 December 2026 · Development demo** — [Launch instructions](../../README.md) · [LiteLLM brief](../07-ai/02-providers/litellm.md) · [Settings brief](../09-core/configuration/counter-settings.md) · [Checkout brief](../10-modules/18-pos/v0.1-counter-sale.md)

Open **Settings → AI → LiteLLM** to check the gateway, test a sample question and save the provider. The previous settings version was `1bd88f9`. The existing direct Ollama configuration continues to work.

| Check | Evidence |
| --- | --- |
| Owner’s gateway | The owner’s authenticated discovery command returned five names, including `default` with a reported 32,768 input tokens. The underlying model and its load state remain unverified. |
| Build and dependencies | Frozen install, lint, strict TypeScript and Vite build passed with Node 24 and pnpm 11.25.0. |
| Business operations | 83 Vitest checks passed, including missing credentials, key rotation, alias restrictions, read-only classification, receipt history and duplicate checkout handling. |
| Browser | Nine Chromium checks passed, including mobile LiteLLM setup, a missing default alias, an unavailable key and recovery from a lost checkout response. |
| Simulated gateway | A temporary key file and an HTTP fixture exercised the complete browser and server flow. All three inference requests used `default`. The sample passed, the assistant returned ₹180 after a restart and an unsupported request left sales alone. Removing the alias stopped further inference. Direct lookup and checkout continued, bringing the total to ₹360. |

**Next task** — Test the default route on the owner’s machine. Compare the live sales answer with the counter and try an unsupported request. Record response times and outcomes. Verify manual operation during an outage without disrupting other users of the gateway.

The [v0.2 live-model check and rollout checks](../00-index/working-agreement.md) remain open. No live payments, physical hardware, multi-user trials or customer data were involved.
