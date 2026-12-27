import { handleMpesaCallback } from '@/lib/payments.ts';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      Body?: {
        stkCallback?: {
          CheckoutRequestID?: unknown;
          CallbackMetadata?: { Item?: { Name?: string; Value?: unknown }[] };
        };
      };
    };
    const callback = body.Body?.stkCallback;
    const id = callback?.CheckoutRequestID;
    if (typeof id === 'string' && id.length <= 100) {
      const code = callback?.CallbackMetadata?.Item?.find((i) => i.Name === 'MpesaReceiptNumber')?.Value;
      await handleMpesaCallback(id, typeof code === 'string' ? code : undefined);
    }
  } catch (error) {
    console.error('M-Pesa callback could not be processed:', error);
  }
  return Response.json({ ResultCode: 0, ResultDesc: 'Accepted' });
}
