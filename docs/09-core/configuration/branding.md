# v0.1.20 · Business branding

A trusted operator can preview a design and apply it to the counter and future sales. The upgrade preserves the current business name and appearance. Use practice data.

## Try the supplied design

1. Open **Settings → General**. Check the business name, address and phone. Save any changes. **Receipts** controls contact visibility and the optional footer for both documents.
2. In **Branding**, select **Use Nu'Ark preset**. The design uses the original wordmark embedded in the supplied invoice, DejaVu Sans regular and bold, warm ivory `#FAF7F2`, cocoa brown `#4A3426`, soft sage `#A7B89A` and muted gold `#C9A24E`. Both logo slots start with the same artwork.
3. Choose **Replace** to select another image or **Remove** to leave a slot empty. Use a wide image with little surrounding whitespace for the clearest small print. The primary logo appears on the counter and A4 invoices. The secondary logo appears on thermal receipts.
4. Compare **A4 invoice** and **Receipt** in the sample preview. Select **Stationery** or **Minimal**, a print font and invoice colours. Thermal printing uses grayscale. The app checks contrast between text and paper and chooses readable table headings.
5. Choose **Save changes**. **Discard** restores your last saved design. **Reset to default** previews the original Aurvenik design and still requires a save.
6. Make one practice sale. From the receipt, choose **View invoice** to see the A4 version. Reopen it through **Sales** or **Ask AI**. See the [invoice checks](../../10-modules/20-billing/receipt-printing.md).

![Nu'Ark branding settings and the live invoice preview](../../05-ux-design/counter/branding.png)

## Contracts and checks

| ID | Screen and prompt | Shared operation and stop condition |
| --- | --- | --- |
| SET-005 | Select the preset or ask “Use the Nu'Ark preset”. | The same settings draft shows the logo, palette, layout and font. Nothing is saved until approval. A preset replaces the whole branding draft. General, Receipts and AI are independent. |
| SET-006 | Change one setting or ask “Use the minimal invoice layout”, “Set print font to DejaVu Sans” or “Set invoice accent to #A7B89A”. | One supported target changes in the preview. Other choices stay in place. Repeating the same request leaves the same draft. Verify changing a colour manually after a prompt, then discard. |
| SET-007 | Replace or remove either logo with the file picker. | Selection and removal stay local to the draft. AI has no file access. A damaged or oversized image leaves the previous selection in place. A failed upload can be retried. |

The assistant classifies one request at a time. The application checks the actual words against the supported presets, layouts, fonts and six-digit colour values. File selection and **Save changes** always require the operator. The editor also works with AI disabled.

The browser decodes PNG, JPEG or WebP files up to 5 MB each, scales them to fit 1024 × 1024 and exports a PNG of at most 512 KiB. On save, the server checks the PNG, stores it once per SHA-256 digest and checks both references before writing the branding settings. These files stay in the local counter database. Removing a logo from the current design leaves stored images available to old receipts. A network failure after a successful upload can leave an unreferenced image. There is no automatic deletion.

The two built-in layouts use live sale fields. The counter accepts no executable templates, arbitrary SVG uploads, external logo URLs or custom font files. The bundled [DejaVu licence](../../../public/branding/DejaVu-LICENSE.txt) covers the local font files. Keep the built-in logo and font files available for reprints.

Run `pnpm test` and `pnpm test:e2e`. Check [upload and restart tests](../../../server/logos.test.ts), [screen and prompt parity](../../../tests/branding.spec.ts) and [printing](../../../tests/invoice.spec.ts). Scope ends at a reviewed local demo sale. Staff permissions, customer records and tax invoicing require separate work.
