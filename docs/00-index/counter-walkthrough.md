# Try the counter on your machine

Use **practice data** and one operator. The counter saves changes. If you already use the sample database, write down the opening sales total and order count. The amounts below assume the sample menu still charges ₹120 for Cappuccino and ₹60 for Sourdough Loaf.

[Ask AI on a phone](../05-ux-design/counter/ask-ai-mobile.png) · [Order review](../05-ux-design/counter/order-review.png) · [Saved bread plan](../05-ux-design/counter/batch-plan.png)

## Update and check the model

Stop the local process with Ctrl+C. From a checkout on `main`, run the following.

```sh
git pull --ff-only
pnpm dev:demo
```

For a first installation, follow [Run locally](../../README.md#run-locally) first. Create your owner account or sign in before starting. The separate demo on port 3001 receives 12 loaves with seven days of shelf life, 180 g Coffee beans and 1,200 g Milk once. A single sample cappuccino uses 18 g of beans and 120 g of milk. For a fresh run on a Mac, use `AURVENIK_PRACTICE_ROOT="$(mktemp -d)" pnpm dev:demo`. This separates sales and settings. Configure AI in that new directory before testing prompts. Keep using the same data directory to verify restarts.

Open **Settings → AI → Test AI workflows**. Choose **Run all checks**. Each sample goes to the saved model endpoint. Expected results and elapsed seconds appear beside each sample. If one fails, record its name and displayed message and retry just that sample. The tests cannot amend your menu, sell items or print.

## Try one order from start to finish

| Step | Use the screen or type into Ask AI | Verify |
| --- | --- | --- |
| 1 | Select **Take an order** in Ask AI, then send. Or tap two cappuccinos and one loaf and choose Takeaway. | The prompt shows ₹300 before **Apply to order**. The basket should then show ₹300. |
| 2 | Tap minus once beside Cappuccino, or choose **Correct a quantity** and send. | The basket contains one coffee and one loaf for ₹180. |
| 3 | Hold the order as Table 4. Try **Hold an order** or open **Held orders**. | Check the label and confirm once. The basket clears. Sales are unchanged. |
| 4 | Ask “Print kitchen ticket for Table 4” or click the chef hat next to the saved order. | Confirm the two items and takeaway service. Printing is optional. Close the ticket. |
| 5 | Ask “Resume Table 4” or select the saved order, then confirm. | Review the two lines and the ₹180 total. |
| 6 | Choose **Charge** and **Confirm cash** once for this practice sale. | Check the receipt. **Sales** increases by exactly one order and ₹180. No money moves. |
| 7 | Ask “Tell me the total sales today” and “Give me the product by sales for today” separately. | Compare the total and order count with **Sales**, then check the ₹120 and ₹60 increases in **Products**. |
| 8 | Temporarily turn off **Enable AI**, save, and return to the register. Add and clear an item manually, then view Sales. Restore your saved AI setting. | Cashier controls still work and the sales total stays the same. For a real outage trial, repeat when the configured endpoint is unavailable. |

![The ₹300 takeaway proposal awaits approval. The current basket is still empty.](../05-ux-design/counter/order-review.png)

If a save reply is lost, **retry the existing operation** in the same tab. Check Sales and Held orders before starting again. Never collect cash again during a retry.

## Try the bakery without saving changes

- Choose **Adjust a recipe** in Ask AI. On an unchanged sample Pineapple Cake, the Egg line starts at 250 g. Verify 300 g in the suggestion. Choose **Review recipe**, then close it.
- Choose **Plan a batch**. Review the ten packets, date in India and projected expiry seven days later. Check the ingredients and close the review. To test the internal Code 39 barcode, deliberately save one plan and [open the ticket](../10-modules/12-batches/planning.md).
- An interval of seven days is an example supplied by the operator. The sample shelf life and [recipe quantities](../10-modules/06-recipes/recipe-quantities.md) need independent verification. New sample loaves have a yield of one. For a recipe saved without a yield, enter its actual yield before planning. Keep the exercise separate from retail labelling and stock movements.

![An internal ticket showing ten packets, projected expiry, ingredient details and Code 39 barcode](../05-ux-design/counter/batch-plan.png)

## Evidence before moving on

Record the app version, sample results, any mismatch between the model and screen, and the exact step where it occurred. Keep keys and customer data out of reports. A passing sample run does not replace an actual LAN sales comparison, outage test, device trial or the [rollout decision](working-agreement.md).
