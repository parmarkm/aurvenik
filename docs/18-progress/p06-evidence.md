# P06 · Payables and ITC verification

The Owner authorized [P06](../16-tasks/foundation/P06.md) after v0.1.89 (`45a6a74`). This supersedes the active development sequence in the earlier handoff. P05-A's full R04 and physical kitchen checks remain outstanding and independent of the finance work.

## Documentation review before coding

Checked the existing source stores, Books, GST, staff duties and P05 evidence against Decision 010. The supplier register at this revision can record a payment, a commercial credit and a return of shared stock. It rejects returns from matched site deliveries. There is no supplier posting or input-credit decision in Books. Preserve existing operations for unmanaged bills. Require explicit takeover of a payable for its subsequent financial changes. Authorize by Owner account, retain the original site and registration evidence and use a local command review.

All eleven acceptance IDs are pending implementation. No data was converted, no payment initiated and no claim submitted. This documentation-only change keeps the app version unchanged.
