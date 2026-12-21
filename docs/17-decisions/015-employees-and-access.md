# 015 · Employees, staff accounts and responsibilities

**20 December 2026 · Owner request for P04 · Practice**

[Roadmap](../15-roadmap/development.md) · [F06 and F07](010-native-accounting.md) · [Module contract](013-module-boundaries.md) · [Operating decisions](../00-index/nuark-operational-decisions.md) · [Acceptance](../16-tasks/foundation/P04.md)

At v0.1.83 a named login has a role, a password and an audit trail. There is no employee record or site assignment. The Executive Chef can review waste, but only the Owner can decide a shortage. The Owner requested completion of P04. This decision resolves the recorded shortage discrepancy and retains the existing account and cash controls.

## Separate people from accounts

- An Owner records an employee code, name, job and active status under the legal company. A person can work without a login. Keep three active logins at most, regardless of the number of employees. Create and secure accounts in Staff. Do not collect identity documents, wages or passwords in employee records.
- A link to one named non-Owner login is optional. Protect the identity behind recorded work by keeping the code and an established account link stable. Use a different account for a different person. Support later linking, corrections, changes of responsibility and archival. Disable the account before retiring a linked employee. Prevent a retired employee from acting. Keep Owner authority separate and exclude the Owner from future staff productivity. Existing second-signer safeguards still apply.
- The current stock engine has one bakery and one outlet. The Owner explicitly associates these positions with P01 operating sites before granting local duties. A site for each position must support its activity. One site can serve both if it supports both. Keep the two positions distinct. Bindings are stable to preserve the meaning of earlier stock reports. No inference from names, GSTINs or distance. P05 owns per-site material balances.

## Authority at the point of action

Use role permissions as an upper bound. For linked accounts the Owner explicitly checks each available duty at the associated site. An empty assignment grants no scoped duties. An unlinked account keeps its prior role behaviour for compatibility and never gains Executive Chef shortage authority. A change of role cannot turn a stored duty into authority outside that role.

| Action | Role ceiling | Scope |
| --- | --- | --- |
| Receive materials or accept a supplier invoice | Bakery or Executive Chef | Bakery |
| Send finished goods | Bakery, Executive Chef or Dispatch helper | Bakery |
| Receive finished bakery or resale products | Café, Barista or Receiving helper | Outlet |
| Decide counted shortages | Executive Chef | Separate permission at each position |
| Pay a supplier or record a credit | Owner | Company. A stock return is a separate existing stock review. |
| Review the ledger, GST and employee assignments | Owner | Company. Operational sales and purchase reports retain their current limits. |
| Inspect or change Settings, including [OTP configuration](../16-tasks/foundation/P07-OTP.md) | Owner | Server and screen both require the admin permission. Only the Owner sees the gateway address. No role can read a saved token. |
| Verify a customer's phone | Owner, Café or Barista | Counter only. Requires enabled delivery and explicit permission for each send. No gateway details are exposed to staff. |
| Salary | No operational permission in P04 | P10 owns payroll. A job title or inventory permission never grants payroll rights. |

The Owner retains all current administrative rights. Existing role checks for checkout, count, sign-off, production, waste and shared stock availability remain. Receiving a product gives no material receipt right. A scoped Executive Chef can read and decide only permitted shortage reports. Supply a report number, find its stored location and check permission there. Preserve counts, reason, actor, time, reservation conflicts and partial recovery. Show the same response for missing and inaccessible reports. A stock review alone cannot open cash counts, closing settings, signatures or Books.

## Confidentiality and continuity

Keep employee data and commands local. Both entry paths resolve the same authorized operations and require human approval. A form or a prompt cannot supply authority. Recheck current role, assignment and data at approval. Audit changes and denials without recording sensitive payloads. Reject stale reviews, and repeat a lost approval with its original ID and actor. Revoke the affected session after an access change. Switching accounts invalidates previews. Retain existing accounts, sales, stock, history and operational reports during upgrade. No payroll, refunds, stock migration, P05 work or live rollout is authorized here.

## Customer privacy and Settings

21 December 2026 · The Owner requires [DP-01 through DP-04](../16-tasks/foundation/P07-privacy.md). The existing admin permission alone authorises the Settings menu, settings prompts and configuration endpoints. The same permission is required for erasure, alongside current counter access. No role gains this authority by holding a separate review or production duty. Use the [privacy procedure](../10-modules/26-customers/privacy.md) before granting any future access.
