# P01-A · Owner profile practice evidence

[Decision 011](../17-decisions/011-company-profile.md) · [Tasks and acceptance](../16-tasks/foundation/P01-A.md) · [Walkthrough](../10-modules/01-master-data/profile.md) · [Current status](current-status.md)

The documentation-first [scope revision](https://github.com/parmarkm/aurvenik/commit/4a54f74) preserved v0.1.64 and updated the roadmap, decision, architecture, workflow and briefs. All 821 local links and 24 anchors were checked across 85 Markdown files. No software changed in that revision.

Use fictional details in `pnpm dev:demo` with Node 24, pnpm 11.25 and Chromium. Each candidate uses the same [Owner request and review](../../web/settings/profile/Editor.tsx), [prompt routing](../../shared/profilePrompt.ts), [validated command](../../shared/profile.ts), [private server store](../../server/store/profile.ts) and [access tests](../../server/profile.test.ts). The browser fixture uses the default route with inference offline. Each candidate runs `pnpm build`, `pnpm lint`, focused `pnpm exec vitest run` and `pnpm exec playwright test` including the [checkout restart trial](../../tests/company-counter.spec.ts). The existing bundle size warning and 17 length warnings remain. Additional warnings or failed checks are recorded below.

**Upgrade and recovery.** For each version prepare two isolated copies of a stopped [v0.1.64 counter](https://github.com/parmarkm/aurvenik/tree/3294e2d) with three users, one ₹180 sale, one reserved cart, 10 available loaves, settings, company, brand, two sites and two registrations. Compare those records and materials after opening one copy in the candidate. Save the abbreviation, retry, restart and replay. Verify one redacted audit. A second intentional sale and retry must yield ₹360. Open the other untouched copy on the original build to verify the starting records. Never downgrade in place. Use the individual task checks for the additional sections.

**Rollout limits.** Shop LAN inference, physical printing, real files, registry verification, compliance, protected backup storage and live approval remain unverified. These records have no posting, tax, stock, staff permission or payment effects.

## v0.1.65 · Company information

A01 → P01-A → [PRO-001](../16-tasks/foundation/P01-A.md) · Owner · `profile.details`

| Acceptance | Practice evidence |
| --- | --- |
| PRO-001-A | [Browser tests](../../tests/profile.spec.ts) required a legal identity. At 320 and 1280 px the prompt and manual form showed the saved P01 names and identical confirmed details after cancellation, correction and reload. [Validation](../../shared/profile.test.ts) rejected invalid identifiers and dates. Receipt settings were unchanged. |
| PRO-001-B | [API tests](../../server/profile.test.ts) covered permission denial, races, conflicts, redacted activity and stale input. The same approved request recovered a lost reply. [Interrupted activity](../../server/store/profile.test.ts) rolled back and replay after restart returned the original result. |

**2/2 passed.** 98 focused tests passed. The first Chromium pass timed out finding the year selector. After adding its explicit accessible label all four profile and checkout tests passed. Two existing Settings prompt checks passed separately. Build, lint, upgrade and separate restore passed.

## v0.1.66 · Addresses and contacts

A02 → P01-A → [PRO-002](../16-tasks/foundation/P01-A.md) · Owner · `profile.contacts`

| Acceptance | Practice evidence |
| --- | --- |
| PRO-002-A | [Address form](../../web/settings/profile/contactFields.ts) and [validation](../../shared/profileContacts.test.ts) covered three independent addresses, two emails, three phone purposes, URL and invalid entries. |
| PRO-002-B | [320 px browser test](../../tests/profile-contacts.spec.ts) compared all 24 entries with a prompted and retyped phone number. Reopening showed the three addresses. The prior abbreviation and receipt settings remained unchanged. |

**2/2 passed.** 132 focused checks and 5 Chromium cases passed. Build, lint, upgrade and separate restore passed.

## v0.1.67 · Directors and signatories

A03 → P01-A → [PRO-003](../16-tasks/foundation/P01-A.md) · Owner · `profile.directors`

| Acceptance | Practice evidence |
| --- | --- |
| PRO-003-A | [Director operations](../../server/profileDirectors.test.ts) confirmed two records, rejected bad dates, DIN, overlap, unknown staff and missing scope. Existing active usernames linked without changing access. [Date tests](../../shared/profileDirectors.test.ts) checked both boundaries. |
| PRO-003-B | [Browser trial](../../tests/profile-directors.spec.ts) used [the register](../../web/settings/profile/Directors.tsx) to end one term. Both methods showed only the current signer. All directors retained the former term and leading-zero DIN. |

**2/2 passed.** 154 focused checks and 6 Chromium cases passed. Build, lint, upgrade and separate restore passed.

## v0.1.68 · Statutory review

A04 → P01-A → [PRO-004](../16-tasks/foundation/P01-A.md) · Owner · `profile.licences`

| Acceptance | Practice evidence |
| --- | --- |
| PRO-004-A | [Profile GST entry and lookup](../../tests/profile-licences.spec.ts) reused the [General registration editor](../../web/settings/company/Registrations.tsx). The bakery query selected BAK. The consolidated view showed both sites. [Server checks](../../server/profileLicences.test.ts) rejected unknown sites, duplicates and reversed dates. |
| PRO-004-B | [Date and site checks](../../shared/profileLicences.test.ts) covered ambiguity, missing periods, expired, undated, today, day 60 and day 61. The [licence list](../../web/settings/profile/Licences.tsx) showed the same upcoming FSSAI renewal by prompt and button and flagged missing CIN. |

**2/2 passed.** 194 focused checks and 10 Chromium cases passed. Build, lint, upgrade and separate restore passed. A second two-case Chromium run included direct entry in the profile and proved General then showed one saved period with no duplicate profile record.

## v0.1.69 · Bank accounts

A05 → P01-A → [PRO-005](../16-tasks/foundation/P01-A.md) · Owner · `profile.banks`

| Acceptance | Practice evidence |
| --- | --- |
| PRO-005-A | [Bank checks](../../server/profileBanks.test.ts) kept different collection and payment accounts and rejected duplicate identifiers and competing defaults. A previous default was released before reassignment. [Format checks](../../shared/profileBanks.test.ts) covered malformed IFSC and leading zeros. |
| PRO-005-B | [The masked list](../../web/settings/profile/Banks.tsx) showed only the last four digits on both paths. [The mobile retry trial](../../tests/profile-banks.spec.ts) saved two revisions, preserved receipt settings and checked a new sale and audit for unintended disclosure. The Owner policy and [provider isolation](../../shared/profile/bankPrompt.test.ts) checks passed. |

**2/2 passed.** 230 focused checks and 9 Chromium cases passed. Build, lint, upgrade and separate restore passed.

## v0.1.70 · Company documents

A06 → P01-A → [PRO-006](../16-tasks/foundation/P01-A.md) · Owner · `profile.documents`

| Acceptance | Practice evidence |
| --- | --- |
| PRO-006-A | [The file store](../../server/store/profileDocuments.ts) and [API tests](../../server/profileDocuments.test.ts) rejected bad bytes, wrong links and unauthorized requests. Concurrent replay, rollback and restart retained exact versions. [Browser downloads](../../tests/profile-documents.spec.ts) matched both original PDFs byte for byte and flagged renewal. [Private images](../../tests/profile-images.spec.ts) preserved receipt branding and linked the QR to a masked account. |
| PRO-006-B | [Offline extraction](../../web/settings/profile/Certificate.tsx) rejected the wrong company. A matching PDF supplied CIN, PAN and incorporation date, kept the prior abbreviation editable and made no upload before review. [Parser checks](../../shared/profile/certificate.test.ts) covered unreadable and conflicting fields. |

**2/2 passed.** The first type check found a test fixture typing error. The first broad test run passed 847 of 850 Vitest checks. The profile privacy rule intercepted three barcode commands. After narrowing the rule for explicit product barcodes and testing mixed private requests, all 882 focused tests passed across 55 files. Chromium passed 66 cases in the broad run and 45 in the final affected run, with overlap. Build, lint, type checks, upgrade and separate restore passed. Visual checks covered the desktop and a 360 px phone with CIN visible on opening.

## Phase result

**12/12 practice criteria passed.** Use v0.1.70 for the profile and the corrected [barcode prompt routing](../../tests/assistant-routing.test.ts). The [account switching trial](../../tests/company-switch.spec.ts) confirmed that pending Owner approval cannot carry over to a Barista. P02 remains a separate phase.
