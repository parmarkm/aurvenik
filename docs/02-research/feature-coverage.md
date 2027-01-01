# Counter workflow comparison

**Reviewed 13 December 2026.** The earlier comparison could not be verified. The remaining references describe Odoo POS 18 workflows. No vendor software was operated. Acceptance follows Nu’Ark’s own workflow and measured Aurvenik results.

| Workflow | Source and verification | Aurvenik priority | Evidence to check in Aurvenik |
| --- | --- | --- | --- |
| Distinguish the operating company from receipt branding | [Nu’Ark requirement F01](../17-decisions/010-native-accounting.md) from the owner. Vendor comparison pending. | P01 | [ORG-001](../16-tasks/foundation/ORG-001.md) has a [practice check](../../tests/company-counter.spec.ts) comparing the saved company, original receipt and next sale after a restart. |
| Trading brand | [Nu’Ark business direction](../17-decisions/010-native-accounting.md). Vendor comparison pending. | P01 | [ORG-002](../16-tasks/foundation/ORG-002.md) · [Observed practice results](../18-progress/p01-evidence.md) |
| Operating sites | [Nu’Ark business direction](../17-decisions/010-native-accounting.md). Vendor comparison pending. | P01 | [ORG-003](../16-tasks/foundation/ORG-003.md) · [Observed practice results](../18-progress/p01-evidence.md) |
| Registrations | [Nu’Ark business direction](../17-decisions/010-native-accounting.md). Vendor comparison pending. | P01 | [ORG-004](../16-tasks/foundation/ORG-004.md) · [Observed practice results](../18-progress/p01-evidence.md) |
| Record mapping | [Nu’Ark business direction](../17-decisions/010-native-accounting.md). Vendor comparison pending. | P01 | [ORG-005](../16-tasks/foundation/ORG-005.md) · [Observed practice results](../18-progress/p01-evidence.md) |
| Company information | [Owner request](../17-decisions/011-company-profile.md). Vendor comparison pending. | P01-A | [PRO-001](../16-tasks/foundation/P01-A.md) · [Practice evidence](../18-progress/p01a-evidence.md) |
| Addresses and contacts | [Owner request](../17-decisions/011-company-profile.md). Vendor comparison pending. | P01-A | [PRO-002](../16-tasks/foundation/P01-A.md) · [Practice evidence](../18-progress/p01a-evidence.md) |
| Directors and signatories | [Owner request](../17-decisions/011-company-profile.md). Vendor comparison pending. | P01-A | [PRO-003](../16-tasks/foundation/P01-A.md) · [Practice evidence](../18-progress/p01a-evidence.md) |
| Statutory review | [Owner request](../17-decisions/011-company-profile.md). Vendor comparison pending. | P01-A | [PRO-004](../16-tasks/foundation/P01-A.md) · [Practice evidence](../18-progress/p01a-evidence.md) |
| Bank accounts | [Owner request](../17-decisions/011-company-profile.md). Vendor comparison pending. | P01-A | [PRO-005](../16-tasks/foundation/P01-A.md) · [Practice evidence](../18-progress/p01a-evidence.md) |
| Company documents | [Owner request](../17-decisions/011-company-profile.md). Vendor comparison pending. | P01-A | [PRO-006](../16-tasks/foundation/P01-A.md) · [Practice evidence](../18-progress/p01a-evidence.md) |
| Chart of accounts | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-001](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Accounting periods | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-002](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Opening balances | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-003](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Manual journals | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-004](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Linked reversals | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-005](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Period locks | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-006](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Trial balance | [Company accounting](../17-decisions/012-practice-books.md). Vendor comparison pending. | P02 | [ACC-007](../16-tasks/foundation/P02.md) · [Practice results](../18-progress/p02-evidence.md) |
| Start a counter order | [Restaurant guide][restaurant] documents direct orders without tables. | Core | [Counter test][checkout] adds items immediately. Table assignment can come later. |
| Correct quantities and take payment | [Selling guide][selling] documents editing a quantity and validating payment. | Core | In the [order comparison][draft], switch between prompt and touch to correct ₹300 to ₹180. Only the cashier confirms cash. The [retry test][checkout] checks one sale after a lost response. |
| Manage a menu | [POS configuration][menu] documents product availability and category assignment. | Next | Create a bakery item, change its price, then hide it. Check the next order uses the new price and the original receipt keeps its old price. |
| Read sales by product | The [order report model][report] includes product, quantity and sales amount. Verified in source. | Next | Sell one cappuccino and one loaf. Compare the screen and AI results against ₹120 and ₹60 on the receipt. Unpaid baskets contribute ₹0. |
| Print a paid receipt again | The [receipt guide][receipt] describes finding a paid order and selecting Print Receipt. | Device trial | Select a paid order by receipt number. Cancel the print dialog, then retry. Confirm one sale, the original prices and a legible physical copy. |
| Pause and resume an unpaid order | The [order list][orders] exposes Load Order for an active order. Verified in source. | Practice shift | Hold basket A, pay for B, then resume A. Check A's items and service type. Only B should appear in sales. |
| Configure pre-order permissions and booking fields | [OB-01 audit](../18-progress/ob01-ordering-billing-audit.md) found Owner-only booking. [Owner direction](../17-decisions/017-ark-counter.md#previous-authorization-for-ob-02d) changed the proposed role matrix on 31 December 2026. | P10 OB-02 | [OB-02D practice evidence](../18-progress/ob02d-evidence.md) covers configurable rights, address and PIN, dated reservations, recovery and pickup checks through [both entry methods](../10-modules/18-pos/preorder-permissions.md). |
| Verify a member on an editable order | [Counter membership](../15-roadmap/ordering-and-billing.md#ob-03b--identify-and-verify-a-member) | P10 OB-03B · Practice | [Verify](../15-roadmap/ordering-and-billing.md#v01111-practice-review) an active fictional individual using a saved ID, scanner input or verified phone. Keep price, rewards, profile access and receipt unchanged. |
| Review one verified member’s discount | [R02 lifetime allowance](../15-roadmap/ordering-and-billing.md#ob-03c--review-a-member-discount) | P10 OB-03C · Practice | [Review the included products, capped savings and total](../15-roadmap/ordering-and-billing.md#v01113-practice-review) with or without automatic billing. No discounted settlement. |
| Review the bill before charging | [Owner request and cases](../15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount) | P10 OB-03A · Practice | Compare the button and local prompt, including approved GST, unavailable GST and a fictional discount. Charge still uses ordinary prices. |
| Apply a member discount and print membership and rewards | [Owner priority](../17-decisions/017-ark-counter.md#current-authorization) and [ordinary checkout gap](../18-progress/ob01-ordering-billing-audit.md). | P10 OB-03 · Planned | Trace the [member receipt](../15-roadmap/ordering-and-billing.md#member-receipt) through payment, reprint, one award, reversal and close. Preserve walk-in service. |

## Production supplies · 18 December 2026

| Workflow | Source and verification | Aurvenik priority | Evidence to check in Aurvenik |
| --- | --- | --- | --- |
| Identify ingredients and packaging | [Starter catalogue](../10-modules/08-inventory/starter-list.md) includes source details for the IFCT and Codex transcriptions. Supplier assignments remain unverified. | Practice shift | [Catalogue trial](../../tests/material-catalog.spec.ts) checks a new item, receipt by GTIN, reorder level and disposal. |
| Manage suppliers and compare offers | Nu’Ark purchasing request. Vendor comparison pending. | Practice shift | [Purchasing exercise](../10-modules/09-purchasing/material-purchases.md) compares eligible offers and checks supplier balances. |
| Match partial deliveries to a PO | Nu’Ark purchasing request. Vendor comparison pending. | Practice shift | [Browser test](../../tests/procurement.spec.ts) checks two receipts and invoice prices. |
| Read PDF and image documents | Nu’Ark purchasing request. Real supplier samples pending. | Device trial | [Upload test](../../tests/document-reader.spec.ts) checks a PDF and a PNG with external traffic blocked. |
| Post a purchase bill | Nu’Ark requested supplier billing and inward stock. Vendor comparison pending. | Practice shift | [Browser test](../../tests/material-bills.spec.ts) posts two lines, retries a lost reply and prints without another receipt. |
| Trace a material to the outlet | Nu’Ark’s [production and stock rules](../17-decisions/005-material-stock.md). Vendor comparison pending. | Practice shift | [Ten-loaf test](../../tests/material-ledger.spec.ts) connects flour and bag usage to dispatch, outlet acceptance and two sold units. |

Use [current test results](../18-progress/current-status.md) to distinguish shipped behavior from proposed checks. For the [usability comparison](../PLAN.md), run the same order, correction and product lookup in both products on comparable hardware. Record time, taps or keystrokes, errors and recovery steps separately for manual and AI entry.

[restaurant]: https://github.com/odoo/documentation/blob/18.0/content/applications/sales/point_of_sale/restaurant.rst
[selling]: https://github.com/odoo/documentation/blob/18.0/content/applications/sales/point_of_sale.rst
[menu]: https://github.com/odoo/documentation/blob/18.0/content/applications/sales/point_of_sale/configuration.rst
[report]: https://github.com/odoo/odoo/blob/18.0/addons/point_of_sale/report/pos_order_report.py
[receipt]: https://github.com/odoo/documentation/blob/18.0/content/applications/sales/point_of_sale/receipts_invoices.rst
[orders]: https://github.com/odoo/odoo/blob/18.0/addons/point_of_sale/static/src/app/screens/ticket_screen/ticket_screen.xml
[checkout]: ../../tests/checkout.spec.ts
[draft]: ../10-modules/18-pos/ai-order-draft.md
