# v0.1.3 · AI API configuration

**13 December 2026 · Development demo** — [Launch instructions](../../README.md) · [API setup brief](../07-ai/02-providers/api-configuration.md) · [Settings brief](../09-core/configuration/counter-settings.md) · [Checkout brief](../10-modules/18-pos/v0.1-counter-sale.md)

Open **Settings → AI**, enter a URL and port, then select **Test connection**. The counter detects supported API routes and asks for a key when needed. **Test model** checks the server's default with a sample sales question. This replaces the provider picker in local revision `fd627dd`.

| Check | Evidence |
| --- | --- |
| Build | Frozen install, lint, strict TypeScript and Vite build passed with Node 24 and pnpm 11.25.0. |
| Automated checks | 128 Vitest checks passed. They cover server discovery, credential isolation and rotation, validation, upgrades from earlier settings, the default model and checkout. |
| Browser | 11 Chromium checks passed, including mobile setup, a missing default, clearing secrets on address changes and rechecking a saved connection. |
| Local HTTP simulation | Two simulated APIs used separate credentials. The first recognized a fixture key on port 4000. A second port prompted for its own key and worked after restart. All five inference requests used `default`. The sales lookup returned ₹180, an unsupported question was refused and removing `default` stopped further inference. Manual checkout brought sales to ₹360. |
| Owner’s server | The owner’s discovery command returned five model names, including `default` and its 32,768 input tokens. The model in memory and live inference remain unverified. |

**Next task** — On the owner’s machine, check the API at `http://127.0.0.1` on port `4000`, test the model and compare **Ask AI** with **Sales**. Record outcomes and latency. Avoid disrupting other users of the API.

The [v0.2 live model and rollout checks](../00-index/working-agreement.md) remain open. No live payments, physical hardware, multi-user trials or customer data were involved.
