# Staff sign-in for the practice counter

When staff sign-in is enabled, every business API requires a staff session. An administrator configures separate usernames for each person.

| Role | Write access |
| --- | --- |
| Chef (`chef`) | Recipes, batch plans, actual production and bakery dispatch |
| Cashier (`cashier`) | Outlet receipts, counter orders and checkout |
| Dispatch helper (`dispatch-helper`) | Bakery dispatch |
| Receiving helper (`receiving-helper`) | Outlet receipts |
| Executive Chef or Owner (`admin`) | All of the above, plus menu and settings administration |

The Chef and helpers start in Batches. The cashier can open POS, Batches and Sales. Signed-in staff can still read shared operational data through the API. Draft AI requests can open a workflow, and the same server permission check applies to the confirmation. Waste and refund approvals and second sign-off are separate workflows.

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
