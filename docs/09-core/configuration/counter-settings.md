# Counter settings · v0.1.20

**Outcome** — A trusted operator can configure the counter from Settings on the host machine. No terminal edits are necessary. These settings apply to one local installation.

| Task | Change | Acceptance check |
| --- | --- | --- |
| SET-001 | Save General, AI, Receipts and Branding independently in the sales database. | Only the selected section changes. Repeating a save or restarting preserves the effective settings and sales. |
| SET-002 | Choose the default service and set business details. | A new order starts with the saved service. An order already in progress keeps its original service and items. |
| SET-003 | Preview the receipt contact details and optional footer. | A new receipt uses the saved values. Retries and old receipts retain their original details. |
| SET-004 | Enable or disable AI and configure the local API. | Discover the API and its authentication requirements using the URL and port. Test the default model without sending sales or saving the draft. The next question uses the saved choice without restarting. |
| SET-005–007 | Preview and save a preset or custom branding. | Compare both document formats. Earlier receipts keep the design recorded at payment. |

For the current provider setup, see [API configuration](../../07-ai/02-providers/api-configuration.md). The [branding editor](branding.md) supports manual changes and reviewed AI drafts. The separate live question check in the [working agreement](../../00-index/working-agreement.md) still applies.

Keep the demo on loopback. Staff permissions, changing accounting currency or time zone, cloud providers and hardware configuration remain separate features.
