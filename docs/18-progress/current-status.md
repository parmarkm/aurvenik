# v0.1.4 · Take an order by tap or prompt

**13 December 2026 · Development demo** — [Start the counter](../../README.md) with `pnpm dev`. Open [Order with AI](../10-modules/18-pos/ai-order-draft.md) beside the search field. The cashier can apply a proposed basket, correct it by either method and confirm cash separately. For setup, see [API configuration](../07-ai/02-providers/api-configuration.md).

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript and Vite passed. 171 Vitest tests and 18 Chromium tests passed, including tap-to-prompt, prompt-to-tap, ambiguous items, stale reviews and manual checkout during AI errors. |
| Isolated counter and simulated HTTP model | Two cappuccinos and a loaf for takeaway produced ₹300. A prompt corrected the total to ₹180. Daily sales stayed zero until cash confirmation. The sales question then returned ₹180. After restart, the next manual sale brought the day to ₹360. All three calls used the default alias. |
| Owner's LAN | The owner reported that AI was working in v0.1.3. Model accuracy and latency for these new prompts and the live sales comparison remain unverified. |

The [v0.2 checks](../00-index/working-agreement.md) stay open. The counter still uses a fixed menu. Next, pair manual product edits and AI proposals with one persistent, versioned menu. No physical equipment, payment gateway or customer data was used.
