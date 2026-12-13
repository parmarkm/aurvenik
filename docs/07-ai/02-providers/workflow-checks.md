# Test the saved model with practice prompts

**AI-010** — After setting up and saving the [API connection](api-configuration.md), an operator can check how the selected model handles actual Aurvenik requests. Open **Settings → AI → Test AI workflows**. Select the play icon beside a sample to run one check. **Run all checks** sends twelve prompts in order. Closing the settings page or selecting **Stop after this check** prevents further prompts in that run. An active API request can finish.

The counter measures elapsed seconds per request, including discovery, network calls and validation. A pass means the request selected the expected operation and returned the expected application result for a fixed example. Compare several runs before relying on an unfamiliar model. A single pass says nothing about different wording, real items or future responses.

| Sample | Evidence to look for |
| --- | --- |
| Take an order | Two cappuccinos and a loaf, takeaway, ₹300 |
| Correct a quantity | One cappuccino and a loaf, still takeaway, ₹180 |
| Daily sales | One completed sale for ₹180 |
| Sales by product | ₹120 for coffee and ₹60 for bread |
| Change a price | Cappuccino priced at ₹130.25 in the proposed change |
| Hold an order | One proposed hold for Table 7 |
| Find a receipt | The sample takeaway receipt #0001, ₹180 |
| Adjust a recipe | The Egg line in the cake recipe changes from 250 g to 300 g in preview |
| Route an order | Ask AI selects the order editor for “Add one sourdough loaf” |
| Assign a barcode | Cappuccino receives code 00123456, retaining both leading zeros |
| Plan a batch | 10 Sourdough Loaf packets and a seven-day interval |
| Preview a kitchen ticket | Preview for Table 4, with no printing |

**Data boundary** — The browser sends a predefined sample ID. The server supplies the prompt and fictional data to the normal [application adapters](../../../server/assistant/evaluation.ts). Only the instructions and prompt go to the saved model API. No customer record, current menu, order, recipe or sale is needed. The checks cannot perform checkout, save a proposal or print. Results stay on the current screen.

**If a check fails** — Review the expected result. A mismatched or rejected proposal counts as a failure. A connection or response error stops the sequence. Recheck the API configuration, then try a single sample again. Manual workflows remain available.

This is a diagnostic tool. For [v0.2 acceptance](../../00-index/working-agreement.md), still compare a real local counter exercise against **Sales** on the owner’s installation and record how it behaves during a model outage.
