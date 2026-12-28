# Verify a bill-specific UPI payment in sandbox

[PAY-06 task brief](../../16-tasks/foundation/P09.md#pay-06--confirm-bill-specific-upi-in-sandbox) · [Payment Settings](payment-settings.md) · [Night close](../32-shifts/collections.md)

Use fictional orders. Run `pnpm dev:demo` to open the separate practice data root. As Owner, choose **Settings → Payments**, enable UPI for the intended order type and save **Simulated gateway**. Keep a separate Owner browser profile or private window open for the test. A phone can open the QR when it can reach the practice counter URL. With a loopback address, open the test link on the counter computer in the Owner profile.

1. As barista, build an active walk-in cart and open **Charge → UPI → Generate sandbox UPI QR**. “Review sandbox UPI checkout” opens the same UPI review. Check the bill total and reference on the QR panel.
2. Open the QR’s URL in the separate Owner session. The link opens the selected reference in **Settings → Payments → Sandbox UPI**. Alternatively, ask “Open sandbox UPI simulator”, refresh the list and choose the exact reference. Use **Simulate UPI confirmation** or **Simulate UPI failure**. This is Aurvenik’s test provider. The QR is an Aurvenik test link.
3. As barista, choose **Check UPI status**. The server compares the test provider response with the saved bill and displays verified, pending, failed, expired or cancelled. Select **Finish UPI checkout** when verified. Check the UPI amount on the receipt and in Night close. With automatic POS billing enabled and a UPI clearing account mapped, the practice invoice and clearing journal post with the receipt.
4. If the response is interrupted, reopen the same reference. Reloading the cashier tab resumes the previous attempt. Retry **Finish UPI checkout** to recover the receipt. If a verified bill has changed or its stock is unavailable, keep the reference for review and inspect the original cart and Sales before proceeding. Another tender cannot complete that same bill while the sandbox payment is pending or verified.

A pending attempt can be cancelled by its original cashier. A failed, expired or cancelled attempt leaves the bill unpaid and allows a new review. The practice QR expires with the original claim. A verified payment still has to match the original cart before a fresh claim can be used.

This slice covers a single full UPI tender on a managed walk-in cart. Counter staff continue to use the existing manual confirmation flow for other transactions. Merchant sandbox credentials, live gateway QR codes, split payments via a gateway, provider notifications and settlement follow separately.
