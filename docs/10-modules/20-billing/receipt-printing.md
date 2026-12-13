# v0.1.7 · Find and print an existing receipt

**BILL-001** — A trusted counter operator can open the original cash receipt by number or choose the latest completed sale today. Only a person's click on **Print receipt** opens the browser's print dialog.

| Manual path | Prompt through Ask AI | Expected result |
| --- | --- | --- |
| After confirming cash, view the receipt | Show the latest receipt | The most recent sale number today, items, service, date and paid amount. |
| In Sales → Receipts enter 0001 and select #0001 | Show receipt #0001 | The saved receipt, including previous prices and branding where recorded. |
| Open the saved receipt and choose Print receipt | Print receipt #0001 | Both paths require **Print receipt**. Choose the system printer, save a PDF or cancel. |

**BILL-002** — No payment command runs during a lookup, print or reprint. The prompt classifier can request a receipt lookup. The application extracts one explicit number or “latest” from the user's text and reads today's sales in India Standard Time. It shows a message for missing records. The assistant never invents a number or silently prints. If AI is unavailable use **Sales** directly.

**Print verification** — Use the paper supported by the installed driver. The CSS targets a 72 mm column on 80 mm paper and centres the same column on a larger sheet. Disable extra browser headers and footers if needed. Check the system queue before retrying a job. There is no automatic printing, printer status, kitchen ticket routing or direct hardware command in this version.

The [browser checks](../../../tests/print.spec.ts) exercise print actions, cancellation boundaries and long receipt layout. [Lookup checks](../../../tests/receipt-intent.test.ts) cover missing records, false IDs and other dates. Confirm the rupee glyph, long names, paper width and footer on real equipment before any use beyond a demo.

## BILL-003 · View a paid sale on A4

In v0.1.20, open a paid receipt and choose **View invoice** or ask “Show the latest invoice” or “Print invoice #0001”. Verify the same receipt number, IST date and time, order type, line quantities, unit prices, amounts and total. Use **View receipt** to return to the thermal layout.

Only **Print invoice** requests the system dialog. Choose A4 or Save as PDF. Enable background graphics and disable browser headers and footers for the closest match. If the logo fails to load, reopen the sale to retry or explicitly choose **Print without logo**. Check the queue before printing again. Try two prints and verify that Sales stays unchanged.

The [branding settings](../../09-core/configuration/branding.md) and contact details are recorded at checkout. A retry reads the same saved snapshot. Legacy sales with missing settings use the built-in default layout and only the contact details recorded at that time. This demo uses “Walk-in customer” for anonymous sales. It issues no GST tax invoice, creates no separate invoice sequence and makes no changes to paid orders. Verify the [browser tests](../../../tests/invoice.spec.ts) and try both formats on the intended printer.
