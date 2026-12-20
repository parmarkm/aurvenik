# Staff access and shared counters

[Owner setup](../05-ux-design/counter/owner-setup.png) · [Staff permissions](../05-ux-design/counter/staff-roles.png) · [Switch accounts on a phone](../05-ux-design/counter/switch-account.png)

## Open the counter

1. Open Aurvenik on the counter computer at its local address. On first launch, choose a username and confirm a password of at least 12 characters. **Create owner account** signs in the owner. This applies to the separate practice counter too. Existing accounts carry over.
2. Open **Workspaces → Staff**. Check **Permissions by role** and choose **Add account**. For a small shift start with Owner, Bakery and Barista. Use only the accounts you need. Up to three people can be active at once, including the owner.
3. Choose a role, enter that person's password and select **Review changes → Confirm changes**. You can also prepare the form with “Create barista sam” or “Create executive chef ravi”. Enter passwords in the form only. There is no shared or default password and no anonymous reset.
4. Use **Switch account** on the top bar. Select another active user, enter that user's password and select **Switch and continue**. The previous session ends. A wrong password leaves the original user signed in. Use **Sign out** before leaving the device unattended.

Finish, hold or clear the current cart first. Save or discard changes on all tabs. Switching changes all tabs in that browser profile. Open carts and unconfirmed retries belong to the original operator. Use separate browser profiles for simultaneous accounts. Sign in again as the original operator to resolve a pending save.

## Assign duties

The Owner can [add employees and set duties](employees.md) under **Staff → Employees**. Check which accounts are linked before the shift. Unlinked accounts keep their existing permissions. For a linked account, the following roles are the upper limit. Material intake, dispatch, product receipt and shortage decisions also require the corresponding site duty. **Review access** shows the effective assignment.

## Choose a role

| Role | Responsibilities |
| --- | --- |
| Owner (`admin`) | Full access. Only the Owner can use [company setup and historical preview](../10-modules/01-master-data/company.md) and [private profile](../10-modules/01-master-data/profile.md). Manages accounts, settings, menu, activity log, supplier payments and price credits, shortage decisions and second signer selection. |
| Executive Chef (`executive-chef`) | Bakery operations, waste decisions and supplier returns with the related credit. Shortage decisions require a linked employee and the matching bakery or outlet duty. No cash close or supplier payment rights. |
| Bakery (`chef`) | Recipes, supplier deliveries and bills, material issues with a reason, stock counts, disposal reports, production and dispatch. |
| Café (`cafe`) and Barista (`cashier`) | Same counter rights. Orders, sales, finished product receipts, restock requests, outlet waste reports, counts and night close. |
| Existing helper roles | Dispatch helper handles bakery dispatch and waste reporting. Receiving helper handles finished product receipts, requests and waste reporting. |

Bakery and Executive Chef start in **Batches**. Owner, Café and Barista start at **Point of sale**. All roles can inspect operational batches and print labels. Only production staff and the owner can read recipes, detailed material balances and the supplier register. A Café or Barista sale can deduct stock without granting inventory editing rights. A separate production user does not need to enter the same usage again.

### Where to record a delivery

| What arrived | Who records it | Screen and equivalent prompt |
| --- | --- | --- |
| Ingredients or packaging | Bakery, Executive Chef or Owner | **Workspaces → Inventory management → Receive materials** for unpriced stock, or **Purchase bills** for an invoice. Try “Receive 2 kg of Wheat flour”. |
| Bakery products dispatched to the counter | Barista, Café, Receiving helper or Owner | **Workspaces → Receive products → Incoming from bakery**. Open the batch, check the dispatch and confirm the physical quantity. Try “Receive 7 units from batch 1”. |
| Finished goods bought for resale | The same outlet roles or Owner | **Receive products → Receive resale product**. Only active menu items marked **Bought for resale** qualify. Try “Receive 6 of item Lime Soda”. |

The owner handles product receipts in **Batches**. The outlet [receiving screen](../05-ux-design/counter/receive-products-mobile.png) highlights the quantity in transit. For example, if 10 loaves are made and 7 sent, the barista sees 7 in transit. The 3 in the bakery can be requested. A repeated receipt leaves the same balance. An expired delivery stays outside the incoming list and follows [expiry review](../10-modules/12-batches/expired-transfers.md).

For night close the owner selects a second signer in **Night close → Close settings**. The submitter and signer must be different counter-capable accounts. Complete any pending sign-offs and move the designated signer before removing that person's counter access.

## Review and change access

Use **Staff** to change roles, reset passwords or deactivate accounts. “Change sam to Bakery”, “Disable sam”, “Enable sam” and “Reset password for sam” open the same reviews. An owner cannot remove their own owner access. Confirmed changes revoke the affected account's sessions. Retrying the same change ID preserves one saved revision.

The owner can open **Workspaces → Activity log** and search by staff name, receipt or batch. Recorded events include successful sign-ins, switches with both identities, sign-outs, changes to roles or active status, resets, stock writes and rejected API requests by signed-in staff. The events omit passwords and credential verifiers. Access denials record the role and endpoint without request content. It does not record every screen read or failed password attempt.

## Optional one-time import for existing installations

For each account, run the following in Bash and enter a unique password of at least 12 characters. Change the example username and role for each person.

```bash
read -r -s -p 'Staff password: ' aurvenik_staff_password
printf '\n'
printf '%s\n' "$aurvenik_staff_password" | node scripts/staff-account.mjs owner admin
unset aurvenik_staff_password
```

Store the generated JSON objects in an array in a private file outside the repository. Include at least one admin and use unique usernames. On macOS or Linux use file permissions `600`. The file holds salted password verifiers. Keep it private. The first launch with an empty directory imports up to three accounts. Later edits to the file have no effect once accounts exist in the database.

```bash
AURVENIK_STAFF_FILE=/absolute/path/to/staff.json pnpm dev
```

Browser sessions last eight hours or until sign-out or server restart. Unconfirmed operations in a tab are scoped to the signed-in account. Use separate browser profiles for simultaneous users. Complete the first owner setup on loopback. Network binding requires stored accounts and `AURVENIK_SECURE_COOKIES=1`. Place the service behind HTTPS before giving staff network access. A local HTTP practice session can use the default cookie setting. Account edits are saved in the local database.

## Practice check

Sign in as chef, dispatch 8 units, and confirm there is no outlet receipt form. Sign in as cashier in another browser profile, open the same batch and accept 7. The batch shows 2 in the bakery, 1 in transit and 7 received. The cashier cannot dispatch the remaining 2. Sign out and confirm the counter requires a session again.
