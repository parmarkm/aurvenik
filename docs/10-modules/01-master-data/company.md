# Company identity

**Practice guide · [F01](../../17-decisions/010-native-accounting.md) · [P01](../../15-roadmap/development.md)**

The Owner needs to identify the legal company that will keep the books. Today's [General settings](../../../web/settings/General.tsx) store what customers see on receipts. Keep that field independent. The name on a shop sign, logo or receipt cannot establish a legal company name.

Continue to the [private company profile](profile.md) for P01-A.

## ORG-001 · Create the company in v0.1.60

Open **Workspaces → Settings → General** as Owner and scroll to **Legal company** below **Business details**. Leave it blank to continue existing practice sales. Use only sample data for a trial. Once confirmed, this record is read-only. To recover a lost reply choose **Retry company** or reopen General to inspect the saved identity.

### First demonstration

Start with a practice Owner, an existing Nu’Ark trading name and one saved cash receipt. Use fictional details for the demonstration. No one needs to disclose a real registration to try it.

| Starting point | Review together | Expected outcome |
| --- | --- | --- |
| **Settings → General → Legal company**. Enter “Example Foods Private Limited” and select Private limited company. | Show the exact legal name and company type beside the existing receipt name. Explain that the receipt stays unchanged. | After the Owner confirms, reopen General. The legal identity and the receipt name remain distinct. |
| **Ask AI**. “Set the legal company to Example Foods Private Limited, a private limited company.” | Open the same editable review. A missing or ambiguous value needs the Owner’s input. | Confirming the identical proposal on an equivalent fresh counter yields the same business result. |
| Start either way, correct the name on screen, then cancel. Repeat with the model offline using General. | A changed proposal requires a fresh review. A prompt alone cannot save. | Cancellation saves nothing. Offline manual confirmation works. |

Both paths use the `company.create` operation and the same Owner permission. A failed save shows how to retry safely. A second, different proposal cannot replace an existing company. Reopen the saved record after a conflict. Preserve the working cart and existing account setup. Use the shared settings layout and keep POS the default workspace.

[ORG-001](../../16-tasks/foundation/ORG-001.md) owns the contract, failures, evidence and stopping point. The following sections cover the brand, sites, registration periods and historical preview. Correcting a confirmed identity requires a separate reviewed task. This module does not establish a tax position.

## ORG-002 · Trading brand in v0.1.61

After recording the legal company, save your receipt name under **Business details**. Choose **Review brand link** in the Trading brand card. Check both names before confirming. You can also ask “Link the current trading brand to my company”. A changed receipt name requires a fresh review. A lost response can be recovered with **Retry brand link**.

Ask “Show which company runs this café” to see the company and brand again. The link follows the current General profile. After a rename, the original name remains visible. Previously issued receipts keep their own snapshots.

[Task and checks](../../16-tasks/foundation/ORG-002.md) · [Results](../../18-progress/p01-evidence.md)

## ORG-003 · Operating sites in v0.1.62

After linking the brand, choose **Add site**. Enter a short unique code (2–12 letters, digits or hyphens), the location, state or union territory and one or more activities. Review and confirm. Repeat once per operating area. Two areas may share one address. Confirmed sites are read-only in this release. This list identifies operating sites for review. It does not change the movement of goods.

Try “Add site BAK at Basement in Maharashtra for bakery production” and “Add site CAF at Ground floor in Maharashtra for café service and retail”. These are examples only. Select the real state when configuring a business. An ambiguous activity or incomplete location needs manual input.

[Task and checks](../../16-tasks/foundation/ORG-003.md) · [Results](../../18-progress/p01-evidence.md)

For counter use in v0.1.118, the Owner separately [assigns the outlet](../../00-index/employees.md#check-the-counter-outlet) in **Settings → POS**. A registered site can exist without this assignment. **Record mapping** below is a historical preview.

## ORG-004 · Registrations in v0.1.63

After adding sites, choose **Add registration**. Select a site, choose Registered or Unregistered, supply the GSTIN when registered and enter the inclusive dates covered by the review. Check against your records before confirmation. The dates define the period you reviewed. They do not set an expiry date on a government registration. You can add the next period starting the following day. Overlapping records are rejected. Confirmed periods cannot be edited in this release.

For a practice run, try “Record site CAF as unregistered from 2026-01-01 through 2026-12-31”. Use **Status on** to compare operating sites on a date. Without coverage, status is Unknown. Two sites can share a GSTIN within its state or union territory. Format and state checks run locally. This does not establish eligibility, verify an identifier with the GST portal, calculate GST or authorize claims.

[Task and checks](../../16-tasks/foundation/ORG-004.md) · [Results](../../18-progress/p01-evidence.md)

## ORG-005 · Record mapping in v0.1.64

As Owner go to **Settings → General → Record mapping → Preview mapping**. The prompt “Preview existing record mapping” opens the same read-only result. The report covers stored paid sales, supplier material bills and completed bakery output. It excludes unpaid carts, unbilled receipts, incomplete production and purchased resale lots. No record is reassigned and no opening balance is created.

| Source | Date and amount | Site used for a candidate |
| --- | --- | --- |
| Receipt | Payment’s India calendar date and full paid amount | Exactly one site offering café service or retail |
| Supplier bill | Invoice date and total including recorded tax | The sole site when only one exists. Multiple sites require evidence of receipt. |
| Completed batch | Actual production date and units produced | Exactly one site with bakery production |

A candidate needs the legal company, linked trading brand, a unique matching site and reviewed status on the record date. The current activities are a proposal for older history. They cannot prove historical ownership. Unresolved rows identify the missing information. Totals cover all rows, including those on other pages. Each page request takes a fresh snapshot. Choose **Refresh mapping** after a change or a new sale.

This practice preview reads the full source history for totals and sends up to 20 detail rows per page. Measure response time with shop-scale data before live use. A real migration requires its own reviewed task.

[Task and checks](../../16-tasks/foundation/ORG-005.md) · [Results](../../18-progress/p01-evidence.md)
