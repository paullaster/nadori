/** Needs a migrated, disposable database (SQL_* variables). Providers are faked; no money or network. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { eq } from 'drizzle-orm';
import { createPool, db } from '../src/db/index.ts';
import { campaigns, donations, emailReceipts } from '../src/db/schema.ts';
import { exportAllocationsCsvAction, refreshTransparencyAction } from '../src/actions/analytics.ts';
import { exportDonationsCsvAction } from '../src/actions/donations.ts';
import { adminAccounts, adminSessions } from '../src/db/schema.ts';
import { getReceiptByNumber } from '../src/lib/data-queries.ts';
import { enabledGateways, normalizeMsisdn } from '../src/lib/gateways.ts';
import { handleMpesaCallback, reconcileByReceipt, startDonation } from '../src/lib/payments.ts';
import { allow } from '../src/lib/rate-limit.ts';

Object.assign(process.env, {
  APP_URL: 'https://donate.example.test',
  MPESA_ENV: 'production',
  MPESA_CONSUMER_KEY: 'k',
  MPESA_CONSUMER_SECRET: 's',
  MPESA_SHORTCODE: '600000',
  MPESA_PASSKEY: 'p',
  PAYPAL_MODE: 'live',
  PAYPAL_CLIENT_ID: 'id',
  PAYPAL_CLIENT_SECRET: 'secret',
  SMTP_HOST: '',
});

let stkResult: string | undefined;
let capturedValue = '25.00';
let counter = 0;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url.includes('/oauth')) return json({ access_token: 't' });
  if (url.endsWith('/processrequest')) return json({ ResponseCode: '0', CheckoutRequestID: `ws_CO_${Date.now()}_${++counter}` });
  if (url.endsWith('/stkpushquery/v1/query')) {
    return stkResult === undefined ? json({ errorCode: '500.001.1001' }, 500) : json({ ResultCode: stkResult });
  }
  if (url.endsWith('/v2/checkout/orders')) {
    const id = `ORDER${Date.now()}${++counter}`;
    return json({ id, status: 'CREATED', links: [{ rel: 'approve', href: `https://paypal.test/${id}` }] });
  }
  const capture = { id: `CAP${++counter}`, status: 'COMPLETED', amount: { value: capturedValue, currency_code: 'USD' } };
  if (url.endsWith('/capture')) return json({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [capture] } }] });
  if (init?.method === 'GET') return json({ status: 'APPROVED' });
  throw new Error(`Unexpected request: ${url}`);
};

let campaignId: number;

before(async () => {
  const [c] = await db
    .insert(campaigns)
    .values({
      slug: `test-${Date.now()}`,
      title: 'Test campaign',
      category: 'Healthcare',
      location: 'Test',
      summary: 'Test summary',
      description: 'Test description',
      imageUrl: '/images/x.jpg',
      goalUsdCents: 1_000_000,
      impactUnitLabel: 'unit',
      impactUnitCostUsdCents: 100,
    })
    .returning();
  campaignId = c.id;
});

after(async () => {
  await db.delete(campaigns).where(eq(campaigns.id, campaignId));
  await createPool().end();
});

beforeEach(() => {
  stkResult = undefined;
  capturedValue = '25.00';
});

const campaign = async () => (await db.select().from(campaigns).where(eq(campaigns.id, campaignId)))[0];
const donation = async (n: string) => (await db.select().from(donations).where(eq(donations.receiptNumber, n)))[0];
const mpesa = () =>
  startDonation({ campaignId, gateway: 'mpesa', currency: 'KES', amountMajor: 1000, donorPhone: '0712345678', donorEmail: 'donor@example.test' });
const paypal = () => startDonation({ campaignId, gateway: 'paypal', currency: 'USD', amountMajor: 25 });

test('an unanswered M-Pesa prompt is not counted or receipted', async () => {
  const before = await campaign();
  const { receiptNumber } = await mpesa();
  assert.equal(await reconcileByReceipt(receiptNumber), 'pending');
  assert.equal(await getReceiptByNumber(receiptNumber), null);
  assert.equal((await campaign()).raisedUsdCents, before.raisedUsdCents);
});

test('a cancelled M-Pesa prompt fails, even if the callback claims success', async () => {
  const before = await campaign();
  const { receiptNumber } = await mpesa();
  stkResult = '1032';
  await handleMpesaCallback((await donation(receiptNumber)).gatewayReference, 'FAKECODE12');
  assert.equal((await donation(receiptNumber)).status, 'failed');
  assert.equal((await campaign()).raisedUsdCents, before.raisedUsdCents);
});

test('a confirmed M-Pesa payment is counted exactly once', async () => {
  const before = await campaign();
  const { receiptNumber } = await mpesa();
  const { gatewayReference } = await donation(receiptNumber);
  stkResult = '0';
  await Promise.all([reconcileByReceipt(receiptNumber), reconcileByReceipt(receiptNumber), handleMpesaCallback(gatewayReference, 'TKL9B4M2QX')]);
  await handleMpesaCallback(gatewayReference, 'TKL9B4M2QX');
  const after = await campaign();
  assert.equal(after.raisedUsdCents, before.raisedUsdCents + 775);
  assert.equal(after.donorCount, before.donorCount + 1);
  const row = await donation(receiptNumber);
  assert.equal(row.status, 'completed');
  const mails = await db.select().from(emailReceipts).where(eq(emailReceipts.donationId, row.id));
  assert.equal(mails.length, 1);
});

test('public receipts hide contact details and anonymous names', async () => {
  const { receiptNumber } = await mpesa();
  stkResult = '0';
  await reconcileByReceipt(receiptNumber);
  const receipt = await getReceiptByNumber(receiptNumber);
  assert.equal(receipt?.donorName, 'Anonymous Donor');
  assert.ok(!('donorPhone' in receipt!) && !('donorEmail' in receipt!));
});

test('PayPal sends the donor to approve, then completes on capture', async () => {
  const { receiptNumber, redirectUrl } = await paypal();
  assert.match(redirectUrl!, /^https:\/\/paypal\.test\//);
  assert.equal((await donation(receiptNumber)).status, 'pending');
  assert.equal(await reconcileByReceipt(receiptNumber), 'completed');
  assert.match((await donation(receiptNumber)).gatewayReference, /^CAP/);
  // No email address was given, so no receipt email is attempted or logged.
  const row = await donation(receiptNumber);
  assert.equal((await db.select().from(emailReceipts).where(eq(emailReceipts.donationId, row.id))).length, 0);
});

test('a PayPal capture for the wrong amount is not accepted', async () => {
  const { receiptNumber } = await paypal();
  capturedValue = '1.00';
  assert.equal(await reconcileByReceipt(receiptNumber), 'pending');
});

test('invalid currency and method combinations are refused', async () => {
  await assert.rejects(() => startDonation({ campaignId, gateway: 'mpesa', currency: 'USD', amountMajor: 50, donorPhone: '0712345678' }));
  await assert.rejects(() => startDonation({ campaignId, gateway: 'paypal', currency: 'KES', amountMajor: 500 }));
  assert.equal(normalizeMsisdn('+254 112 345 678'), '254112345678');
  assert.throws(() => normalizeMsisdn('12345'));
});

test('test-mode or missing credentials are never offered in production', () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = { ...env };
  env['NODE_ENV'] = 'production';
  env['MPESA_ENV'] = 'sandbox';
  env['PAYPAL_CLIENT_SECRET'] = '';
  assert.deepEqual(enabledGateways(), []);
  Object.assign(env, saved);
});

test('rate limiter blocks after the limit and resets', () => {
  assert.ok(allow('t', 1, 1000, 0));
  assert.ok(!allow('t', 1, 1000, 10));
  assert.ok(allow('t', 1, 1000, 2000));
});

test('the ledger and its exports are for administrators only', async () => {
  const signIn = async (role: string) => {
    const token = `${role}-${Date.now()}`;
    const [account] = await db
      .insert(adminAccounts)
      .values({ email: `${token}@example.test`, displayName: role, passwordHash: 'x:y', role })
      .returning();
    const { createHash } = await import('node:crypto');
    await db.insert(adminSessions).values({
      accountId: account.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    return { token, remove: () => db.delete(adminAccounts).where(eq(adminAccounts.id, account.id)) };
  };
  const manager = await signIn('manager');
  const admin = await signIn('admin');
  for (const action of [refreshTransparencyAction, exportAllocationsCsvAction, exportDonationsCsvAction]) {
    assert.equal((await action('')).ok, false);
    assert.equal((await action(manager.token)).ok, false);
    assert.equal((await action(admin.token)).ok, true);
  }
  await manager.remove();
  await admin.remove();
});
