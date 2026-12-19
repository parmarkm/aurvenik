# Company profile · Owner walkthrough

[Scope decision](../../17-decisions/011-company-profile.md) · [Tasks and acceptance](../../16-tasks/foundation/P01-A.md) · [Release state](../../18-progress/current-status.md)

Start with `pnpm dev:demo` and fictional data. Under **Workspaces → Settings → General** create the [legal company](company.md), link its trading name and record operating sites and dated GST status. Open **Settings → Company profile**. The legal name remains read-only. These steps apply to the practice release. The financial year setting records the first month and creates no accounting periods.

| Version | Screen action | Ask AI example |
| --- | --- | --- |
| [0.1.65](../../18-progress/p01a-evidence.md) | Review company information. Enter abbreviation, CIN, PAN, TAN, incorporation date, nature of business and financial year start. | Set company abbreviation to EFP |
| [0.1.66](../../18-progress/p01a-evidence.md) | Enter registered, corporate and correspondence addresses, primary, alternate and WhatsApp numbers, official and accounts emails and website. | Set company phone to 9876543210 |
| [0.1.67](../../18-progress/p01a-evidence.md) | Add a director, DIN, designation, appointment, contact details and optional staff link. Review signing authority and record resignation when applicable. | Add director Asha Rao · Show authorised signatories |
| [0.1.68](../../18-progress/p01a-evidence.md) | Review registrations by site, add licences, check upcoming expiry dates and follow up on gaps. | Show all company registrations · Which GSTIN applies to the bakery? · Which licences are expiring in the next 60 days? · Identify missing statutory information in our company profile |
| [0.1.69](../../18-progress/p01a-evidence.md) | Register multiple bank accounts with branch, holder, number, IFSC, type, UPI, gateway reference and default uses. | Add bank account · Show company bank accounts |
| [0.1.70](../../18-progress/p01a-evidence.md) | Attach and renew evidence, corporate logo, seal, signature or payment QR. Choose a local certificate and review recognised fields. | Add company document · Extract the company details from this incorporation certificate |

**Company information and contacts.** The short name is optional. Company identifiers use local format checks. No registry lookup is performed. Open **Addresses and contacts** to record the three addresses independently. A supplied PIN must have six digits. The customer-facing address and phone still come from General.

Each change requires a review and explicit confirmation. Edit the draft to correct a value, cancel to abandon it, or retry an uncertain response with the original approval. Reload after a stale edit. The manual controls remain available when inference is offline. Document prompts require the Owner to select a file. Never enter a bank password, OTP, API key or PIN.

**Directors and signatories.** Use the eight-digit DIN, keeping any leading zeros. The appointment date starts a term. The resignation date is the first day the person is out of office. A new appointment can start then. DIN and start date stay fixed on confirmed terms. The signatory list shows current terms with an explicit scope. An optional staff username must already be active at the time of linking. Changing the link leaves the person's account and privileges unchanged.

Keep separate registrations for applicable premises, including FSSAI, trade, shops and establishments, professional tax, EPFO, ESIC, Udyam and other local requirements. Choose **Tax and licences → Add registration** to add GSTIN and its reviewed dates. Both this form and General use the same saved periods. Use **GSTIN lookup** to filter by code or activity and **Status on** to inspect a date. If multiple sites match, check each one.

For other registrations choose **Add licence**. A blank operating site covers the company. Use **Edit licence** to renew an existing entry. **Expiring in 60 days** includes today and day 60 on the India calendar. Ask for a window of 1–365 days. The full list identifies expired entries and records with no expiry date. **Review missing information** lists gaps including missing P01 coverage and mismatched company PAN and GSTIN. Never assume either liability or exemption from missing data. Notices are shown in the app. Check against source documents.

**Bank accounts.** Enter the bank, branch, account holder, account number, IFSC and type. Use 9–18 digits for the account number in this practice release. Keep leading zeros. Check both identifiers before confirming. They are fixed on a saved record. The list shows only the last four digits. Open Edit as Owner to inspect the private details. Clear a previous default before assigning another account for that use. The optional gateway field stores a public merchant reference only. No gateway connection or funds movement occurs.

Keep incorporation, PAN, TAN, GST, FSSAI, bank evidence, board resolutions and other records with the relevant expiry and version. Uploaded corporate assets do not replace receipt branding or authorise a payment or signature.

## Add and retrieve company documents

- Select **Documents → Add company document**. Choose the type, title and optional dates. Link an existing record if appropriate. A director signature requires a director term. A payment QR requires a bank account. Check the masked account before saving.
- Select a PDF up to 6 MiB or a PNG, JPEG or WebP up to 5 MiB. PDFs retain the original bytes. Images are redrawn as PNG with a 1,024 pixel maximum edge and a 512 KiB storage limit. Inspect the result, especially small text and QR codes. Retain the original offline. Logos, seals, signatures and QR images require an image file.
- Use **New version** to replace a file for the same purpose and linked record. Confirm the file name and any changed dates. **Version history** provides separate downloads. Versions remain stored. The Owner can see due and expired dates in Documents. No automatic messages are sent.
- Try “Add company seal”, “Add director signature”, “Add payment QR” or “Show company documents”. The prompt opens the workflow. The Owner selects files and approves any upload.

## Extract a draft without storing a file

Choose **Documents → Read incorporation certificate**. Select a PDF, PNG or JPEG up to 12 MiB and 10 pages. Text recognition runs in the browser with the bundled English reader for photos and scanned pages. Use clear labels for Company Name, CIN, PAN, TAN and Date of Incorporation. The reader can also match the explicit “I hereby certify that … is incorporated” company clause. It recognises ISO dates and numeric day, month, year formats. Check every value. The company must match the saved legal name or, when a name is unavailable, the saved CIN. A mismatch or an unreadable value needs manual review. Recognition depends on layout and scan quality.

**Open company draft** merges recognised fields into Company information. Check the changes and confirm or cancel. To keep the certificate itself use the separate upload workflow above.

**Before live use** protect the host, transport, database, downloaded copies and backups. Use trusted files only. Format checks do not scan files for malware. The practice database stores private records and attachments without separate application-level encryption. Review retention and access requirements with the business before recording real personal data.
