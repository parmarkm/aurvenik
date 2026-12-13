# v0.1.11 · Scan a menu item

**BC-001** — The operator can assign one optional numeric code to a menu item. The code contains 6 to 18 digits and keeps its leading zeros. Each code is unique across active and archived items. It is a lookup value only. No check digit or GS1 interpretation is performed.

| On screen | AI prompt | Expected result |
| --- | --- | --- |
| Open Menu items, choose Cappuccino and type or scan 00123456 into Barcode | In Edit with AI, “Assign barcode 00123456 to Cappuccino” | The editor displays all eight digits. Pressing Enter in the field does not save. Review and choose Save item. |
| In Point of sale, focus search and scan 00123456 twice with Enter after each | In Order with AI, “Add 2 of barcode 00123456” | Two cappuccinos cost ₹240 at the original sample price. Prompt proposals need approval. A scan is a deliberate add, equivalent to a tap. |
| Clear the field and save | In Edit with AI, “Remove barcode from Cappuccino” | The original code no longer adds a product. Past receipts retain the original item and price. |

**BC-002** — A USB or Bluetooth reader in keyboard mode should type the code and send Enter. The slash key focuses the POS search from outside text fields. Successful scans clear the field for the next item. Invalid, unknown or archived codes leave the basket alone. A held key cannot exceed 99 units per item or 100 distinct products. A manual scan invalidates a pending AI proposal. No scan can take payment.

**Device trial** — Compare typing a code and Enter with scanning it on the intended device. Check the leading zeros, first scan, immediate rescan, unknown code and manual correction. A browser receiving keystrokes does not establish scanner or driver compatibility. Camera scanning, scale barcodes, label generation and batch traceability remain separate work.

[Lookup and model tests](../../../tests/scan.test.ts) · [Menu persistence](../../../tests/barcode-item.test.ts) · [Browser checks](../../../tests/barcodes.spec.ts).
