import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { ensureSeeded } from '../db/seed.ts';
import {
  campaigns,
  donations,
  campaignUpdates,
  fundAllocations,
  emailReceipts,
  recurringSubscriptions,
} from '../db/schema.ts';
import type { CurrencyCode } from './currency.ts';
import { getGatewayModes } from './gateways.ts';
import {
  gatewayLabel,
  type CampaignDTO,
  type CampaignStatus,
  type CampaignUpdateDTO,
  type DonationFrequency,
  type DonationPublicDTO,
  type DonationReceiptDTO,
  type FundAllocationDTO,
  type PaymentGateway,
  type TransparencyOverviewDTO,
} from './types.ts';

function toCampaignDTO(row: typeof campaigns.$inferSelect): CampaignDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    location: row.location,
    summary: row.summary,
    description: row.description,
    imageUrl: row.imageUrl,
    goalUsdCents: row.goalUsdCents,
    raisedUsdCents: row.raisedUsdCents,
    donorCount: row.donorCount,
    impactUnitLabel: row.impactUnitLabel,
    impactUnitCostUsdCents: row.impactUnitCostUsdCents,
    status: row.status as CampaignStatus,
    featured: row.featured,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCampaigns(): Promise<CampaignDTO[]> {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(campaigns)
      .orderBy(desc(campaigns.featured), desc(campaigns.createdAt));
    return rows.map(toCampaignDTO);
  } catch (error) {
    console.error('Failed to list campaigns:', error);
    throw new Error('Unable to load campaigns right now.', { cause: error });
  }
}

