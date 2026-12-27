/**
 * Payment providers. Nothing here reports a payment as completed unless the
 * provider itself says the money moved.
 */
import { UserError } from './errors.ts';
import type { CurrencyCode } from './currency.ts';
import type { PaymentGateway } from './types.ts';

export type GatewayMode = 'live' | 'sandbox';

export type PaymentCheck =
  | { status: 'pending' }
  | { status: 'failed' }
  | { status: 'completed'; reference?: string };

const env = (name: string): string => process.env[name]?.trim() ?? '';

const TIMEOUT_MS = 20_000;

function appUrl(): string {
  return env('APP_URL').replace(/\/+$/, '');
}

/**
 * OAuth tokens last up to hours. Providers throttle clients that request one per
 * call (Daraja answers 403), which would stall payment confirmation.
 */
const tokens = new Map<string, { value: string; expiresAt: number }>();

/** For requests that are safe to repeat: rides out brief DNS or connection failures. */
async function fetchWithRetry(url: string, init: RequestInit, attempts = 3): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      if (attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
}

async function accessToken(provider: string, url: string, init: RequestInit): Promise<string> {
  const key = `${url}|${new Headers(init.headers).get('Authorization')}`;
  const cached = tokens.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const res = await fetchWithRetry(url, init);
  if (!res.ok) throw new Error(`${provider} authentication failed (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in?: number | string };
  // Renew a minute early.
  const lifetime = Math.max(0, Number(data.expires_in ?? 0) - 60) * 1000;
  tokens.set(key, { value: data.access_token, expiresAt: Date.now() + lifetime });
  return data.access_token;
}

/** Test-mode credentials never take donations in production unless explicitly allowed. */
function modeAllowed(mode: GatewayMode): boolean {
  return (
    mode === 'live' ||
    process.env.NODE_ENV !== 'production' ||
    env('ALLOW_SANDBOX_PAYMENTS') === 'true'
  );
}

export function gatewayMode(gateway: 'mpesa' | 'paypal'): GatewayMode {
  if (gateway === 'mpesa') return env('MPESA_ENV') === 'production' ? 'live' : 'sandbox';
  return env('PAYPAL_MODE') === 'live' ? 'live' : 'sandbox';
}

/** Payment methods that are fully configured. Anything else is not offered. */
export function enabledGateways(): PaymentGateway[] {
  const enabled: PaymentGateway[] = [];
  const mpesaKeys = ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET', 'MPESA_SHORTCODE', 'MPESA_PASSKEY'];
  if (mpesaKeys.every(env) && (env('MPESA_CALLBACK_URL') || appUrl()) && modeAllowed(gatewayMode('mpesa'))) {
    enabled.push('mpesa');
  }
  if (env('PAYPAL_CLIENT_ID') && env('PAYPAL_CLIENT_SECRET') && appUrl() && modeAllowed(gatewayMode('paypal'))) {
    enabled.push('paypal');
  }
  return enabled;
}

/* ---------------------------------------------------------------- M-Pesa */

const mpesaBase = () =>
  gatewayMode('mpesa') === 'live' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';

export function normalizeMsisdn(input: string): string {
  const digits = input.replace(/\D/g, '');
  const national = digits.replace(/^(254|0)/, '');
  if (!/^[17]\d{8}$/.test(national)) {
    throw new UserError('Enter a valid Safaricom M-Pesa number, for example 0712345678.');
  }
  return `254${national}`;
}

async function mpesaPost(path: string, body: Record<string, unknown>) {
  const auth = Buffer.from(`${env('MPESA_CONSUMER_KEY')}:${env('MPESA_CONSUMER_SECRET')}`).toString('base64');
  const token = await accessToken('M-Pesa', `${mpesaBase()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });

  // Daraja expects East Africa Time (UTC+3) as YYYYMMDDHHmmss.
  const timestamp = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().replace(/\D/g, '').slice(0, 14);
  const shortcode = env('MPESA_SHORTCODE');
  return fetch(`${mpesaBase()}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: Buffer.from(`${shortcode}${env('MPESA_PASSKEY')}${timestamp}`).toString('base64'),
      Timestamp: timestamp,
      ...body,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** Sends the STK prompt and returns Safaricom's CheckoutRequestID. */
export async function startMpesaPayment(input: {
  phone: string;
  amountKes: number;
  receiptNumber: string;
}): Promise<string> {
  // PayBill: CustomerPayBillOnline. Till: CustomerBuyGoodsOnline with MPESA_PARTY_B = till number.
  const res = await mpesaPost('/mpesa/stkpush/v1/processrequest', {
    TransactionType: env('MPESA_TRANSACTION_TYPE') || 'CustomerPayBillOnline',
    Amount: input.amountKes,
    PartyA: input.phone,
    PartyB: env('MPESA_PARTY_B') || env('MPESA_SHORTCODE'),
    PhoneNumber: input.phone,
    CallBackURL: env('MPESA_CALLBACK_URL') || `${appUrl()}/api/payments/stk-callback`,
    AccountReference: input.receiptNumber.slice(-12),
    TransactionDesc: 'Donation',
  });
  const data = (await res.json().catch(() => ({}))) as {
    ResponseCode?: string;
    CheckoutRequestID?: string;
    errorMessage?: string;
  };
  if (!res.ok || data.ResponseCode !== '0' || !data.CheckoutRequestID) {
    console.error('M-Pesa STK push rejected:', res.status, data.errorMessage ?? data.ResponseCode);
    throw new UserError('M-Pesa could not send the payment prompt. Check the number and try again.');
  }
  return data.CheckoutRequestID;
}

export async function checkMpesaPayment(checkoutRequestId: string): Promise<PaymentCheck> {
  const res = await mpesaPost('/mpesa/stkpushquery/v1/query', { CheckoutRequestID: checkoutRequestId });
  const data = (await res.json().catch(() => ({}))) as { ResultCode?: string | number };
  // While the donor has not answered the prompt, Daraja replies with an error and no ResultCode.
  if (!res.ok || data.ResultCode === undefined) return { status: 'pending' };
  const code = String(data.ResultCode);
  if (code === '0') return { status: 'completed' };
  if (code === '4999') return { status: 'pending' };
  return { status: 'failed' };
}

/* ---------------------------------------------------------------- PayPal */

const paypalBase = () =>
  gatewayMode('paypal') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

async function paypalRequest(path: string, init: { method: string; body?: unknown; requestId?: string }) {
  const auth = Buffer.from(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`).toString('base64');
  const token = await accessToken('PayPal', `${paypalBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });

  return fetch(`${paypalBase()}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.requestId ? { 'PayPal-Request-Id': init.requestId } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

interface PayPalOrder {
  id: string;
  status: string;
  links?: { rel: string; href: string }[];
  purchase_units?: {
    payments?: { captures?: { id: string; status: string; amount: { value: string; currency_code: string } }[] };
  }[];
}

export async function startPayPalPayment(input: {
  amountOriginalCents: number;
  currency: CurrencyCode;
  receiptNumber: string;
  campaignTitle: string;
}): Promise<{ orderId: string; approveUrl: string }> {
  const res = await paypalRequest('/v2/checkout/orders', {
    method: 'POST',
    requestId: input.receiptNumber,
    body: {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: input.receiptNumber,
          description: `Contribution to ${input.campaignTitle}`.slice(0, 127),
          amount: { currency_code: input.currency, value: (input.amountOriginalCents / 100).toFixed(2) },
        },
      ],
      application_context: {
        return_url: `${appUrl()}/api/payments/paypal/return`,
        cancel_url: `${appUrl()}/?payment=cancelled`,
        shipping_preference: 'NO_SHIPPING',
        user_action: 'PAY_NOW',
      },
    },
  });
  const order = (await res.json().catch(() => ({}))) as PayPalOrder;
  const approveUrl = order.links?.find((l) => l.rel === 'approve' || l.rel === 'payer-action')?.href;
  if (!res.ok || !order.id || !approveUrl) {
    console.error('PayPal order creation failed:', res.status);
    throw new UserError('PayPal could not start the payment. Please try again.');
  }
  return { orderId: order.id, approveUrl };
}

