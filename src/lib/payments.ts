/** Donation lifecycle: pending -> completed | failed. Totals and receipts follow confirmation only. */
import crypto from 'node:crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { campaigns, donations, emailReceipts } from '../db/schema.ts';
import { CURRENCIES, convertCurrencyCentsToUsdCents, type CurrencyCode } from './currency.ts';
import { UserError } from './errors.ts';
import {
  checkMpesaPayment,
  checkPayPalPayment,
  enabledGateways,
  gatewayMode,
  normalizeMsisdn,
  startMpesaPayment,
  startPayPalPayment,
  type PaymentCheck,
} from './gateways.ts';
import { sendTaxReceiptEmail } from './mailer.ts';

export type DonationStatus = 'pending' | 'completed' | 'failed';
type Donation = typeof donations.$inferSelect;

const MPESA_MAX_KES = 250_000;

export interface StartDonationInput {
  campaignId: number;
  donorName?: string | null;
  donorEmail?: string | null;
  donorPhone?: string | null;
  amountMajor: number;
  currency: CurrencyCode;
  gateway: 'paypal' | 'mpesa';
}

export async function startDonation(
  input: StartDonationInput,
): Promise<{ receiptNumber: string; redirectUrl?: string }> {
  const { currency, gateway, amountMajor } = input;
  if (!enabledGateways().includes(gateway)) {
    throw new UserError('That payment method is not available.');
  }
  if (gateway === 'mpesa' && (currency !== 'KES' || !Number.isInteger(amountMajor) || amountMajor > MPESA_MAX_KES)) {
    throw new UserError(`M-Pesa accepts whole Kenyan shillings, up to KSh ${MPESA_MAX_KES.toLocaleString('en-KE')}.`);
  }
  if (gateway === 'paypal' && currency === 'KES') {
    throw new UserError('PayPal does not accept Kenyan shillings. Choose USD, EUR or GBP, or pay with M-Pesa.');
  }
  if (amountMajor < CURRENCIES[currency].minAmount) {
    throw new UserError(`Minimum donation in ${currency} is ${CURRENCIES[currency].symbol}${CURRENCIES[currency].minAmount}.`);
  }
  const phone = gateway === 'mpesa' ? normalizeMsisdn(input.donorPhone ?? '') : null;

  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, input.campaignId)).limit(1);
  if (!campaign || campaign.status === 'paused') {
    throw new UserError('This campaign is not accepting contributions.');
  }

  const amountOriginalCents = Math.round(amountMajor * 100);
  const receiptNumber = `MNW-${new Date().getUTCFullYear()}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const name = input.donorName?.trim();

  const [donation] = await db
    .insert(donations)
    .values({
      campaignId: campaign.id,
      donorName: name || 'Supporter',
      donorEmail: input.donorEmail?.trim().toLowerCase() || '',
      donorPhone: phone,
      isAnonymous: !name,
      amountOriginalCents,
      currency,
      exchangeRateToUsd: String(CURRENCIES[currency].rateToUsd),
      amountUsdCents: convertCurrencyCentsToUsdCents(amountOriginalCents, currency),
      gateway,
      gatewayReference: '',
      gatewayMode: gatewayMode(gateway),
      status: 'pending',
      receiptNumber,
      taxYear: new Date().getUTCFullYear(),
      taxDeductible: false,
    })
    .returning();

  try {
    let reference: string;
    let redirectUrl: string | undefined;
    if (gateway === 'mpesa') {
      reference = await startMpesaPayment({ phone: phone!, amountKes: amountMajor, receiptNumber });
    } else {
      const order = await startPayPalPayment({
        amountOriginalCents,
        currency,
        receiptNumber,
        campaignTitle: campaign.title,
      });
      reference = order.orderId;
      redirectUrl = order.approveUrl;
    }
    await db.update(donations).set({ gatewayReference: reference }).where(eq(donations.id, donation.id));
    return { receiptNumber, redirectUrl };
  } catch (error) {
    await db.update(donations).set({ status: 'failed' }).where(eq(donations.id, donation.id));
    throw error;
  }
}

/** Marks a pending donation completed exactly once, even if callback and polling race. */
async function complete(donation: Donation, reference: string): Promise<void> {
  const campaignTitle = await db.transaction(async (tx) => {
    const claimed = await tx
      .update(donations)
      .set({ status: 'completed', gatewayReference: reference })
      .where(and(eq(donations.id, donation.id), eq(donations.status, 'pending')))
      .returning({ id: donations.id });
    if (claimed.length === 0) return null;

    const [campaign] = await tx
      .update(campaigns)
      .set({
        raisedUsdCents: sql`${campaigns.raisedUsdCents} + ${donation.amountUsdCents}`,
        donorCount: sql`${campaigns.donorCount} + 1`,
        status: sql`CASE WHEN ${campaigns.status} = 'active' AND ${campaigns.raisedUsdCents} + ${donation.amountUsdCents} >= ${campaigns.goalUsdCents} THEN 'funded' ELSE ${campaigns.status} END`,
        updatedAt: new Date(),
      })
      .where(eq(campaigns.id, donation.campaignId))
      .returning({ title: campaigns.title });
    return campaign.title;
  });
  // The email address is optional; without one there is no receipt to send.
  if (campaignTitle === null || !donation.donorEmail) return;

  // The money is already recorded; a mail problem must not undo or hide that.
  try {
    const receipt = await sendTaxReceiptEmail({
      receiptNumber: donation.receiptNumber,
      donorName: donation.donorName,
      donorEmail: donation.donorEmail,
      campaignTitle,
      amountOriginalCents: donation.amountOriginalCents,
      currency: donation.currency as CurrencyCode,
      amountUsdCents: donation.amountUsdCents,
      gateway: donation.gateway as 'paypal' | 'mpesa',
      gatewayReference: reference,
      frequency: 'one_time',
      taxYear: donation.taxYear,
      createdAt: donation.createdAt,
      isTest: donation.gatewayMode === 'sandbox',
    });
    await db.insert(emailReceipts).values({
      donationId: donation.id,
      receiptNumber: donation.receiptNumber,
      recipientEmail: donation.donorEmail,
      subject: receipt.subject,
      deliveryStatus: receipt.deliveryStatus,
      taxJurisdiction: receipt.taxJurisdiction,
    });
  } catch (error) {
    console.error(`Receipt for ${donation.receiptNumber} could not be sent or logged:`, error);
  }
}

async function settle(donation: Donation): Promise<DonationStatus> {
  if (donation.status !== 'pending' || !donation.gatewayReference) {
    return donation.status as DonationStatus;
  }
  let check: PaymentCheck;
  try {
    check =
      donation.gateway === 'mpesa'
        ? await checkMpesaPayment(donation.gatewayReference)
        : await checkPayPalPayment(donation.gatewayReference, donation);
  } catch (error) {
    console.error(`Could not verify ${donation.receiptNumber}:`, error);
    return 'pending';
  }
  if (check.status === 'completed') {
    await complete(donation, check.reference ?? donation.gatewayReference);
  } else if (check.status === 'failed') {
    await db
      .update(donations)
      .set({ status: 'failed' })
      .where(and(eq(donations.id, donation.id), eq(donations.status, 'pending')));
  }
  return check.status;
}

export async function reconcileByReceipt(receiptNumber: string): Promise<DonationStatus | null> {
  const [donation] = await db
    .select()
    .from(donations)
    .where(eq(donations.receiptNumber, receiptNumber.trim().toUpperCase()))
    .limit(1);
  return donation ? settle(donation) : null;
}

export async function findReceiptByPayPalOrder(orderId: string): Promise<string | null> {
  const [donation] = await db
    .select({ receiptNumber: donations.receiptNumber })
    .from(donations)
    .where(and(eq(donations.gateway, 'paypal'), eq(donations.gatewayReference, orderId)))
    .limit(1);
  return donation?.receiptNumber ?? null;
}

/**
 * Safaricom callbacks are unsigned, so the body only tells us which payment to
 * check; the status itself always comes from the STK query.
 */
export async function handleMpesaCallback(checkoutRequestId: string, mpesaCode?: string): Promise<void> {
  const [donation] = await db
    .select()
    .from(donations)
    .where(and(eq(donations.gateway, 'mpesa'), eq(donations.gatewayReference, checkoutRequestId)))
    .limit(1);
  if (!donation) return;
  const status = await settle(donation);
  // Swap the request id for the M-Pesa confirmation code the donor received by SMS.
  if (status === 'completed' && mpesaCode && /^[A-Z0-9]{8,15}$/.test(mpesaCode)) {
    await db
      .update(donations)
      .set({ gatewayReference: mpesaCode })
      .where(and(eq(donations.id, donation.id), eq(donations.gatewayReference, checkoutRequestId)));
  }
}

/** Catches payments whose callback or browser return never arrived. */
export async function reconcilePending(): Promise<Record<DonationStatus, number>> {
  const stale = await db
    .select()
    .from(donations)
    .where(and(eq(donations.status, 'pending'), lt(donations.createdAt, sql`now() - interval '2 minutes'`)))
    .limit(200);
  const result = { pending: 0, completed: 0, failed: 0 };
  for (const donation of stale) result[await settle(donation)] += 1;
  return result;
}
