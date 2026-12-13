# Local LiteLLM gateway · v0.1.2

This historical brief is superseded by [AI API configuration](api-configuration.md).

**Outcome** — The operator can select the LiteLLM gateway already running on the Aurvenik host, verify a model, and ask for today's sales without sharing a key with the browser.

| Task | Contract | Repetition and evidence |
| --- | --- | --- |
| AI-001 | Settings → AI → LiteLLM → Test connection reads `GET /model/info` from `http://127.0.0.1:4000`. Return model names and any advertised token limits. | Reads leave settings and sales alone. Reject credentials, destination overrides and redirects. Check missing keys, denied requests and invalid replies. |
| AI-002 | Test model sends one fixed example to `POST /v1/chat/completions` and checks for the exact approved operation. | No sales query or settings write. A model list alone cannot pass this check. |
| AI-003 | Save the selected provider. Both the test and Ask AI use only the `default` alias. Ask AI uses the existing local sales read only for `sales.today`. | Saving twice has one effect. Legacy configurations keep using Ollama. Unsupported requests, a missing default and malformed answers never trigger a sale or a sales read. |

Only the server reads `~/.config/ai-stack/lan-litellm-key`. The browser cannot specify a different key file or destination. The gateway controls where its aliases send prompts. Use a route you have verified as local and disable any external fallback there. Aurvenik sends the question and classification instructions only.

The owner reported five names via authenticated discovery. Only the gateway decides what serves `default`. Never select a concrete model, infer the loaded model from the list or fall back to another alias. The advertised 32,768 input tokens on `default` describe a limit. Only the gateway operator can confirm which model is loaded. Local tests simulate the gateway. The [live model trial](../../00-index/working-agreement.md) on the host is a separate check.

Verify with `pnpm test` and `pnpm test:e2e`. The scope includes the provider adapter, settings UI/API and read-only classification. Exclude key entry, provider installation, changing gateway configuration, arbitrary queries and business writes.
