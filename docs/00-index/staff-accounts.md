# Staff sign-in for the practice counter

When staff sign-in is enabled, every business API requires a staff session. An administrator configures separate usernames for each person.

| Role | Write access |
| --- | --- |
| Chef (`chef`) | Recipes, materials, batch planning, production, dispatch and bakery waste reports |
| Cashier (`cashier`) | Outlet receiving, stock requests, outlet waste reports, sales and night close |
| Dispatch helper (`dispatch-helper`) | Bakery dispatch and bakery waste reports |
| Receiving helper (`receiving-helper`) | Outlet receiving, stock requests and outlet waste reports |
| Executive Chef or Owner (`admin`) | All of the above, plus waste approval, menu, settings and second signer selection |

The chef and helpers start in **Batches**. Cashiers and admins start at **Point of sale**. **Workspaces** lists the other pages available to each account. A cashier sees Batches, Sales and Night close. The server checks permissions on writes from both manual and prompted forms. Some operational data remains readable through the shared API.

Without staff sign-in the local demo can preview night close. To submit a close, configure two different counter-capable accounts (cashier or admin). An admin opens **Workspaces → Night close → Close settings** and designates one of them as second signer. The other submits the counts. The signer opens or refreshes the submitted close and chooses **Sign off close**.

## Configure accounts

For each account, run the following in Bash and enter a unique password of at least 12 characters. Change the example username and role for each person.

```bash
read -r -s -p 'Staff password: ' aurvenik_staff_password
printf '\n'
printf '%s\n' "$aurvenik_staff_password" | node scripts/staff-account.mjs owner admin
unset aurvenik_staff_password
```

Store the generated JSON objects in an array in a private file outside the repository. Include at least one admin and use unique usernames. On macOS or Linux use file permissions `600`. The file holds salted password verifiers. Keep it private and restart the server after changing accounts.

```bash
AURVENIK_STAFF_FILE=/absolute/path/to/staff.json pnpm dev
```

Browser sessions last eight hours or until sign-out or server restart. Unconfirmed operations in a tab are scoped to the signed-in account. Use separate browser profiles to try two roles on one device. Without an accounts file, loopback starts the trusted local demo. For network binding, configuration requires a staff file and `AURVENIK_SECURE_COOKIES=1`. Place the service behind HTTPS before giving staff network access. A local HTTP practice session can use the default cookie setting. Account edits use the server file in this version.

## Practice check

Sign in as chef, dispatch 8 units, and confirm there is no outlet receipt form. Sign in as cashier in another browser profile, open the same batch and accept 7. The batch shows 2 in the bakery, 1 in transit and 7 received. The cashier cannot dispatch the remaining 2. Sign out and confirm the counter requires a session again.
