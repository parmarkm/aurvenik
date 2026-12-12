# Counter settings · v0.1.1

**Outcome** — A trusted operator can configure the counter from Settings on the host machine. No terminal edits are necessary. These settings apply to one local installation.

| Task | Change | Acceptance check |
| --- | --- | --- |
| SET-001 | Save General, AI and Receipts independently in the sales database. | Only the selected section changes. Repeating a save or restarting preserves the effective settings and sales. |
| SET-002 | Choose the default service and set business details. | A new order starts with the saved service. An order already in progress keeps its original service and items. |
| SET-003 | Preview the receipt contact details and optional footer. | A new receipt uses the saved values. Retries and old receipts retain their original details. |
| SET-004 | Enable or disable Ollama and select the local server and model. | Test the draft connection without saving or sending sales. Refuse public servers, credentials and cloud model tags. The next question uses the saved choice without restarting. |

Settings require manual edits. The assistant can only look up today's sales. The model list check verifies access to Ollama. The separate live question check in the [working agreement](../../00-index/working-agreement.md) still applies.

Keep the demo on loopback. Staff permissions, changing accounting currency or time zone, cloud providers and hardware configuration remain separate features.
