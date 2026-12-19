# Technology and integration decisions

**Architecture baseline for one business and up to three users.** Keep one local application and one source of business records. Give each feature a narrow interface so it can be built and tested independently inside that application.

### First runnable boundary

The [counter sale](10-modules/18-pos/v0.1-counter-sale.md) uses one Fastify process serving a React build. Drizzle connects to PGlite, embedded PostgreSQL with a single connection and a private, persistent directory. This keeps the sample counter runnable without a separate database service. The server locks its data directory. Checkout transactions save one immutable receipt per operation ID, including the price snapshots and the request fingerprint. Today's report uses the outlet's local day in Asia/Kolkata.

The service binds to loopback by default. Both the regular and practice counters require [staff accounts](00-index/staff-accounts.md). An empty directory permits first-owner creation on the counter computer. Each authenticated session carries an HttpOnly cookie and a separate context identifier that prevents requests from stale tabs from changing another operator's records. Switching verifies the target account, rotates the session and reopens its permitted workspace. Database changes and the signed-in operator's activity share one transaction.

For a [made-to-order sale](10-modules/08-inventory/materials-workspace.md), checkout checks the saved recipe and available materials before cash review. At settlement it computes the current eligible lot picks, writes the sale and records the picks together. A receipt replay runs before any new allocation. Finished goods already charged to a batch use only the existing outlet allocation. Supplier payments and credits attach to a saved invoice, while a return additionally posts a lot-specific stock movement. These workflows use the existing database and permissions.

A [local background check](17-decisions/009-background-intelligence.md) runs in this same process, with one transaction for daily [forecast evidence](17-decisions/008-forecast-learning.md) and the latest report. It uses the production and inventory calculations without going through a model. The authenticated Dashboard and its prompt read the same report.

The remaining architecture describes the target system. Test simultaneous terminals, database recovery and physical devices before rollout.

## How a request travels

```text
Manual editor ──────────┐
                        ├──→ Validate → Preview → Confirm → Save once
Prompt → LAN model ─────┘                                      │
                                                               ↓
                                                      Queued print job
                                                       (if requested)
                                                               ↓
                                                       Worker → Printer
```

The diagram shows a change that requires approval. Both entry points use the same permissions, rules and transaction. The application supplies the signed-in user, outlet, clock and allowed actions. Only committed results can be reported as saved.

## Technology choices

| Part | First choice | Boundary |
| --- | --- | --- |
| Interface | React, TypeScript, Vite, Tailwind and accessible Radix components | One responsive UI for keyboard, touch and scanners. Provide a contextual prompt and editable preview alongside normal controls. |
| Local application | Node.js LTS, Fastify and Zod | Serve the UI and authenticated API on the LAN. Use server-sent events for live updates and reload current records after reconnecting. |
| Modules | TypeScript packages in a pnpm workspace | A module owns its writes. Other modules use its public operations. Keep optional integrations outside the core sale. |
| Data | PostgreSQL and Drizzle | Use transactions, unique constraints, version checks and precise quantities and money. Encrypt backups on a separate device and test restores. |
| AI | [Configured local or LAN API](07-ai/02-providers/api-configuration.md) with a server-selected default model | Discover the route and authentication requirements. Keep keys on the server. Both direct module prompts and [Ask AI](07-ai/ask-aurvenik.md) reach the same operations. |
| Hardware | Local print worker, system drivers, optional Electron desktop bridge and bwip-js | Pair each printer with a route and a paper template. A tablet can request a print through the local server. |
| Tests | Vitest, disposable PostgreSQL data and Playwright | Test rules in isolation, race conditions against a real database and user flows through the browser. Verify physical output separately. |

Target Windows, Linux and macOS hosts and modern desktop and mobile browsers. The server can share a machine with the LAN model. Measure model latency under load before committing to that arrangement. Cloud hosting is optional.

## From language to an action

Each module registers a small set of business operations. Each entry describes its input schema, permission, handler, result and confirmation policy. Expose only the relevant operations to the model. Keep internal helper functions private.

1. The model proposes an operation and arguments using tool calling or structured output. Treat the result as untrusted. Reject unsupported operations and invalid arguments.
2. Resolve real records locally. If the cake size is ambiguous, ask for the size. A valid schema alone cannot identify the right cake.
3. A read uses an approved reporting function. For daily sales, the application defines the business day, refunds, tax and grouping. Show its figures directly. Never execute model-generated SQL.
4. A change produces a preview. Bind confirmation to the user, resolved record, version and exact proposed change. A changed proposal requires a new preview.

Use local inference by default. Send data to an external provider only when configured and permitted for those data fields. A local failure must never silently forward a private request. Keep manual operations available if both providers fail.

## What happens when a request repeats

The application creates an operation ID once per intended command and retains it through reconnects. Store the authorized user, outlet, action and a fingerprint of the validated input alongside the ID. An identical prompt alone cannot distinguish a retry from a second legitimate purchase.

| Situation | Required result |
| --- | --- |
| First confirmed submission | Recheck access. Claim the scoped operation ID under a unique database constraint. Check the approved version and write the change, audit record, result and any queued job in one transaction. |
| Same ID and same input after commit | After authorization, return the stored result, even if the record has since changed. Do not rerun the update. |
| Same ID arrives concurrently | Let one transaction claim it. The other waits for the outcome or reports that it is pending. |
| Same ID with different input | Reject the conflict. Never apply the new payload under the old approval. |
| New command against a stale version | Leave the record unchanged. Show the current values and request a new decision. |
| Transaction rolls back | No partial stock movement, audit of success or print job survives. Retry with the original ID. |

## Bread production and label printing

Preparing ten bread packets produces a plan. Recording completed production is a distinct command. Use the approved recipe version for consumption and ingredient declarations. Check the requested expiry against the product rules. Persist a unique label job with the completed batch. Generate barcodes from the persisted identifiers.

Use installed printer drivers for rendered documents. Test ESC/POS for compatible receipt printers and ZPL or TSPL for compatible label printers. Start scanners in keyboard mode. Test the actual paper dimensions, glyphs, scanner input and barcode readability.

If a printer disconnects after accepting a job, Aurvenik may be unable to tell whether paper came out. Mark delivery uncertain and offer an explicit reprint of the existing label. Never record a second batch to recover a print.

Return to the [development plan](PLAN.md).
