# Staff sign-in for the practice counter

When staff sign-in is enabled, every business API requires a staff session. An administrator configures separate usernames for each person.

| Role | Write access |
| --- | --- |
| Chef (`chef`) | Recipes, materials, batch planning, production, dispatch and bakery waste reports |
| Cashier (`cashier`) | Outlet receiving, stock requests, outlet waste reports, sales and night close |
| Dispatch helper (`dispatch-helper`) | Bakery dispatch and bakery waste reports |
| Receiving helper (`receiving-helper`) | Outlet receiving, stock requests and outlet waste reports |
| Executive Chef or Owner (`admin`) | All of the above, plus waste approval, menu, settings and second signer selection |

The chef and helpers start in **Batches**. Cashiers and admins start at **Point of sale**. **Workspaces** lists the other pages available to each account. A cashier sees Dashboard, Batches, Sales and Night close. The chef and helpers can check the dashboard without seeing sales totals. Only the chef and admin see material balances. The server checks permissions on writes from both manual and prompted forms. Some operational data remains readable through the shared API.

Without staff sign-in the local demo can preview night close. To submit a close, configure two different counter-capable accounts (cashier or admin). An admin opens **Workspaces → Night close → Close settings** and designates one of them as second signer. The other submits the counts. The signer opens or refreshes the submitted close and chooses **Sign off close**.

## Configure accounts in the app

1. On the local server, finish or hold open orders on all devices. Choose **Workspaces → Staff → Set up admin**. Review the username and confirm. Record the password securely. This turns on sign-in for the instance and persists across restarts.
2. Sign in as the owner. Choose **Add account** or enter “Create cashier sam” in **Staff prompt**. Enter the password in the account form only. Choose **Review changes** and **Confirm changes**. Add a chef in the same way. There are three active places including the owner.
3. Change roles, reset passwords or deactivate accounts here. “Change sam to chef”, “Disable sam”, “Enable sam” and “Reset password for sam” prepare the same reviews. A committed change revokes the affected account’s sessions. A retry uses its original ID. Staff names remain in the audit history. An admin cannot demote or deactivate themselves. Move a designated signer and complete any outstanding reviews before removing their counter access.

Finish, hold or clear each account’s open orders before closing its browser or changing its access. A lost tab can leave stock reserved. Use separate browser profiles for simultaneous accounts. Keep a working administrator login. No default password or anonymous reset is provided.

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

Browser sessions last eight hours or until sign-out or server restart. Unconfirmed operations in a tab are scoped to the signed-in account. Use separate browser profiles to try two roles on one device. Without any stored accounts, loopback starts the trusted local demo. Network binding requires stored accounts and `AURVENIK_SECURE_COOKIES=1`. Place the service behind HTTPS before giving staff network access. A local HTTP practice session can use the default cookie setting. Account edits are saved in the local database.

## Practice check

Sign in as chef, dispatch 8 units, and confirm there is no outlet receipt form. Sign in as cashier in another browser profile, open the same batch and accept 7. The batch shows 2 in the bakery, 1 in transit and 7 received. The cashier cannot dispatch the remaining 2. Sign out and confirm the counter requires a session again.
