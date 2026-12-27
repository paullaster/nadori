import { findReceiptByPayPalOrder, reconcileByReceipt } from '@/lib/payments.ts';

export async function GET(request: Request) {
  const base = process.env['APP_URL']?.replace(/\/+$/, '') || new URL(request.url).origin;
  const orderId = new URL(request.url).searchParams.get('token');
  const receiptNumber = orderId ? await findReceiptByPayPalOrder(orderId) : null;
  if (!receiptNumber) return Response.redirect(`${base}/`, 303);
  await reconcileByReceipt(receiptNumber);
  return Response.redirect(`${base}/receipts/${receiptNumber}`, 303);
}
