# CLOSE-001 · Submit and sign a night close

A cashier records actual stock and cash for the trading day. A second account reviews and signs the same snapshot.

| Field | Contract |
| --- | --- |
| Input | Trading day, physical quantity by batch and location, counted cash and preview version. The server identifies both staff accounts. |
| Result | An immutable close with cash and stock variances, the capture time and the designated second signer. Open the same page manually or ask “Open night close.” |
| Dependencies | Batch output, dispatch, receipt, stock reservations and sales, authorised waste, paid counter receipts and staff settings. |
| Scope | Current and previous trading days can be submitted. Any saved day can be reopened. Count and signature leave stock and payment records intact. |
| Repetition | An identical submission or signature returns the saved record. A stale preview, self-signature or second submission with different counts is rejected. |
| Evidence | Produce 10, receive 7, sell 5. Expect 3 bakery and 2 outlet. Approve 1 outlet waste and expect 1 outlet. Test cutoff, duplicate submission and distinct staff sign-off. |
| Stop | Backend checks and the two-account browser flow pass with AI off. The AI prompt opens the same close. |