export async function getCampaignBySlug(slug: string): Promise<{
  campaign: CampaignDTO;
  updates: CampaignUpdateDTO[];
  allocations: FundAllocationDTO[];
  recentDonations: DonationPublicDTO[];
} | null> {
  try {
    await ensureSeeded();
    const found = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.slug, slug))
      .limit(1);
    if (found.length === 0) return null;
    const c = found[0];

    const [updatesRows, allocRows, donRows] = await Promise.all([
      db
        .select()
        .from(campaignUpdates)
        .where(eq(campaignUpdates.campaignId, c.id))
        .orderBy(desc(campaignUpdates.milestoneDate), desc(campaignUpdates.createdAt)),
      db
        .select()
        .from(fundAllocations)
        .where(eq(fundAllocations.campaignId, c.id))
        .orderBy(desc(fundAllocations.disbursedAt), desc(fundAllocations.createdAt)),
      db
        .select()
        .from(donations)
        .where(eq(donations.campaignId, c.id))
        .orderBy(desc(donations.createdAt))
        .limit(12),
    ]);

    return {
      campaign: toCampaignDTO(c),
      updates: updatesRows.map((u) => ({
        id: u.id,
        campaignId: u.campaignId,
        title: u.title,
        body: u.body,
        amountDisbursedUsdCents: u.amountDisbursedUsdCents,
        milestoneDate: u.milestoneDate,
        authorEmail: u.authorEmail,
        createdAt: u.createdAt.toISOString(),
      })),
      allocations: allocRows.map((a) => ({
        id: a.id,
        campaignId: a.campaignId,
        campaignTitle: c.title,
        category: a.category,
        description: a.description,
        amountUsdCents: a.amountUsdCents,
        vendor: a.vendor,
        referenceCode: a.referenceCode,
        disbursedAt: a.disbursedAt,
      })),
      recentDonations: donRows.map((d) => ({
        id: d.id,
        campaignId: d.campaignId,
        campaignTitle: c.title,
        campaignSlug: c.slug,
        donorName: d.isAnonymous ? 'Anonymous Donor' : d.donorName,
        isAnonymous: d.isAnonymous,
        note: d.note,
        amountOriginalCents: d.amountOriginalCents,
        currency: d.currency as CurrencyCode,
        amountUsdCents: d.amountUsdCents,
        gateway: d.gateway as PaymentGateway,
        gatewayMode: d.gatewayMode as 'live' | 'sandbox',
        frequency: d.frequency as DonationFrequency,
        receiptNumber: d.receiptNumber,
        createdAt: d.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Failed to get campaign by slug:', error);
    throw new Error('Unable to load campaign details right now.', { cause: error });
  }
}

export async function getTransparencyOverview(): Promise<TransparencyOverviewDTO> {
  try {
    await ensureSeeded();

    const [campaignRows, donationRows, allocationRows, recurringRows] = await Promise.all([
      db.select().from(campaigns),
      db
        .select({
          id: donations.id,
          campaignId: donations.campaignId,
          campaignTitle: campaigns.title,
          campaignSlug: campaigns.slug,
          donorName: donations.donorName,
          isAnonymous: donations.isAnonymous,
          note: donations.note,
          amountOriginalCents: donations.amountOriginalCents,
          currency: donations.currency,
          amountUsdCents: donations.amountUsdCents,
          gateway: donations.gateway,
          gatewayMode: donations.gatewayMode,
          frequency: donations.frequency,
          receiptNumber: donations.receiptNumber,
          createdAt: donations.createdAt,
        })
        .from(donations)
        .innerJoin(campaigns, eq(donations.campaignId, campaigns.id))
        .orderBy(desc(donations.createdAt)),
      db
        .select({
          id: fundAllocations.id,
          campaignId: fundAllocations.campaignId,
          campaignTitle: campaigns.title,
          category: fundAllocations.category,
          description: fundAllocations.description,
          amountUsdCents: fundAllocations.amountUsdCents,
          vendor: fundAllocations.vendor,
          referenceCode: fundAllocations.referenceCode,
          disbursedAt: fundAllocations.disbursedAt,
        })
        .from(fundAllocations)
        .innerJoin(campaigns, eq(fundAllocations.campaignId, campaigns.id))
        .orderBy(desc(fundAllocations.disbursedAt)),
      db.select().from(recurringSubscriptions),
    ]);

    const totalRaisedUsdCents = campaignRows.reduce((s, c) => s + c.raisedUsdCents, 0);
    const totalGoalUsdCents = campaignRows.reduce((s, c) => s + c.goalUsdCents, 0);
    const totalDonors = campaignRows.reduce((s, c) => s + c.donorCount, 0);
    const totalDisbursedUsdCents = allocationRows.reduce((s, a) => s + a.amountUsdCents, 0);
    const activeCampaignsCount = campaignRows.filter((c) => c.status === 'active').length;
    const fundedCampaignsCount = campaignRows.filter((c) => c.status === 'funded').length;

    const activeRecurring = recurringRows.filter((r) => r.status === 'active');
    const recurringMonthlyUsdCents = activeRecurring.reduce((sum, r) => {
      if (r.frequency === 'monthly') return sum + r.amountUsdCents;
      if (r.frequency === 'quarterly') return sum + Math.round(r.amountUsdCents / 3);
      return sum + Math.round(r.amountUsdCents / 12);
    }, 0);

    // Gateway breakdown
    const gwMap = new Map<PaymentGateway, { total: number; count: number }>([
      ['paypal', { total: 0, count: 0 }],
      ['google_pay', { total: 0, count: 0 }],
      ['mpesa', { total: 0, count: 0 }],
    ]);
    for (const d of donationRows) {
      const gw = d.gateway as PaymentGateway;
      const entry = gwMap.get(gw) ?? { total: 0, count: 0 };
      entry.total += d.amountUsdCents;
      entry.count += 1;
      gwMap.set(gw, entry);
    }

    const gatewayBreakdown = Array.from(gwMap.entries()).map(([gateway, stats]) => ({
      gateway,
      label: gatewayLabel(gateway),
      totalUsdCents: stats.total,
      count: stats.count,
    }));

    // Currency breakdown
    const curMap = new Map<CurrencyCode, { total: number; count: number }>();
    for (const d of donationRows) {
      const cur = d.currency as CurrencyCode;
      const entry = curMap.get(cur) ?? { total: 0, count: 0 };
      entry.total += d.amountUsdCents;
      entry.count += 1;
      curMap.set(cur, entry);
    }
    const currencyBreakdown = Array.from(curMap.entries()).map(([currency, stats]) => ({
      currency,
      totalUsdCents: stats.total,
      count: stats.count,
    }));

    // Category allocations
    const catMap = new Map<string, number>();
    for (const a of allocationRows) {
      catMap.set(a.category, (catMap.get(a.category) ?? 0) + a.amountUsdCents);
    }
    const categoryAllocations = Array.from(catMap.entries())
      .map(([category, totalUsdCents]) => ({
        category,
        totalUsdCents,
        percentage:
          totalDisbursedUsdCents > 0
            ? Math.round((totalUsdCents / totalDisbursedUsdCents) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.totalUsdCents - a.totalUsdCents);

    const directProgramTotal = allocationRows
      .filter((a) => a.category !== 'Independent Audit')
      .reduce((s, a) => s + a.amountUsdCents, 0);
    const programEfficiencyPct =
      totalDisbursedUsdCents > 0
        ? Math.round((directProgramTotal / totalDisbursedUsdCents) * 1000) / 10
        : 98.4;

    // Monthly velocity from real donations rows
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthMap = new Map<string, { usd: number; count: number; sortKey: string }>();
    for (const d of donationRows) {
      const y = d.createdAt.getUTCFullYear();
      const m = d.createdAt.getUTCMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const label = `${monthNames[m]} ${String(y).slice(2)}`;
      const entry = monthMap.get(label) ?? { usd: 0, count: 0, sortKey: key };
      entry.usd += d.amountUsdCents / 100;
      entry.count += 1;
      monthMap.set(label, entry);
    }
    const monthlyVelocity = Array.from(monthMap.entries())
      .sort((a, b) => a[1].sortKey.localeCompare(b[1].sortKey))
      .map(([month, stats]) => ({
        month,
        amountUsd: Math.round(stats.usd * 100) / 100,
        donationsCount: stats.count,
      }));

    return {
      totalRaisedUsdCents,
      totalDisbursedUsdCents,
      totalGoalUsdCents,
      totalDonors,
      activeCampaignsCount,
      fundedCampaignsCount,
      recurringMonthlyUsdCents,
      activeRecurringCount: activeRecurring.length,
      programEfficiencyPct,
      gatewayBreakdown,
      currencyBreakdown,
      categoryAllocations,
      monthlyVelocity,
      recentDonations: donationRows.slice(0, 20).map((d) => ({
        id: d.id,
        campaignId: d.campaignId,
        campaignTitle: d.campaignTitle,
        campaignSlug: d.campaignSlug,
        donorName: d.isAnonymous ? 'Anonymous Donor' : d.donorName,
        isAnonymous: d.isAnonymous,
        note: d.note,
        amountOriginalCents: d.amountOriginalCents,
        currency: d.currency as CurrencyCode,
        amountUsdCents: d.amountUsdCents,
        gateway: d.gateway as PaymentGateway,
        gatewayMode: d.gatewayMode as 'live' | 'sandbox',
        frequency: d.frequency as DonationFrequency,
        receiptNumber: d.receiptNumber,
        createdAt: d.createdAt.toISOString(),
      })),
      allocations: allocationRows,
      gatewayModes: getGatewayModes(),
    };
  } catch (error) {
    console.error('Failed to build transparency overview:', error);
    throw new Error('Unable to load financial transparency ledger.', { cause: error });
  }
}

export async function getReceiptByNumber(receiptNumber: string): Promise<DonationReceiptDTO | null> {
  try {
    await ensureSeeded();
    const cleaned = receiptNumber.trim().toUpperCase();
    const rows = await db
      .select({
        id: donations.id,
        receiptNumber: donations.receiptNumber,
        campaignTitle: campaigns.title,
        campaignSlug: campaigns.slug,
        campaignLocation: campaigns.location,
        donorName: donations.donorName,
        donorEmail: donations.donorEmail,
        donorPhone: donations.donorPhone,
        isAnonymous: donations.isAnonymous,
        amountOriginalCents: donations.amountOriginalCents,
        currency: donations.currency,
        exchangeRateToUsd: donations.exchangeRateToUsd,
        amountUsdCents: donations.amountUsdCents,
        gateway: donations.gateway,
        gatewayReference: donations.gatewayReference,
        gatewayMode: donations.gatewayMode,
        frequency: donations.frequency,
        taxYear: donations.taxYear,
        taxDeductible: donations.taxDeductible,
        createdAt: donations.createdAt,
        deliveryStatus: emailReceipts.deliveryStatus,
        taxJurisdiction: emailReceipts.taxJurisdiction,
      })
      .from(donations)
      .innerJoin(campaigns, eq(donations.campaignId, campaigns.id))
      .leftJoin(emailReceipts, eq(emailReceipts.donationId, donations.id))
      .where(sql`UPPER(${donations.receiptNumber}) = ${cleaned}`)
      .limit(1);

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      receiptNumber: r.receiptNumber,
      campaignTitle: r.campaignTitle,
      campaignSlug: r.campaignSlug,
      campaignLocation: r.campaignLocation,
      donorName: r.donorName,
      donorEmail: r.donorEmail,
      donorPhone: r.donorPhone,
      isAnonymous: r.isAnonymous,
      amountOriginalCents: r.amountOriginalCents,
      currency: r.currency as CurrencyCode,
      exchangeRateToUsd: r.exchangeRateToUsd,
      amountUsdCents: r.amountUsdCents,
      gateway: r.gateway as PaymentGateway,
      gatewayReference: r.gatewayReference,
      gatewayMode: r.gatewayMode as 'live' | 'sandbox',
      frequency: r.frequency as DonationFrequency,
      taxYear: r.taxYear,
      taxDeductible: r.taxDeductible,
      deliveryStatus: r.deliveryStatus ?? 'logged_no_smtp',
      taxJurisdiction: r.taxJurisdiction ?? 'Campaign Contribution Ledger Record',
      createdAt: r.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to look up receipt:', error);
    throw new Error('Unable to look up receipt right now.', { cause: error });
  }
}
