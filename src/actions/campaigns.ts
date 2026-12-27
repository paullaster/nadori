'use server';

import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { campaigns, campaignUpdates, donations, fundAllocations } from '../db/schema.ts';
import { requireAuthenticatedUser } from '../lib/auth-server.ts';
import { listCampaigns } from '../lib/data-queries.ts';
import type {
  ActionResult,
  CampaignDTO,
  CampaignStatus,
  CampaignUpdateDTO,
  FundAllocationDTO,
} from '../lib/types.ts';

function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/images/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const DEFAULT_IMAGES: Record<string, string> = {
  'Grassroots Outreach': '/images/mn_community_baraza_1797783782974.jpg',
  'Water & Drainage': '/images/mn_water_drainage_1797783783060.jpg',
  Healthcare: '/images/mn_health_centre_1797783781790.jpg',
  'Jobs & Enterprise': '/images/mn_youth_market_1797783783937.jpg',
  'Safety & Education': '/images/mn_safe_streets_1797783785426.jpg',
};

export async function fetchCampaignsAction(): Promise<ActionResult<CampaignDTO[]>> {
  try {
    const rows = await listCampaigns();
    return { ok: true, data: rows };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to fetch campaigns.',
    };
  }
}

const createCampaignSchema = z.object({
  title: z.string().trim().min(4).max(120),
  category: z.enum([
    'Grassroots Outreach',
    'Water & Drainage',
    'Healthcare',
    'Jobs & Enterprise',
    'Safety & Education',
  ]),
  location: z.string().trim().min(2).max(100),
  summary: z.string().trim().min(10).max(280),
  description: z.string().trim().min(20).max(2500),
  imageUrl: z.string().trim().optional(),
  goalUsd: z.number().positive().max(10000000),
  impactUnitLabel: z.string().trim().min(3).max(80),
  impactUnitCostUsd: z.number().positive().max(100000),
  featured: z.boolean().optional(),
});

export async function createCampaignAction(
  idToken: string,
  input: z.input<typeof createCampaignSchema>,
): Promise<ActionResult<CampaignDTO>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin', 'manager']);
    const parsed = createCampaignSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Please check campaign fields.',
      };
    }

    const baseSlug = slugify(parsed.data.title) || `campaign-${Date.now()}`;
    const existing = await db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.slug, baseSlug))
      .limit(1);
    const finalSlug = existing.length > 0 ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const chosenImage =
      parsed.data.imageUrl && isSafeImageUrl(parsed.data.imageUrl)
        ? parsed.data.imageUrl.trim()
        : DEFAULT_IMAGES[parsed.data.category];

    const inserted = await db
      .insert(campaigns)
      .values({
        slug: finalSlug,
        title: parsed.data.title,
        category: parsed.data.category,
        location: parsed.data.location,
        summary: parsed.data.summary,
        description: parsed.data.description,
        imageUrl: chosenImage,
        goalUsdCents: Math.round(parsed.data.goalUsd * 100),
        raisedUsdCents: 0,
        donorCount: 0,
        impactUnitLabel: parsed.data.impactUnitLabel,
        impactUnitCostUsdCents: Math.round(parsed.data.impactUnitCostUsd * 100),
        status: 'active',
        featured: Boolean(parsed.data.featured),
      })
      .returning();

    const c = inserted[0];
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath(`/campaigns/${c.slug}`);

    return {
      ok: true,
      data: {
        id: c.id,
        slug: c.slug,
        title: c.title,
        category: c.category,
        location: c.location,
        summary: c.summary,
        description: c.description,
        imageUrl: c.imageUrl,
        goalUsdCents: c.goalUsdCents,
        raisedUsdCents: c.raisedUsdCents,
        donorCount: c.donorCount,
        impactUnitLabel: c.impactUnitLabel,
        impactUnitCostUsdCents: c.impactUnitCostUsdCents,
        status: c.status as CampaignStatus,
        featured: c.featured,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      },
    };
  } catch (error) {
    console.error('Create campaign failed:', error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to create campaign.',
    };
  }
}

const updateStatusSchema = z.object({
  campaignId: z.number().int().positive(),
  status: z.enum(['active', 'funded', 'paused']),
});

export async function updateCampaignStatusAction(
  idToken: string,
  input: { campaignId: number; status: CampaignStatus },
): Promise<ActionResult<CampaignDTO>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin', 'manager']);
    const parsed = updateStatusSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid status update.' };
    }

    const updated = await db
      .update(campaigns)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(campaigns.id, parsed.data.campaignId))
      .returning();

    if (updated.length === 0) {
      return { ok: false, error: 'Campaign not found.' };
    }
    const c = updated[0];
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath(`/campaigns/${c.slug}`);

    return {
      ok: true,
      data: {
        id: c.id,
        slug: c.slug,
        title: c.title,
        category: c.category,
        location: c.location,
        summary: c.summary,
        description: c.description,
        imageUrl: c.imageUrl,
        goalUsdCents: c.goalUsdCents,
        raisedUsdCents: c.raisedUsdCents,
        donorCount: c.donorCount,
        impactUnitLabel: c.impactUnitLabel,
        impactUnitCostUsdCents: c.impactUnitCostUsdCents,
        status: c.status as CampaignStatus,
        featured: c.featured,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to update campaign status.',
    };
  }
}

