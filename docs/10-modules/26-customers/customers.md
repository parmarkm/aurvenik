# P07 · Customers at the counter

**Practice guide for v0.1.93.** Keep **Walk-in** for an anonymous sale. A cashier can still charge, hold, cancel or print without asking a customer any questions. Customer records are optional.

## Rehearse a visit

Use `pnpm install --frozen-lockfile` and `pnpm dev:demo` on isolated practice data. Sign in as Owner and record a fictional [legal company](../01-master-data/company.md) in **Workspaces → Settings → General**. Owner, Café and Barista accounts with active counter access can use **Customer** in the order pane. On a phone, open the basket to see the pane. Use fictional information only. Leave delivery disabled.

1. Add a cappuccino and a loaf. Ask whether the customer wants this visit recorded. If they decline, charge as usual.
2. With permission, select **Customer**, enter the exact phone, confirm permission and select **Find customer**. Use ten digits for an Indian mobile or an explicit `+` country code for an international number. An example for isolated testing is `+44 7700 900400`. Equivalent formatting finds the same record. There is no public directory or partial search.
3. If there is no match, select **Add customer**. Record a name and phone. Optional details include email, birthday and anniversary as month and day, such as `02-29`. For a business, include name, address, state or union territory and PIN. The optional GSTIN is checked for format and matching state prefix. Its registration and tax treatment need independent review.
4. Ask separately about saving the details, order contact and marketing. Both communication choices start off. Choose **Review profile**, check the values, then **Save customer**. Saving a profile does not attach it to a basket.
5. Choose **Link to order** and check the initial and last four digits on the basket and cash confirmation. **Continue as walk-in** removes the selection. Closing the dialog cancels the current review. Holding or clearing the order, completing payment or switching accounts clears the selection. Select again after resuming a hold.
6. Confirm cash once. Find the profile again and open **Order history**. Check the receipt number, time, service, lines and total. Only paid orders deliberately linked to this profile appear. A second walk-in sale must leave that history unchanged. Existing anonymous sales remain anonymous.

## Screen and prompt pairs

Use **Ask AI** or **Order with AI**. These [eight local commands](../../07-ai/action-guide.md) open the same controls even with model access off. Enter personal details only in the private fields. A phone in a supported request can prefill the form. It never starts a lookup. The operator checks permission, reviews changes, enters any verification code and confirms cash.

| Counter control | Example |
| --- | --- |
| Customer → Find customer | Find this consenting customer |
| Add customer | Add a customer |
| Edit customer | Edit customer |
| Permissions | Review customer permissions |
| Verify phone | Verify customer phone |
| Link to order | Link customer to this order |
| Continue as walk-in | Continue as walk-in |
| Order history | Show customer order history |

## Changes and interruptions

- **Permissions** can withdraw or grant each choice independently. Save the review. The service retains the previous revision and who changed it. A new number clears both choices and the verification mark. Reconfirm communication choices for that number in a fresh review.
- If a profile already exists or another operator changed it, find it again with permission. An edited phone keeps prior orders with the original profile. Reusing an old number for someone else never transfers the original history.
- If a save, code request, verification or checkout response is lost, retry that same operation. For checkout, reconcile the receipt and cash before taking any further payment. Reloading during uncertain checkout preserves the original payment request, including only the customer ID and reviewed revision for the link. Normal saved carts, holds, printed receipts, sales totals and general activity exclude customer details.
- A stale selection blocks the sale. Check any cash received, then review the customer again or choose a walk-in sale. For an interrupted held sale rejected after reload, reopen the original hold. A failed sale creates no customer order.
- To check a practice upgrade, stop the instance, take a private backup and restore to a separate location. Compare staff, stock, carts, receipt numbers and totals. Reopen one linked order and check that a verified profile survives restart while outstanding codes expire. Never overwrite newer activity. See the [release evidence](../../18-progress/p07-evidence.md).

## Optional phone verification

The operator asks permission for **one code**, then chooses **Send code**. Enter the six digits only in **Verification code**. A successful code records control of this number at that time. It grants no messaging rights and makes no assertion about legal identity. Unavailable delivery, refusal and failed codes allow walk-in service and leave an unverified phone unverified.

A code expires in five minutes, after three incorrect attempts, on replacement or on server restart. It belongs to the same operator, session, number and profile revision. A lost response can be retried during that challenge. If it expired, find the profile again and check the verification mark first. A new send needs fresh permission. The practice service permits one send per number per minute and ten per operator in five minutes. These limits and open challenges live in the server process.

### Gateway requirements for a future approved trial

Delivery is disabled by default. The [server adapter](../../../server/customerOtp/delivery.ts) reads `AURVENIK_CUSTOMER_OTP_URL` and `AURVENIK_CUSTOMER_OTP_TOKEN` at startup. Supply a private HTTPS endpoint without embedded credentials, query or fragment and a bearer token through server configuration only. Keep secrets, private backups and provider logs out of source control. Use an isolated test gateway and fictional recipients until the Owner approves a provider.

The adapter sends an HTTPS POST with bearer authorization, `Idempotency-Key` equal to the operation ID and a JSON body containing only `phone`, `code` and `operationId`. The gateway must deduplicate that ID durably, including across restarts. Return 2xx with `{"ok":true}` within five seconds. Redirects, errors or uncertain delivery never create a verified profile. Delivery is the only external integration for this feature. No reverse lookup, Truecaller, campaign, loyalty, fiscal invoice or payment gateway is activated.

Before live use the Owner must review staff access, customer notices, consent, correction and deletion requests, retention of older versions, backup protection, gateway terms and applicable legal obligations. This release keeps revision history and has no automated erasure schedule. A practice test does not establish compliance.
