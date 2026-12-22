# 012 · Company books for practice

**19 December 2026** · The Owner requested P02 after P01-A. This extends [F02 and F07](010-native-accounting.md) within the [roadmap](../15-roadmap/development.md). Start from v0.1.70. The legal company exists there, with private bank details, an optional year start and no general ledger. Never treat those details as accounts or opening balances. The stock book and trading-day close keep their original meanings.

## Decisions for the demonstration

- Use a separate **Books** workspace under the existing Owner permission. Show the company and the practice designation. Access to staff, supplier or stock screens grants no posting authority. Keep personal and bank details out of prompts. Process supported phrases locally. A prompt opens an editable draft or a read. Only the current authorized operator can confirm the exact proposal.
- One company has one chart. Use distinct, stable codes and the five account classes. The Owner creates accounts deliberately. No prescribed numbering or sample amount becomes company data automatically.
- Explicit, non-overlapping inclusive calendar intervals control posting. Do not infer dates from shift close, GST status or the profile year. Allow gaps. A gap blocks posting. A final lock is one-way for this exercise. Lock the oldest open period first and prevent insertion of earlier periods through the last lock. This preserves the carried balance as well as the period’s own movements. Show that consequence before confirmation. The original stays immutable. A correction can be recorded in a later open period.
- Use INR integer paise. Reject fractions of a paisa, unsafe totals and entries that do not balance exactly. Never create a rounding or suspense line silently. Opening is one optional cutover entry on the first period start before ordinary journals. Starting with an ordinary journal starts the books from zero. The opening report retains the historical opening even after a linked reversal. Show corrections in dated movements.
- Confirm one append-only event per change. Store company, actor, server time, revision, operation and full validated details privately. Show the event number and history. Guard against stale reviews, changed actors, repeated clicks and response loss. Keep the general activity log free of account names, amounts and narrations. No edit, deletion, unreviewed backfill or direct model write.
- The trial balance is a control report, not evidence that every event was recorded or classified correctly. Include all posted accounts and link totals back to entries. Keep opening, period movements and carried balances distinct.

## Before any source automation

Practice uses explicit manual entries only. Automatic postings remain disabled for sales, inventory, production, supplier bills, settlement, tax and payroll. Before enabling each source, record the reviewed event and purpose, account mapping, company and site attribution, evidence, recognition date, valuation method, cost allocation, rounding, reversals, reconciliation and applicable authority. Require an atomic source and journal transaction with a unique source reference and purpose. The Owner and adviser still need to determine real cutover, opening evidence, cost policies, permissions, period correction procedures and statutory controls. Do not guess an inventory valuation or enact a tax rate here.

See the [release briefs](../16-tasks/foundation/P02.md) and [Owner workflow](../10-modules/30-finance/books.md).

## Source approvals added after P02

21 December 2026 · The initial manual-only boundary is extended by [P06](../16-tasks/foundation/P06.md) for reviewed supplier events and [P08](../16-tasks/foundation/P08.md) for reviewed sales. Neither records journals from a prompt alone. The Owner approves the account mapping and each source event. Quick POS checkout, reservations, account configuration and reprints generate no automatic sales journal.

Recognise the fiscal document on the server's calendar date in India in an open period. Retain the issuer, site, registration, evidence, document and journal revision. Use actual menu or paid receipt prices less line discounts and the approved P03 calculation in paise. Debit cash or customer receivables and credit revenue excluding tax plus the individual output liabilities. No whole-rupee adjustment. Link source corrections through credit or debit notes in an open period. For a cash credit recognise a liability pending a separate refund. Debit notes are supported for named credit sales. Sales journals reject manual reversal. Compare the source register, unbilled receipts, outstanding amounts, trial balance, stock and actual drawer before sign-off. Unbilled ordinary receipts leave the ledger incomplete. [P12](../16-tasks/foundation/P12.md) owns valuation and cost allocation. No live cutover is authorised.

## 22 December 2026 · Authority for counter issue

The Owner requested that billing approval stay out of the customer queue. [P08-A](../16-tasks/foundation/P08-A.md) supersedes the per-sale Owner review for ordinary retail cash checkout when an approved format and sale rules are active. The operator confirms actual cash once. A versioned approval permits the server to post exactly that sale. It conveys no access to private Books, policy changes, credit or corrections. In manual mode the earlier receipt conversion remains available.
