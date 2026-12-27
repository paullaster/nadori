'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  campaigns,
  donations,
  emailReceipts,
  recurringSubscriptions,
} from '../db/schema.ts';
import {
  CURRENCIES,
  convertCurrencyCentsToUsdCents,
  type CurrencyCode,
} from '../lib/currency.ts';
import { dispatchPaymentGateway } from '../lib/gateways.ts';
import { sendTaxReceiptEmail } from '../lib/mailer.ts';
import { getReceiptByNumber } from '../lib/data-queries.ts';
import { requireAuthenticatedUser } from '../lib/auth-server.ts';
import {
  csvCell,
  type ActionResult,
  type DonationFrequency,
  type DonationReceiptDTO,
  type PaymentGateway,
  type RecurringFrequency,
  type RecurringPlanDTO,
  type RecurringStatus,
} from '../lib/types.ts';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateReceiptNumber(): string {
  const year = new Date().getUTCFullYear();
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MNW-${year}-${code}`;
}

function nextChargeDateFor(frequency: RecurringFrequency): Date {
  const d = new Date();
  if (frequency === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else if (frequency === 'quarterly') d.setUTCMonth(d.getUTCMonth() + 3);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d;
}

const createDonationSchema = z.object({
  campaignId: z.number().int().positive(),
  donorName: z
    .string()
    .trim()
    .max(100)
    .optional()
    .nullable(),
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
  isAnonymous: z.boolean().optional(),
  note: z.string().trim().max(400).optional().nullable(),
  amountMajor: z.number().positive().max(10000000),
  currency: z.enum(['USD', 'EUR', 'GBP', 'KES']),
  gateway: z.enum(['paypal', 'google_pay', 'mpesa']),
  frequency: z.enum(['one_time', 'monthly', 'quarterly', 'annually']),
  googlePayToken: z.string().max(1024).optional().nullable(),
});

export async function processDonationAction(
  input: z.input<typeof createDonationSchema>,
): Promise<ActionResult<DonationReceiptDTO>> {
  try {
    const parsed = createDonationSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Please check your donation details.',
      };
    }

    const currency = parsed.data.currency as CurrencyCode;
    const minAmount = CURRENCIES[currency].minAmount;
    if (parsed.data.amountMajor < minAmount) {
      return {
        ok: false,
        error: `Minimum donation in ${currency} is ${CURRENCIES[currency].symbol}${minAmount}.`,
      };
    }

    const campaignRows = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, parsed.data.campaignId))
      .limit(1);

    if (campaignRows.length === 0) {
      return { ok: false, error: 'Selected campaign was not found.' };
    }
    const campaign = campaignRows[0];

    const amountOriginalCents = Math.round(parsed.data.amountMajor * 100);
    const rateToUsd = CURRENCIES[currency].rateToUsd;
    const amountUsdCents = convertCurrencyCentsToUsdCents(amountOriginalCents, currency);
    const receiptNumber = generateReceiptNumber();
    const taxYear = new Date().getUTCFullYear();

    const normalizedName = parsed.data.donorName?.trim() || 'Supporter';
    const normalizedEmail = parsed.data.donorEmail?.trim().toLowerCase() || '';
    const isAnon = Boolean(parsed.data.isAnonymous) || !parsed.data.donorName?.trim();

    // Execute payment gateway integration strictly server-side
    const chargeResult = await dispatchPaymentGateway({
      gateway: parsed.data.gateway,
      amountOriginalCents,
      currency,
      donorName: normalizedName,
      donorEmail: normalizedEmail,
      donorPhone: parsed.data.donorPhone,
      campaignTitle: campaign.title,
      receiptNumber,
      googlePayToken: parsed.data.googlePayToken,
    });

    // Store donation & update campaign totals atomically inside transaction
    const now = new Date();
    const manageToken =
      parsed.data.frequency !== 'one_time'
        ? `MNW-${crypto.randomBytes(6).toString('hex').toUpperCase()}`
        : undefined;

    const donationRecord = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(donations)
        .values({
          campaignId: campaign.id,
          donorName: normalizedName,
          donorEmail: normalizedEmail,
          donorPhone: parsed.data.donorPhone?.trim() || null,
          isAnonymous: isAnon,
          note: parsed.data.note?.trim() || null,
          amountOriginalCents,
          currency,
          exchangeRateToUsd: String(rateToUsd),
          amountUsdCents,
          gateway: parsed.data.gateway,
          gatewayReference: chargeResult.reference,
          gatewayMode: chargeResult.mode,
          frequency: parsed.data.frequency,
          status: chargeResult.status,
          receiptNumber,
          taxYear,
          taxDeductible: false,
          createdAt: now,
        })
        .returning();

      const newRaised = campaign.raisedUsdCents + amountUsdCents;
      const newStatus =
        campaign.status === 'active' && newRaised >= campaign.goalUsdCents
          ? 'funded'
          : campaign.status;

      await tx
        .update(campaigns)
        .set({
          raisedUsdCents: sql`${campaigns.raisedUsdCents} + ${amountUsdCents}`,
          donorCount: sql`${campaigns.donorCount} + 1`,
          status: newStatus,
          updatedAt: now,
        })
        .where(eq(campaigns.id, campaign.id));

      if (parsed.data.frequency !== 'one_time' && manageToken) {
        await tx.insert(recurringSubscriptions).values({
          campaignId: campaign.id,
          donorName: normalizedName,
          donorEmail: normalizedEmail,
          manageTokenHash: sha256(manageToken),
          amountOriginalCents,
          currency,
          amountUsdCents,
          gateway: parsed.data.gateway,
          frequency: parsed.data.frequency,
          status: 'active',
          nextChargeDate: nextChargeDateFor(parsed.data.frequency),
          totalContributedUsdCents: amountUsdCents,
          cyclesCompleted: 1,
        });
      }

      return inserted[0];
    });

    // Send automated email receipt only if an email was provided
    const emailResult = normalizedEmail
      ? await sendTaxReceiptEmail({
          receiptNumber,
          donorName: normalizedName,
          donorEmail: normalizedEmail,
          campaignTitle: campaign.title,
          amountOriginalCents,
          currency,
          amountUsdCents,
          gateway: parsed.data.gateway,
          gatewayReference: chargeResult.reference,
          frequency: parsed.data.frequency,
          taxYear,
          createdAt: now,
          manageToken,
        })
      : {
          deliveryStatus: 'logged_no_smtp' as const,
          subject: `Official Contribution Receipt ${receiptNumber} — Nelly Noels for Mathare North ward MCA`,
          taxJurisdiction: 'Campaign Contribution Ledger Record',
        };

    await db.insert(emailReceipts).values({
      donationId: donationRecord.id,
      receiptNumber,
      recipientEmail: normalizedEmail,
      subject: emailResult.subject,
      deliveryStatus: emailResult.deliveryStatus,
      taxJurisdiction: emailResult.taxJurisdiction,
      sentAt: now,
    });

    revalidatePath('/');
    revalidatePath('/ledger');
    revalidatePath('/admin');
    revalidatePath(`/campaigns/${campaign.slug}`);

    return {
      ok: true,
      data: {
        id: donationRecord.id,
        receiptNumber,
        campaignTitle: campaign.title,
        campaignSlug: campaign.slug,
        campaignLocation: campaign.location,
        donorName: normalizedName,
        donorEmail: normalizedEmail,
        donorPhone: donationRecord.donorPhone,
        isAnonymous: isAnon,
        amountOriginalCents,
        currency,
        exchangeRateToUsd: String(rateToUsd),
        amountUsdCents,
        gateway: parsed.data.gateway as PaymentGateway,
        gatewayReference: chargeResult.reference,
        gatewayMode: chargeResult.mode,
        frequency: parsed.data.frequency as DonationFrequency,
        taxYear,
        taxDeductible: false,
        deliveryStatus: emailResult.deliveryStatus,
        taxJurisdiction: emailResult.taxJurisdiction,
        createdAt: now.toISOString(),
        manageToken,
      },
    };
  } catch (error) {
    console.error('Process donation failed:', error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to process donation right now.',
    };
  }
}

export async function lookupReceiptAction(
  receiptNumber: string,
): Promise<ActionResult<DonationReceiptDTO>> {
  try {
    if (!receiptNumber || receiptNumber.trim().length < 5) {
      return { ok: false, error: 'Please enter a valid receipt number (e.g., MNW-2026-1001).' };
    }
    const found = await getReceiptByNumber(receiptNumber);
    if (!found) {
      return { ok: false, error: 'No official receipt matched that number.' };
    }
    return { ok: true, data: found };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Receipt lookup failed.',
    };
  }
}

export async function lookupRecurringByTokenAction(
  donorEmail: string,
  manageToken: string,
): Promise<ActionResult<RecurringPlanDTO[]>> {
  try {
    const email = donorEmail.trim().toLowerCase();
    const token = manageToken.trim();
    if (!email.includes('@') || token.length < 6) {
      return {
        ok: false,
        error: 'Enter both your email address and your recurring management token.',
      };
    }

    const hash = sha256(token);
    const rows = await db
      .select({
        id: recurringSubscriptions.id,
        campaignId: recurringSubscriptions.campaignId,
        campaignTitle: campaigns.title,
        campaignSlug: campaigns.slug,
        donorName: recurringSubscriptions.donorName,
        donorEmail: recurringSubscriptions.donorEmail,
        amountOriginalCents: recurringSubscriptions.amountOriginalCents,
        currency: recurringSubscriptions.currency,
        amountUsdCents: recurringSubscriptions.amountUsdCents,
        gateway: recurringSubscriptions.gateway,
        frequency: recurringSubscriptions.frequency,
        status: recurringSubscriptions.status,
        nextChargeDate: recurringSubscriptions.nextChargeDate,
        totalContributedUsdCents: recurringSubscriptions.totalContributedUsdCents,
        cyclesCompleted: recurringSubscriptions.cyclesCompleted,
      })
      .from(recurringSubscriptions)
      .innerJoin(campaigns, eq(recurringSubscriptions.campaignId, campaigns.id))
      .where(
        and(
          eq(recurringSubscriptions.donorEmail, email),
          eq(recurringSubscriptions.manageTokenHash, hash),
        ),
      )
      .orderBy(desc(recurringSubscriptions.createdAt));

    if (rows.length === 0) {
      return {
        ok: false,
        error: 'No recurring pledge matched that email and management token.',
      };
    }

    return {
      ok: true,
      data: rows.map((r) => ({
        ...r,
        currency: r.currency as CurrencyCode,
        gateway: r.gateway as PaymentGateway,
        frequency: r.frequency as RecurringFrequency,
        status: r.status as RecurringStatus,
        nextChargeDate: r.nextChargeDate.toISOString(),
      })),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to look up recurring pledge.',
    };
  }
}

const updateRecurringSchema = z.object({
  planId: z.number().int().positive(),
  donorEmail: z.string().trim().email(),
  manageToken: z.string().trim().min(6),
  status: z.enum(['active', 'paused', 'cancelled']),
});

export async function updateRecurringStatusAction(
  input: z.input<typeof updateRecurringSchema>,
): Promise<ActionResult<RecurringPlanDTO>> {
  try {
    const parsed = updateRecurringSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid recurring pledge update request.' };
    }

    const email = parsed.data.donorEmail.toLowerCase();
    const tokenHash = sha256(parsed.data.manageToken);

    const existing = await db
      .select()
      .from(recurringSubscriptions)
      .where(
        and(
          eq(recurringSubscriptions.id, parsed.data.planId),
          eq(recurringSubscriptions.donorEmail, email),
          eq(recurringSubscriptions.manageTokenHash, tokenHash),
        ),
      )
      .limit(1);

    if (existing.length === 0) {
      return { ok: false, error: 'Authorization failed for this recurring pledge.' };
    }

    const updated = await db
      .update(recurringSubscriptions)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(recurringSubscriptions.id, parsed.data.planId))
      .returning();

    const campaignRow = await db
      .select({ title: campaigns.title, slug: campaigns.slug })
      .from(campaigns)
      .where(eq(campaigns.id, updated[0].campaignId))
      .limit(1);

    revalidatePath('/ledger');
    revalidatePath('/admin');
    revalidatePath('/recurring');

    const r = updated[0];
    return {
      ok: true,
      data: {
        id: r.id,
        campaignId: r.campaignId,
        campaignTitle: campaignRow[0]?.title ?? 'Campaign',
        campaignSlug: campaignRow[0]?.slug ?? '',
        donorName: r.donorName,
        donorEmail: r.donorEmail,
        amountOriginalCents: r.amountOriginalCents,
        currency: r.currency as CurrencyCode,
        amountUsdCents: r.amountUsdCents,
        gateway: r.gateway as PaymentGateway,
        frequency: r.frequency as RecurringFrequency,
        status: r.status as RecurringStatus,
        nextChargeDate: r.nextChargeDate.toISOString(),
        totalContributedUsdCents: r.totalContributedUsdCents,
        cyclesCompleted: r.cyclesCompleted,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to update recurring pledge.',
    };
  }
}

export async function listAllRecurringAdminAction(
  idToken: string,
): Promise<ActionResult<RecurringPlanDTO[]>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin', 'manager']);
    const rows = await db
      .select({
        id: recurringSubscriptions.id,
        campaignId: recurringSubscriptions.campaignId,
        campaignTitle: campaigns.title,
        campaignSlug: campaigns.slug,
        donorName: recurringSubscriptions.donorName,
        donorEmail: recurringSubscriptions.donorEmail,
        amountOriginalCents: recurringSubscriptions.amountOriginalCents,
        currency: recurringSubscriptions.currency,
        amountUsdCents: recurringSubscriptions.amountUsdCents,
        gateway: recurringSubscriptions.gateway,
        frequency: recurringSubscriptions.frequency,
        status: recurringSubscriptions.status,
        nextChargeDate: recurringSubscriptions.nextChargeDate,
        totalContributedUsdCents: recurringSubscriptions.totalContributedUsdCents,
        cyclesCompleted: recurringSubscriptions.cyclesCompleted,
      })
      .from(recurringSubscriptions)
      .innerJoin(campaigns, eq(recurringSubscriptions.campaignId, campaigns.id))
      .orderBy(desc(recurringSubscriptions.createdAt));

    return {
      ok: true,
      data: rows.map((r) => ({
        ...r,
        currency: r.currency as CurrencyCode,
        gateway: r.gateway as PaymentGateway,
        frequency: r.frequency as RecurringFrequency,
        status: r.status as RecurringStatus,
        nextChargeDate: r.nextChargeDate.toISOString(),
      })),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to load recurring pledges.',
    };
  }
}

export async function adminToggleRecurringStatusAction(
  idToken: string,
  planId: number,
  status: RecurringStatus,
): Promise<ActionResult<{ id: number; status: RecurringStatus }>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin', 'manager']);
    const updated = await db
      .update(recurringSubscriptions)
      .set({ status, updatedAt: new Date() })
      .where(eq(recurringSubscriptions.id, planId))
      .returning({ id: recurringSubscriptions.id, status: recurringSubscriptions.status });

    if (updated.length === 0) {
      return { ok: false, error: 'Recurring plan not found.' };
    }
    revalidatePath('/ledger');
    revalidatePath('/admin');
    return {
      ok: true,
      data: { id: updated[0].id, status: updated[0].status as RecurringStatus },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to update recurring plan.',
    };
  }
}

export async function exportDonationsCsvAction(
  idToken?: string | null,
): Promise<ActionResult<{ filename: string; csv: string }>> {
  try {
    let includePrivateEmail = false;
    if (idToken) {
      try {
        await requireAuthenticatedUser(idToken, ['admin', 'manager']);
        includePrivateEmail = true;
      } catch {
        includePrivateEmail = false;
      }
    }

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
      .orderBy(desc(donations.createdAt));

    const header = [
      'Receipt Number',
      'Date (UTC)',
      'Campaign',
      'Donor',
      ...(includePrivateEmail ? ['Donor Email'] : []),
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
        ...(includePrivateEmail ? [r.donorEmail] : []),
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
      error: error instanceof Error ? error.message : 'Unable to generate CSV report.',
    };
  }
}
