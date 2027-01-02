# Set up employees and duties

Use practice data with `pnpm dev:demo`. Sign in as Owner. **Workspaces → Staff → Accounts** controls who can sign in. **Employees** records who works for the legal company. A person can appear in Employees without using any of the three active login slots. Owner access stays separate.

[Employee register on desktop](../05-ux-design/counter/employees-desktop.png) · [Access on mobile](../05-ux-design/counter/employee-access-mobile.png) · [Bakery shortage on mobile](../05-ux-design/counter/employee-shortage-mobile.png)

## Check the counter outlet

[Before assignment](../05-ux-design/counter/pos-panel.png) · [Outlet assigned](../05-ux-design/counter/pos-assigned.png) · Fictional example

Use the same counter that needs the check. `pnpm dev:demo` uses sample cards and `pnpm dev:ark` uses a separate connected practice folder. The latter needs the provisioned device file. Both use port 3001 by default. Stop the other process before changing modes. Keep the existing data folders intact.

1. Sign in as **Owner**. **Point of sale** is the counter button in the top bar, shortened to **POS** on small screens. Select **Member** with an empty basket. If setup is incomplete, choose **Open POS settings**. You can also use **Workspaces → Settings → POS** or ask “Open POS settings”.
2. If the panel shows **Outlet assigned**, check the displayed code and location. Leave the assignment alone. If that location is wrong, stop and check which practice folder you opened.
3. If a prerequisite is missing, select **Open General**. Complete only the missing records in order. **Legal company** holds the registered name. **Trading brand** links the receipt name. **Operating sites** lists locations. The outlet needs **Café service**, **Retail** or **Wholesale**. An existing eligible site is sufficient. **Record mapping** previews historical records.
4. Return to **Settings → POS → Set up sites**. Choose the correct **Outlet site**. Bakery is optional. Select **Review sites** and check the code and location. **Confirm sites** permanently assigns this outlet in the local counter. Cancel if unsure. A lost reply offers **Retry approval** for the same operation. The existing Staff path and “Map outlet CAF” (substitute the registered code) use the same approval. No new employee or role is needed.
5. Select **Point of sale → Member** again. For the [private comparison](../11-integrations/ark-counter.md#entry-gate), check for **Nu’Ark · Read-only**. With the adult’s permission, use the private form and compare the masked match. Verify only if correct, check **Profile only** and choose **End check**. Stop before adding items or taking payment.

The company and site setup steps write local practice records. The private comparison reads the member profile and records staff access locally. It does not change the member on Nu’Ark. Keep names, identifiers and credentials out of chat and test evidence.

## Try a shift

1. In [Settings → General](../10-modules/01-master-data/company.md), record the company and its operating sites. For this example use `BAK` for bakery production and `CAF` for the café. The outlet can also use a retail or wholesale site.
2. In [Staff → Accounts](staff-accounts.md), keep the Owner and create two named accounts for the example, `chef` as Executive Chef and `sam` as Barista. Choose their passwords in Accounts. Existing practice users can be used instead.
3. Open **Employees → Set up sites** or ask “Map bakery BAK and outlet CAF”. Check the locations under **Review sites** before choosing **Confirm sites**. A site supporting both activities can serve both positions. You can leave one position blank and assign it later. **Each confirmed position is permanent** so that earlier stock reports keep their meaning.
4. Select **Add employee** or ask “Add employee E01 named Asha Rao as Pastry chef”. Keep the account blank. Choose **Review employee → Confirm employee**. Check that Accounts has no new login.
5. Choose **Edit employee** or ask “Link employee E01 to chef”. Select **Receive materials**, **Dispatch products** and **Review bakery shortages**. Review the changes, then confirm. **The employee code and account link are permanent.** Use one account per person.
6. Add `E02` for the Barista. Link `sam` and select **Receive products**. Use **Review access** for each person, or ask “Show access for employee E01”. Check the site shown beside each duty.
7. Switch to `chef`. Open **Workspaces → Stock shortages** or ask “Review shortage 12” with the number of an actual [bakery report](../10-modules/32-shifts/stock-shortages.md). The Dashboard shortcut also counts only shortages awaiting this reviewer. Shared batch availability remains visible to staff. Only authorized reports are available. Enter a reason and review the quantity before deciding. Switch to `sam` to verify that the Barista can receive products and count stock but cannot decide a loss or receive ingredients.

## What changes when an account is linked

Unlinked logins keep their previous role permissions. An unlinked Executive Chef cannot decide shortages. Once linked, only checked duties work at the mapped positions, within the current role. Clearing all five removes those duties. Other role permissions, such as taking orders or recording ordinary waste with a photo, continue. Disable the login to stop all access.

| Duty | Eligible role besides Owner | Where it applies |
| --- | --- | --- |
| Receive materials | Bakery or Executive Chef | Bakery, including quick deliveries and supplier invoices |
| Dispatch products | Bakery, Executive Chef or Dispatch helper | Bakery, including expired stock returned from transit |
| Receive products | Café, Barista or Receiving helper | Outlet, including resale and expired goods received from transit |
| Review bakery shortages | Executive Chef | Bakery reports only |
| Review outlet shortages | Executive Chef | Outlet reports only |

Shortage review does not authorize cash counts, signatures or close settings. Stock returns retain their existing approval rules. Only the Owner can pay a supplier, record a separate price credit or open Books and GST. Payroll belongs to P11.

## Update or retire an employee

- Use **Edit employee** for a name, job or duty change. “Set duties for employee E01 to bakery review and dispatch” **replaces** the duty list. Check all the duties before confirming. “Set duties for employee E01 to none” clears the list.
- A linked employee must sign in again after a confirmed change. Check the actual role and duties through **Review access** after changing a role. A job title never grants permissions.
- To retire a linked employee, disable their login in Accounts first. Then clear **Active employee** or ask “Retire employee E01”. Keep the account disabled until after “Restore employee E01” is approved. Re-enable the login separately and review any new duties. Use a fresh login for a different person.
- Use **Employee history** or “Show employee history” for previous versions. If someone changed the roster during review, choose **Reload staff** and review again. If a save reply was lost, choose **Retry approval** to check the same operation.

These prompts work locally with the model disconnected. Never put credentials in a prompt. See the [access decision](../17-decisions/015-employees-and-access.md) and [practice evidence](../18-progress/p04-evidence.md).
