# PROD-001 · Track batch readiness

The chef starts a saved batch with an expected ready time and can revise the estimate while production is underway.

| Field | Contract |
| --- | --- |
| Input | Saved batch number, future ready time in IST and current schedule revision. |
| Result | Batches show Planned, In progress or Completed. The schedule records the start time and latest estimate. |
| Scope | The chef can start or update production from the batch ticket. “Start batch #12, ready 2026-12-13 16:30 IST” prefills the same form for confirmation. Starting a batch leaves ingredient and finished-stock balances unchanged. Existing output recording continues to work for older plans. |
| Repetition | Resubmitting the current estimate returns the saved schedule. A differing estimate with a stale revision, or an edit after output, is rejected. |
| Evidence | Verify start, changed estimate, retry, stale edit and completion. Check the prompt prefills the manual form without writing. |
| Stop | The chef can record and revise an estimate with AI off and review the same operation from a prompt. |
