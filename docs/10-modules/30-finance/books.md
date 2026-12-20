# Books · Owner practice workflow

[Decisions](../../17-decisions/012-practice-books.md) · [Acceptance](../../16-tasks/foundation/P02.md) · [Current release](../../18-progress/current-status.md)

Run `pnpm dev:demo` with fictional data. Sign in as Owner. First record the legal company under **Workspaces → Settings → General**. Open **Workspaces → Books** or use **Ask AI**. Each version links to its recorded practice checks. The code numbers and dates below are examples.

For supplier purchases use [Books → Payables](payables.md). Each linked journal points to a Payables decision. Adjust the source through that workspace. The manual reversal workflow excludes these journals so that balances, stock and credit stay together.

**To reproduce the numbers on an empty practice chart**, save Bank, Capital and the April period in that order. Then ask “Add expense account 5000 Packaging” and confirm. Post the opening as entry 5, then the expense as entry 6. Create the May period, lock April and reverse entry 6 on 1 May. The correction should be entry 9. Account additions, period changes and journals share one number sequence. On an existing chart, always use the numbers shown in your own history.

Keep credentials, real bank account numbers and personal identifiers out of account names, reasons and narrations. Use only fictional data in practice. The prompts below are local shortcuts and do not require a connected model.

| Task and version | Screen | Ask AI | Expected practice result |
| --- | --- | --- | --- |
| [ACC-001 · 0.1.71](../../18-progress/p02-evidence.md) | Chart of accounts | Add asset account 1100 Bank | Review the code, name and class. Confirm. Repeat with “Add equity account 3000 Capital”. |
| [ACC-002 · 0.1.72](../../18-progress/p02-evidence.md) | Accounting periods | Open accounting period from 2026-04-01 to 2026-04-30 | Review both dates, confirm and inspect the open period. Add May after the April expense. |
| [ACC-003 · 0.1.73](../../18-progress/p02-evidence.md) | Opening balances | Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000 | Review the two accounts and ₹1,000 on each side. Add a narration. Confirm the opening once. |
| [ACC-004 · 0.1.74](../../18-progress/p02-evidence.md) | Manual journals | Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50 | Use expense account 5000 Packaging. Check the date and lines. Enter a narration, review and confirm. |
| [ACC-005 · 0.1.75](../../18-progress/p02-evidence.md) | Linked reversals | Reverse entry 6 | Find the original by its displayed number. For this exercise lock April first, then choose a May date and explain why. Check the opposite lines and confirm. |
| [ACC-006 · 0.1.76](../../18-progress/p02-evidence.md) | Period locks | Lock accounting period starting 2026-04-01 | Before the May correction, review the period and reason, then confirm the permanent lock. Check its history. |
| [ACC-007 · 0.1.77](../../18-progress/p02-evidence.md) | Trial balance | Show the opening trial balance | Check the original opening. Select a period to compare carried balances, movements and closing balances against entries. |

**Accounts.** Choose **Add account**, enter a unique code and name, and select a class. Codes use 1–20 letters, digits, dots or hyphens and start with a letter or digit. The chart uses uppercase codes. Stored codes and names remain fixed in this release. “Show chart of accounts” opens the same list. **History** shows the entry number, operator and time. The refresh button reads the latest saved revision.

**Periods.** Choose **Periods → Add period**. Start and end days both count. If April ends on 30 April, May can start on 1 May. A start on 30 April would overlap. “Show accounting periods” lists the date ranges. “Show books history” shows the recorded actions. Financial year preferences and night-close timing are independent.

**Opening.** Choose **Entries → Opening balances**. Enter rupees without grouping separators and at most two decimal places. Use one line per account. Add lines to split a side, for example ₹900 Bank and ₹100 Cash against ₹1,000 Capital after creating Cash. Review every line and the narration. One confirmation records all lines together. A saved opening prevents creation of earlier periods. Use “Show book entries” for the list.

**Journals.** Choose **Entries → New journal**. Use the saved account codes. Supply the posting date and a short explanation, and enter both sides in rupees. For multiple amounts on the same account, enter a single combined line. The first ordinary journal starts the books from zero if no opening was saved. Review and confirm only when the amounts are correct. A second intentional posting gets a distinct number even if its amounts are identical. The history separates posting day from the actual recorded time in IST.

**Corrections.** Choose **Entries → Reverse entry** beside the original or substitute the actual entry number in the sample prompt. Choose a date on or after the original posting, in an open period. Review the reason and the opposite lines. A confirmed reversal links both numbers. Each original, including the opening, can be reversed once. Reversing an opening leaves the historical opening report intact and records the offset as a dated movement.

**Period locks.** Under **Periods**, choose **Lock period** on the oldest open range, give the reason and check both dates. Confirm only when reconciliation is complete. The lock is permanent in practice. The Owner cannot add a period before or through the locked end. Correct a locked posting with a reversal dated in a later open period. The night close remains separate.

**Review and recovery.** Repeated reads do not change the books. Use the form to add more lines or correct the draft before confirming. Check dates carefully. A missing period, closed period, unknown code or imbalance prevents posting. Retry an uncertain submission with its existing approval. Reload after a competing change and review again. Cancel before leaving a draft. Manual entry remains available while the model is offline.

**Trial balance.** Choose **Trial balance → Report period**. Start with the original opening or select a saved period. Ask “Show trial balance for period starting 2026-04-01” to select April directly. An unknown date gives a message and a choice of periods. A dash in an existing period represents zero. The heading identifies the Books revision. Use **Refresh books** to check for more recent postings. The first period starts with the opening. Later periods start with the previous net balances. The movement columns include ordinary journals and reversals dated in the period. Inspect the source entries by account. A balanced report can still omit a real transaction.

For a simple reconciliation, enter ₹1,000 Bank against Capital and ₹125.50 Packaging against Bank. Before correction Bank has ₹874.50 debit, Packaging ₹125.50 debit and Capital ₹1,000 credit. Reverse the expense in May after locking April and verify April is unchanged. In May the Bank debit returns to ₹1,000. A reversal offsets the error, and a replacement is a separate intentional journal. Use only reviewed practice amounts. A book entry never transfers money, alters stock or changes the POS reports.