export async function deleteCampaignAction(
  idToken: string,
  campaignId: number,
): Promise<ActionResult<{ deletedId: number }>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin']);
    // Deleting cascades, so a campaign with any financial or public history can only be paused.
    for (const table of [donations, fundAllocations, campaignUpdates]) {
      const used = await db.select({ id: table.id }).from(table).where(eq(table.campaignId, campaignId)).limit(1);
      if (used.length > 0) {
        return { ok: false, error: 'This campaign has records attached. Pause it instead of deleting it.' };
      }
    }
    const deleted = await db
      .delete(campaigns)
      .where(eq(campaigns.id, campaignId))
      .returning({ id: campaigns.id, slug: campaigns.slug });

    if (deleted.length === 0) {
      return { ok: false, error: 'Campaign not found.' };
    }

    revalidatePath('/');
    revalidatePath('/admin');
    return { ok: true, data: { deletedId: deleted[0].id } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to delete campaign.',
    };
  }
}

const addUpdateSchema = z.object({
  campaignId: z.number().int().positive(),
  title: z.string().trim().min(4).max(140),
  body: z.string().trim().min(10).max(2000),
  amountDisbursedUsd: z.number().min(0).max(5000000),
  milestoneDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function addCampaignUpdateAction(
  idToken: string,
  input: z.input<typeof addUpdateSchema>,
): Promise<ActionResult<CampaignUpdateDTO>> {
  try {
    const actor = await requireAuthenticatedUser(idToken, ['admin', 'manager']);
    const parsed = addUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid milestone input.' };
    }

    const inserted = await db
      .insert(campaignUpdates)
      .values({
        campaignId: parsed.data.campaignId,
        title: parsed.data.title,
        body: parsed.data.body,
        amountDisbursedUsdCents: Math.round(parsed.data.amountDisbursedUsd * 100),
        milestoneDate: parsed.data.milestoneDate,
        authorEmail: actor.email,
      })
      .returning();

    const u = inserted[0];
    revalidatePath('/');
    revalidatePath('/admin');
    return {
      ok: true,
      data: {
        id: u.id,
        campaignId: u.campaignId,
        title: u.title,
        body: u.body,
        amountDisbursedUsdCents: u.amountDisbursedUsdCents,
        milestoneDate: u.milestoneDate,
        authorEmail: u.authorEmail,
        createdAt: u.createdAt.toISOString(),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to publish field update.',
    };
  }
}

const addAllocationSchema = z.object({
  campaignId: z.number().int().positive(),
  category: z.enum([
    'Grassroots Outreach',
    'Civic Printing & Media',
    'Venue & Logistics',
    'Community Assessments',
    'Independent Audit',
  ]),
  description: z.string().trim().min(6).max(240),
  amountUsd: z.number().positive().max(5000000),
  vendor: z.string().trim().min(2).max(120),
  referenceCode: z.string().trim().min(3).max(60),
  disbursedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function addFundAllocationAction(
  idToken: string,
  input: z.input<typeof addAllocationSchema>,
): Promise<ActionResult<FundAllocationDTO>> {
  try {
    await requireAuthenticatedUser(idToken, ['admin', 'manager']);
    const parsed = addAllocationSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid allocation entry.' };
    }

    const campaignRow = await db
      .select({ id: campaigns.id, title: campaigns.title, slug: campaigns.slug })
      .from(campaigns)
      .where(eq(campaigns.id, parsed.data.campaignId))
      .limit(1);
    if (campaignRow.length === 0) {
      return { ok: false, error: 'Selected campaign does not exist.' };
    }

    const inserted = await db
      .insert(fundAllocations)
      .values({
        campaignId: parsed.data.campaignId,
        category: parsed.data.category,
        description: parsed.data.description,
        amountUsdCents: Math.round(parsed.data.amountUsd * 100),
        vendor: parsed.data.vendor,
        referenceCode: parsed.data.referenceCode.toUpperCase(),
        disbursedAt: parsed.data.disbursedAt,
      })
      .returning();

    const a = inserted[0];
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath(`/campaigns/${campaignRow[0].slug}`);

    return {
      ok: true,
      data: {
        id: a.id,
        campaignId: a.campaignId,
        campaignTitle: campaignRow[0].title,
        category: a.category,
        description: a.description,
        amountUsdCents: a.amountUsdCents,
        vendor: a.vendor,
        referenceCode: a.referenceCode,
        disbursedAt: a.disbursedAt,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to record fund allocation.',
    };
  }
}
