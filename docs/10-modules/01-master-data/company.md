# Company identity

**Practice guide · [F01](../../17-decisions/010-native-accounting.md) · [P01](../../15-roadmap/development.md)**

The Owner needs to identify the legal company that will keep the books. Today's [General settings](../../../web/settings/General.tsx) store what customers see on receipts. Keep that field independent. The name on a shop sign, logo or receipt cannot establish a legal company name.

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

[ORG-001](../../16-tasks/foundation/ORG-001.md) owns the contract, failures, evidence and stopping point. Brand links, operating sites, registration mapping and any correction to a confirmed legal identity need subsequent tasks. This module does not establish a tax position.