/** Captures an approved order, then confirms the captured amount matches the pledge. */
export async function checkPayPalPayment(
  orderId: string,
  expected: { amountOriginalCents: number; currency: string },
): Promise<PaymentCheck> {
  const path = `/v2/checkout/orders/${encodeURIComponent(orderId)}`;
  let res = await paypalRequest(path, { method: 'GET' });
  // An unapproved order expires at PayPal and is then no longer found.
  if (res.status === 404) return { status: 'failed' };
  if (!res.ok) return { status: 'pending' };
  let order = (await res.json()) as PayPalOrder;

  if (order.status === 'APPROVED') {
    res = await paypalRequest(`${path}/capture`, { method: 'POST', body: {}, requestId: `capture-${orderId}` });
    if (!res.ok) return { status: 'pending' };
    order = (await res.json()) as PayPalOrder;
  }
  if (order.status === 'VOIDED') return { status: 'failed' };

  const capture = order.purchase_units?.[0]?.payments?.captures?.[0];
  if (!capture) return { status: 'pending' };
  if (capture.status === 'DECLINED' || capture.status === 'FAILED') return { status: 'failed' };
  if (capture.status !== 'COMPLETED') return { status: 'pending' };
  if (
    capture.amount.currency_code !== expected.currency ||
    Math.round(Number(capture.amount.value) * 100) !== expected.amountOriginalCents
  ) {
    console.error(`PayPal capture ${capture.id} does not match the pledged amount; left pending for review.`);
    return { status: 'pending' };
  }
  return { status: 'completed', reference: capture.id };
}
