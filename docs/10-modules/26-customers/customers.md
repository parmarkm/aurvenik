# P07 · Customers at the counter

**Practice guide for v0.1.95.** Read the [privacy procedure and live-use gates](privacy.md) first. Keep **Walk-in** for an anonymous sale. A cashier can still charge, hold, cancel or print without asking a customer any questions. Customer records are optional.

## Rehearse a visit

Use `pnpm install --frozen-lockfile` and `pnpm dev:demo` on isolated practice data. Sign in as Owner and record a fictional [legal company](../01-master-data/company.md) in **Workspaces → Settings → General**. Owner, Café and Barista accounts with active counter access can use **Customer** in the order pane. On a phone, open the basket to see the pane. Use fictional information only. Leave delivery disabled.

1. Add a cappuccino and a loaf. Ask whether the customer wants this visit recorded. If they decline, charge as usual.
2. Choose **Customer**. Explain **Your privacy choices** before collecting any details. For a consenting adult acting for themselves, confirm the notice and select **Continue to customer**. With permission, enter the exact phone, confirm permission and select **Find customer**. Use ten digits for an Indian mobile or an explicit `+` country code for an international number. An example for isolated testing is `+44 7700 900400`. Equivalent formatting finds the same record. There is no public directory or partial search.
3. If there is no match, select **Add customer**. Record a name and phone. Optional details include email, birthday and anniversary as month and day, such as `02-29`. For a business, include name, address, state or union territory and PIN. The optional GSTIN is checked for format and matching state prefix. Its registration and tax treatment need independent review.
4. Ask separately about saving the details, order contact and marketing. Both communication choices start off. Choose **Review profile**, check the values, then **Save customer**. Saving a profile does not attach it to a basket.
5. Ask to link this purchase to the customer's history. Confirm that choice, choose **Link to order** and check the initial and last four digits on the basket and cash confirmation. **Continue as walk-in** removes the selection. Closing the dialog cancels the current review. Holding or clearing the order, completing payment or switching accounts clears the selection. Select again after resuming a hold.
6. Confirm cash once. Find the profile again and open **Order history**. Verify the requester privately, confirm permission and choose **Show order history**. Check the receipt number, time, service, lines and total. Only paid orders deliberately linked to this profile appear. A second walk-in sale must leave that history unchanged. Existing anonymous sales remain anonymous.

## Screen and prompt pairs

Use **Ask AI** or **Order with AI**. The [eight counter commands and Owner-only erasure review](../../07-ai/action-guide.md) open the same controls even with model access off. Enter personal details only in the private fields. A phone in a supported request can prefill the form. It never starts a lookup. The operator checks permission, reviews changes, enters any verification code and confirms cash.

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
| Review erasure · Owner only | Review customer erasure |

## Privacy reviews

