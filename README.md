# Aurvenik · v0.1 counter demo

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

## Data and local AI

- Use sample data only. This version assumes one trusted operator. It has no staff login, tax invoicing or physical payment processing. Keep the server on loopback.
- A single server owns the embedded PostgreSQL directory at `.aurvenik/data`. Set `AURVENIK_DATA_DIR` to a fresh directory before launch for a separate exercise. Stop the first process before switching data directories. Sales roll over at midnight in India. Set `PORT` to change ports.
- **Ask AI** offers a direct sales lookup without a model. To enable natural language, set both `OLLAMA_URL` and `OLLAMA_MODEL` in the server process environment before launch. Use a loopback or private IP endpoint and the name of a locally installed model supporting structured JSON. On the Ollama host, set `OLLAMA_NO_CLOUD=1` and restart the daemon. Use a trusted network.
- Try “What are today's sales?” The model classifies the prompt. The app reads the figures from the same sales operation as the screen. An invalid or unavailable response never initiates a payment or forwards the request to a cloud provider.

## Verify

| Command | Checks |
| --- | --- |
| `pnpm lint` | TypeScript lint and unit size warnings |
| `pnpm build` | Type checking and production UI bundle |
| `pnpm test` | Database, checkout API and simulated model responses |
| `pnpm test:e2e` | Desktop and mobile browser flows with isolated sales |

For browser tests, use system Chromium on Linux, set `CHROMIUM_EXECUTABLE_PATH`, or run `pnpm exec playwright install chromium` once. The test database lives in a temporary directory.

[Product vision](docs/PLAN.md) · [Architecture](docs/TECHNOLOGY-ARCHITECTURE.md) · [Checkout brief](docs/10-modules/18-pos/v0.1-counter-sale.md) · [Progress](docs/18-progress/current-status.md)
