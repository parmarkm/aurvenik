# v0.1.47 · Activity log

A signed-in administrator can open **Workspaces → Activity log** to see who made a change and when. **Related records** follows a batch, receipt, operation or transaction across the log. Use **Refresh** for recent changes and **Load older changes** for the next 25.

| Search | Ask AI | Expected result |
| --- | --- | --- |
| Leave blank | Show activity log | Newest committed changes first |
| Batch #1 | Show activity for batch 1 | Linked events for batch 1, including reservations and movement |
| Receipt #5 | Show activity for receipt 5 | The matching cash sale |
| by sam | Show activity by sam | Changes made by the signed-in operator sam |

The prompt opens the same read-only workspace locally, even if the configured model is offline. The model receives no history. Manual search also accepts literal text such as a product name. Cashiers, chefs and unsigned demo sessions cannot read this log.

## Recording rules

- The [write boundary](../../../server/store/activity/context.ts) supplies authenticated identity, server time and a transaction ID. [Database triggers](../../../server/store/activity/index.ts) record the change within that transaction. A rollback removes both. An exact replay or unchanged update adds no event.
- The log covers cart reservations, recovery and release, holds, payment claims, cash sales, menu and recipe revisions, production, purchases, transfers, replenishment, waste, materials, shortages, closing, staff access changes, settings and logo uploads. A transaction can link several changes.
- Entries summarize selected fields. Photos, credentials, hold names, raw settings and private waste notes stay out of the log. Administrators can see a cart release reason. Keep personal information and secrets out of free text. Obvious credential terms are masked as a precaution.
- History starts on upgrade. Earlier changes have no invented actor or timestamp. Local demo writes use `local-demo`. The app has no edit or delete endpoint for activity. This local log does not protect against direct database changes.
- For a new business write, use `write(db, ...)` and add a projection for the changed record. Verify the operation, links, identity, rollback and replay before release.

[Access and history tests](../../../server/activity.test.ts) · [Transaction tests](../../../server/store/activity/transaction.test.ts) · [Browser test](../../../tests/activity.spec.ts)