- A match shows an initial and the final four digits of the phone. **Edit customer** and **Order history** ask separately before retrieving more information. **Permissions** uses the masked summary. Change either choice, confirm permission to save, select **Review permissions** and then **Save permissions**. This sends neither contact details nor billing data. Stop if identity is uncertain. Changes to the form require a fresh decision to save.
- As Owner, choose **Review erasure** from a matching profile or ask “Review customer erasure”. Verify identity, authority, scope and the absence of a retention duty against the private request register. Tick both confirmations and use **Erase profile permanently** only after review. **Cancel** leaves the profile unchanged. **Retry erasure** repeats a lost approval without creating another record. Close other open views and follow the [recovery procedure](privacy.md#rights-and-retention).
- The profile disappears from search, including earlier versions. Old proofs, approvals and links cannot create a new sale for that ID. A fresh profile for the same phone starts without history. Already paid receipts and their opaque references remain intact.
- Only the Owner can open **Workspaces → Settings**. An open Settings editor, Owner menu, AI settings shortcut or customer dialog rechecks the session on opening, while visible every 30 seconds and on focus. If access cannot be confirmed, reconnect and select **Check access**. Expiry and account changes discard private drafts. Lock unattended devices and sign out before handing them over.

## Changes and interruptions

- **Permissions** can withdraw or grant each choice independently. Save the review. The service retains the earlier revision and operator until an approved erasure removes the profile fields. A new number clears both choices and the verification mark. Reconfirm communication choices for that number in a fresh review.
- If a profile already exists or another operator changed it, find it again with permission. An edited phone keeps prior orders with the original profile. Reusing an old number for someone else never transfers the original history.
- If a save, code request, verification or checkout response is lost, retry that same operation. For checkout, reconcile the receipt and cash before taking any further payment. Reloading during uncertain checkout preserves the original payment request, including the customer ID, reviewed revision and consent version for the link. Normal saved carts, holds, printed receipts, sales totals and general activity exclude customer details.
- A stale selection blocks the sale. Check any cash received, then review the customer again or choose a walk-in sale. For an interrupted held sale rejected after reload, reopen the original hold. A failed sale creates no customer order.
- To check a practice upgrade, stop the instance, take a private backup and restore to a separate location. Compare staff, stock, carts, receipt numbers and totals. Reopen one linked order and check that a verified profile survives restart while outstanding codes expire. Never overwrite newer activity. See the [release evidence](../../18-progress/p07-evidence.md).

## Optional phone verification

**Off by default.** Walk-ins, saving a profile and linking a paid order work without codes. An Owner, Café operator or Barista sees availability in **Customer**. When off or unavailable, the counter cannot send or verify codes. The “Verify customer phone” prompt explains this before asking for a phone number.

When the service is available, the operator asks permission for **one code**, then chooses **Send code**. Enter the six digits only in **Verification code**. A successful code records control of this number at that time. It grants no messaging rights and makes no assertion about legal identity. Unavailable delivery, refusal and failed codes allow walk-in service and leave an unverified phone unverified.

A code expires in five minutes, after three incorrect attempts, on replacement or on server restart. It belongs to the same operator, session, number and profile revision. A lost response can be retried during that challenge. If it expired, find the profile again and check the verification mark first. A new send needs fresh permission. The practice service permits one send per number per minute and ten per operator in five minutes. These limits and open challenges live in the server process.

### Owner setup

1. As **Owner**, choose **Workspaces → Settings → OTP**, or ask “Open OTP settings”. The saved status is shown above the switch. Only the Owner can view the gateway or change the setting. A counter operator can still ask for a verification code with the customer's permission.
2. Switch on **Enable customer OTP**, or ask “Enable customer OTP”. Enter the approved **Gateway URL** including `https://` and its delivery path. Do not include credentials, query parameters, access keys or fragments. Enter only the token in **Bearer token**. Leave out the `Bearer ` prefix. Never paste a token into an AI prompt.
3. Choose **Save changes**. The new setting applies to the running counter without a restart. Saving validates and stores the configuration without contacting the provider. A successful save does not confirm that the gateway can deliver. Use an isolated test provider and fictional recipients for a delivery rehearsal.
4. To rotate credentials, open **OTP** or ask “Configure OTP gateway”. A stored token never appears on screen. A different URL requires a fresh token. A pending approval can be retried with **Retry save**. If another Owner session changed the configuration, reload the saved settings before editing.
5. To stop service, turn the switch off or ask “Disable customer OTP”, then save. The server clears the active endpoint and token reference. Disabling or replacing the gateway invalidates unconfirmed codes. A code already sent cannot be recalled. Re-enabling requires the URL and a token again. Earlier verified profiles, consent choices and paid history remain unchanged.

Prompts prepare the form locally. Only the Owner's explicit save applies a change. Unsaved edits can be discarded. Configuration never grants marketing permission.

### Storage and recovery

The [private store](../../../server/store/otpSettings/index.ts) keeps the URL, revision and an opaque reference in the local database. The bearer token is a separate, unencrypted server-side credential under `~/.config/aurvenik/otp-keys`. Protect the server account, home directory and backups. The directory and file modes on POSIX are `0700` and `0600`. Activity records the operator, operation, new state and revision. It omits both the token and URL.

A [legacy installation](../../../server/customerOtp/delivery.ts) with valid `AURVENIK_CUSTOMER_OTP_URL` and `AURVENIK_CUSTOMER_OTP_TOKEN` continues using them until the first settings save. The saved switch takes precedence across restarts, including an explicit **off**. The app does not edit environment variables. Retire unused credentials with the provider.

Database-only recovery, moving to another computer or restoring a version from before credential rotation may leave the saved token unavailable. Delivery stays blocked. Use **Settings → OTP** to enter a new token and save. Old files are removed after replacement or disable where possible. A failed cleanup can leave an unused private file with no active reference. A restore from before the first settings save may use legacy environment values. Keep those unset during an isolated rehearsal.

### Gateway contract

The [server adapter](../../../server/customerOtp/delivery.ts) sends an HTTPS POST with bearer authorization, `Idempotency-Key` equal to the operation ID and a JSON body containing only `phone`, `code` and `operationId`. The gateway must deduplicate that ID durably, including across restarts. Return 2xx with `{"ok":true}` within five seconds. Redirects, errors or uncertain delivery never create a verified profile. Delivery is the only external integration for this feature. No reverse lookup, Truecaller, campaign, loyalty, fiscal invoice or payment gateway is activated.

Before live use the Owner must review staff access, customer notices, consent, correction and deletion requests, retention of older versions, backup protection, gateway terms and applicable legal obligations. Only an approved erasure removes personal fields from all profile versions. There is no automated erasure schedule. A practice test does not establish compliance.
