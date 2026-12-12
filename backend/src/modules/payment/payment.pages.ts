import { formatNaira } from "../../utils/string.js";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const layout = (title: string, body: string) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#0b3d91;color:#121212;display:grid;place-items:center;min-height:100vh;padding:16px;box-sizing:border-box}
main{background:#fff;border-radius:16px;padding:24px;max-width:380px;width:100%}
h1{font-size:22px;margin:0 0 8px}p{margin:6px 0;color:#444}b{color:#121212}
button{width:100%;margin-top:16px;padding:14px;border:0;border-radius:10px;background:#f2b705;font:600 16px system-ui;cursor:pointer}
small{display:block;margin-top:12px;color:#777}
</style></head><body><main>${body}</main></body></html>`;

export const mockCheckoutPage = ({
  reference,
  amount,
  destination,
  paid,
}: {
  reference: string;
  amount: number;
  destination: string;
  paid: boolean;
}) =>
  layout(
    "Campus Transport checkout (test)",
    paid
      ? `<h1>Already paid</h1><p>Ticket <b>${escapeHtml(reference)}</b> is paid. Go back to WhatsApp for your QR code.</p>`
      : `<h1>Pay for your ticket</h1>
<p>Ticket <b>${escapeHtml(reference)}</b></p>
<p>To <b>${escapeHtml(destination)}</b></p>
<p>Amount <b>${formatNaira(amount)}</b></p>
<form method="post" action="/api/v1/payments/mock/${encodeURIComponent(reference)}/confirm">
<button type="submit">Pay ${formatNaira(amount)} (test mode)</button></form>
<small>Test checkout. No real money is charged. Set PAYMENT_PROVIDER=PAYSTACK to use Paystack test mode.</small>`
  );

export const paymentResultPage = (success: boolean, reference: string) =>
  layout(
    success ? "Payment successful" : "Payment pending",
    success
      ? `<h1>Payment successful ✅</h1><p>Ticket <b>${escapeHtml(reference)}</b> is active. Your QR code has been sent to you on WhatsApp.</p>`
      : `<h1>Payment not confirmed yet</h1><p>We have not received confirmation for <b>${escapeHtml(reference)}</b>. If you were charged, it will update shortly.</p>`
  );
