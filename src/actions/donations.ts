'use server';

import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { campaigns, donations } from '../db/schema.ts';
import { getReceiptByNumber } from '../lib/data-queries.ts';
import { requireAuthenticatedUser } from '../lib/auth-server.ts';
import { publicMessage, UserError } from '../lib/errors.ts';
import { reconcileByReceipt, startDonation, type DonationStatus } from '../lib/payments.ts';
import { allow } from '../lib/rate-limit.ts';
import { limitByIp } from '../lib/request.ts';
import { csvCell, type ActionResult, type DonationReceiptDTO } from '../lib/types.ts';

const startSchema = z.object({
  campaignId: z.number().int().positive(),
  donorName: z.string().trim().max(100).optional().nullable(),
  donorEmail: z
    .string()
    .trim()
    .max(150)
    .optional()
    .nullable()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Please enter a valid email address or leave it blank.',
    ),
  donorPhone: z.string().trim().max(30).optional().nullable(),
  amountMajor: z.number().positive().max(10000000),
  currency: z.enum(['USD', 'EUR', 'GBP', 'KES']),
  gateway: z.enum(['paypal', 'mpesa']),
});

export async function startDonationAction(
  input: z.input<typeof startSchema>,
): Promise<ActionResult<{ receiptNumber: string; redirectUrl?: string }>> {
  try {
    const parsed = startSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || 'Please check your donation details.' };
    }
    await limitByIp('donate', 5, 10 * 60_000);
    // One phone cannot be flooded with payment prompts from many addresses.
    const phone = parsed.data.donorPhone?.replace(/\D/g, '').slice(-9);
    if (parsed.data.gateway === 'mpesa' && phone && !allow(`stk:${phone}`, 3, 10 * 60_000)) {
      throw new UserError('Too many prompts were sent to that number. Please wait a few minutes.');
    }
    return { ok: true, data: await startDonation(parsed.data) };
  } catch (error) {
    console.error('Start donation failed:', error);
    return { ok: false, error: publicMessage(error, 'Unable to start the payment right now.') };
  }
}

export async function checkDonationAction(
  receiptNumber: string,
): Promise<ActionResult<{ status: DonationStatus; receipt?: DonationReceiptDTO }>> {
  try {
    await limitByIp('status', 60, 10 * 60_000);
    const status = await reconcileByReceipt(receiptNumber);
    if (!status) return { ok: false, error: 'Contribution not found.' };
    const receipt = status === 'completed' ? await getReceiptByNumber(receiptNumber) : null;
    return { ok: true, data: { status, receipt: receipt ?? undefined } };
  } catch (error) {
    return { ok: false, error: publicMessage(error, 'Unable to check the payment right now.') };
  }
}

export async function lookupReceiptAction(
  receiptNumber: string,
): Promise<ActionResult<DonationReceiptDTO>> {
  try {
    if (!receiptNumber || receiptNumber.trim().length < 5) {
      return { ok: false, error: 'Please enter a valid receipt number.' };
    }
    await limitByIp('receipt', 30, 10 * 60_000);
    const found = await getReceiptByNumber(receiptNumber);
    if (!found) {
      return { ok: false, error: 'No confirmed receipt matched that number.' };
    }
    return { ok: true, data: found };
  } catch (error) {
    return { ok: false, error: publicMessage(error, 'Receipt lookup failed.') };
  }
}

export async function exportDonationsCsvAction(
  idToken: string,
): Promise<ActionResult<{ filename: string; csv: string }>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin']);

    const rows = await db
      .select({
        receiptNumber: donations.receiptNumber,
        campaignTitle: campaigns.title,
        donorName: donations.donorName,
        donorEmail: donations.donorEmail,
        isAnonymous: donations.isAnonymous,
        amountOriginalCents: donations.amountOriginalCents,
        currency: donations.currency,
        amountUsdCents: donations.amountUsdCents,
        gateway: donations.gateway,
        gatewayReference: donations.gatewayReference,
        frequency: donations.frequency,
        taxYear: donations.taxYear,
        status: donations.status,
        createdAt: donations.createdAt,
      })
      .from(donations)
      .innerJoin(campaigns, eq(donations.campaignId, campaigns.id))
      .where(eq(donations.status, 'completed'))
      .orderBy(desc(donations.createdAt));

    const header = [
      'Receipt Number',
      'Date (UTC)',
      'Campaign',
      'Donor',
      'Donor Email',
      'Original Amount',
      'Currency',
      'USD Equivalent',
      'Gateway',
      'Reference',
      'Frequency',
      'Tax Year',
      'Status',
    ].map(csvCell);

    const lines = [header.join(',')];
    for (const r of rows) {
      const displayDonor = r.isAnonymous ? 'Anonymous Donor' : r.donorName;
      const cells = [
        r.receiptNumber,
        r.createdAt.toISOString().slice(0, 10),
        r.campaignTitle,
        displayDonor,
        r.donorEmail,
        (r.amountOriginalCents / 100).toFixed(2),
        r.currency,
        (r.amountUsdCents / 100).toFixed(2),
        r.gateway,
        r.gatewayReference,
        r.frequency,
        r.taxYear,
        r.status,
      ].map(csvCell);
      lines.push(cells.join(','));
    }

    return {
      ok: true,
      data: {
        filename: `mathare-north-contributions-${new Date().toISOString().slice(0, 10)}.csv`,
        csv: lines.join('\r\n'),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: 'Unable to generate CSV report.',
    };
  }
}
