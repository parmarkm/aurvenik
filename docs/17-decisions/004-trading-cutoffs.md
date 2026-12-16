# 004 · Preserve the trading day when closing time changes

**16 December 2026 · Practice rule in v0.1.45**

The [Nu’Ark audit](../18-progress/nuark-practice-audit.md#exceptions-that-block-live-use) recorded two sales at 01:30 IST. Changing the cutoff from 02:00 to midnight moved both to the following date while the signed close stayed on its original date.

## Operating decision

Before the first paid sale or submitted close, an administrator can set the cutoff immediately. Once either exists, keep the start and end of the open day fixed. Use the new time at the end of the next trading day. Staff can see the effective date in advance and each receipt belongs to one period. The transition can be shorter or longer than 24 hours. With large changes, check the date and time before scheduling staff. The second signer setting can still change independently. A submitted count retains its designated signer.

The [dated schedule](../../server/store/closingSettings.ts) belongs to the shared store. A single transaction saves the administrator's target and its effective date. Repeating the same target keeps the same date. A correction on the same trading day replaces the pending time. Reverting to the current end time cancels that pending change. Once the transition day begins its end is also fixed.

[Sales, dashboard and close](../10-modules/32-shifts/trading-cutoff.md) use the same interval. A receipt exactly on a boundary belongs to the new day. The clock and calendar are in India. Product expiry still follows the calendar date at midnight. Each submitted preview saves its opening time plus a separate end time if different. Recounts and signing use those original times.

## Upgrade limits

Initialisation creates `trading_cutoffs` once. The previously configured cutoff is the baseline. An existing submitted close supplies its known start and end. Existing receipts, signatures and counts remain unchanged. Old builds did not keep a complete settings history. If two legacy records disagree on a shared boundary, the earlier close supplies that boundary for adjoining reports. Each original submission keeps its recorded interval for individual review. Review such historic discrepancies against receipts before relying on old totals. The upgrade cannot reconstruct an unrecorded cutoff or repair conflicting signatures.
