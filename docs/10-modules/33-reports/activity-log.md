# v0.1.52 · Activity log

A signed-in administrator can open **Workspaces → Activity log** to see who made a change and when. **Related records** follows a batch, receipt, operation or transaction across the log. Use **Refresh** for recent changes and **Load older changes** for the next 25.

| Search | Ask AI | Expected result |
| --- | --- | --- |
| Leave blank | Show activity log | Newest committed changes first |
| Batch #1 | Show activity for batch 1 | Linked events for batch 1, including reservations and movement |
| Receipt #5 | Show activity for receipt 5 | The matching cash sale and any made-to-order recipe deductions |
| by sam | Show activity by sam | Changes made by the signed-in operator sam |

The prompt opens the same read-only workspace locally, even if the configured model is offline. The model receives no history. Manual search also accepts literal text such as a product name. Only the Owner role can read this log.

## Recording rules

- The [write boundary](../../../server/store/activity/context.ts) supplies authenticated identity, server time and a transaction ID. [Database triggers](../../../server/store/activity/index.ts) record the change within that transaction. A rollback removes both. An exact replay or unchanged update adds no event.
- The log covers cart reservations, recovery and release, holds, payment claims, cash sales, menu and recipe revisions, production, purchases, transfers, replenishment, waste, materials, shortages, closing, staff access changes, settings and logo uploads. A transaction can link several changes.
- Sign-in, account switches, sign-out and staff changes include the verified operator. A switch identifies both accounts. Role edits record the old and new access. Denied business requests by signed-in staff record the method and route without the payload or credentials. Search for “Access denied” or “Switched account”. Repeated denials represent distinct attempts.
- Material issues include the operator and reason. A supplier payment, credit or return links to its invoice. A café sale links the recipe movements and sale under the receipt number.
- Entries summarize selected fields. Photos, credentials, hold names, raw settings and private waste notes stay out of the log. Administrators can see a cart release reason. Keep personal information and secrets out of free text. Obvious credential terms are masked as a precaution.
- History starts on upgrade. Earlier changes have no invented actor or timestamp. Historical local demo records may still identify `local-demo`. New staff sessions identify each operator. The app has no edit or delete endpoint for activity. This local log does not protect against direct database changes.
- For a new business write, use `write(db, ...)` and add a projection for the changed record. Verify the operation, links, identity, rollback and replay before release.

[Access and history tests](../../../server/activity.test.ts) · [Transaction tests](../../../server/store/activity/transaction.test.ts) · [Browser test](../../../tests/activity.spec.ts)
