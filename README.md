# Aurvenik · v0.1.2 counter demo

Practice a cash sale, reopen the receipt and check today's takings. The counter uses a fixed sample menu and stores sales on the machine running Aurvenik. No payment provider, printer or AI model is needed.

## Run locally

Use Node.js 24 and pnpm 11.25.0. From the repository root, install once and start the counter.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the address printed in the terminal. The default is loopback on port 3000. Stop with Ctrl+C. Run `pnpm dev` again after source changes. It builds the UI and starts Fastify. To reuse an existing build, run `pnpm start`.

## Try the first sale

1. Add two **Cappuccinos** and one **Sourdough Loaf**. Tap minus once beside Cappuccino. On a phone, tap **View order** first.
2. Check **₹180**, then choose **Charge** and **Confirm cash**. Check the receipt and start a **New order**.
3. Open **Sales**. Select the receipt to reopen it. Restart the app and check the sale is still there.
4. Repeat the same purchase intentionally. On a fresh counter, the day's sales should now be ₹360.

If the response is lost, use **Retry checkout** in the same tab. This reuses the original request ID even after a page refresh. Closing that tab can lose the pending ID. Check **Sales** before entering another order. Unconfirmed carts are temporary.

## Configure your counter

Open **Settings** beside **Sales**. Each section has its own **Save changes** button. Saved settings stay in the local database after a restart.

- **General** sets the business name, contact details and default order type. An order already in the basket keeps its current type.
- **Receipts** lets you preview the footer and choose whether to show contact details. Previous receipts keep the details recorded at checkout.
- **AI** lets you connect through LiteLLM, use Ollama directly or turn off prompt handling. **Ask AI → AI settings** opens the same page.

### Connect to the default model through LiteLLM

Use this option when the LiteLLM container exposes port 4000 on the same computer as Aurvenik.

1. Make sure the user running Aurvenik can read `~/.config/ai-stack/lan-litellm-key`. Keep this file private. The backend reads it on each request and sends it only to `http://127.0.0.1:4000`.
2. In **Settings → AI**, choose **LiteLLM** and select **Test connection**. This checks for the `default` alias and displays its input limit when available.
3. Choose **Test model**. The app sends a sample question and checks that the reply identifies the correct sales lookup. The test has no access to sales records.
4. Turn on **Enable AI**, select **Save changes**, then try “What are today's sales?” in **Ask AI**. Compare the result with **Sales**. For an unsupported request, try “Change my cake recipe” and verify the order stays unchanged.

Aurvenik always requests the `default` alias when using LiteLLM. The gateway decides which model serves it. A list of routes cannot tell you which model is in memory. If you need a local, already-loaded model, verify that routing on the gateway before testing. If `default` disappears, Aurvenik stops before sending the question. Use **View today’s sales directly** to continue.

### Connect to Ollama directly

1. Run Ollama with a locally installed model that supports structured JSON. On the Ollama host, set `OLLAMA_NO_CLOUD=1` and restart the daemon. Use a trusted network.
2. In **Settings → AI**, choose **Ollama**. Use `http://127.0.0.1:11434` if Ollama runs on the Aurvenik host. For another computer on the LAN, enter its private IP and port.
3. Select **Test connection** to check the installed models. This sends no sales data and leaves the saved configuration unchanged. Choose a listed model, turn on **Enable AI** and **Save changes**.
4. Open **Ask AI** and ask “What are today's sales?” Compare the total and order count with **Sales**. The model classifies your question. Aurvenik reads the figures from the same operation as the Sales screen. If Ollama is offline, use **View today’s sales directly**.

Existing settings without a provider keep using Ollama. New installations can use `OLLAMA_URL` and `OLLAMA_MODEL` as initial defaults. Your first save in **AI** takes precedence over both variables, including when you disable the assistant. Direct cloud connections and printer setup are outside this release.

## Local data

- Use sample data only. This version assumes one trusted operator. It has no staff login, tax invoicing or physical payment processing. Keep the server on loopback.
- A single server owns the embedded PostgreSQL directory at `.aurvenik/data`. Set `AURVENIK_DATA_DIR` to a fresh directory before launch for a separate exercise. Stop the first process before switching data directories. Sales roll over at midnight in India. Set `PORT` to change ports.

## Verify

| Command | Checks |
| --- | --- |
| `pnpm lint` | TypeScript lint and unit size warnings |
| `pnpm build` | Type checking and production UI bundle |
| `pnpm test` | Database, checkout and settings APIs, and simulated model responses |
| `pnpm test:e2e` | Desktop and mobile flows with isolated settings and sales |

For browser tests, use system Chromium on Linux, set `CHROMIUM_EXECUTABLE_PATH`, or run `pnpm exec playwright install chromium` once. The test database lives in a temporary directory.

[Product vision](docs/PLAN.md) · [Architecture](docs/TECHNOLOGY-ARCHITECTURE.md) · [Checkout brief](docs/10-modules/18-pos/v0.1-counter-sale.md) · [Settings brief](docs/09-core/configuration/counter-settings.md) · [LiteLLM brief](docs/07-ai/02-providers/litellm.md) · [Progress](docs/18-progress/current-status.md)
