'use server';

import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { campaigns, fundAllocations } from '../db/schema.ts';
import { requireAuthenticatedUser } from '../lib/auth-server.ts';
import { getTransparencyOverview } from '../lib/data-queries.ts';
import {
  csvCell,
  type ActionResult,
  type TransparencyOverviewDTO,
} from '../lib/types.ts';

// The ledger is restricted to administrators ('system' always passes the role check).
export async function refreshTransparencyAction(token: string): Promise<
  ActionResult<TransparencyOverviewDTO>
> {
  try {
    await requireAuthenticatedUser(token, ['admin']);
    const overview = await getTransparencyOverview();
    return { ok: true, data: overview };
  } catch (error) {
    return {
      ok: false,
      error: 'Unable to refresh analytics.',
    };
  }
}

export async function exportAllocationsCsvAction(token: string): Promise<
  ActionResult<{ filename: string; csv: string }>
> {
  try {
    await requireAuthenticatedUser(token, ['admin']);
    const rows = await db
      .select({
        disbursedAt: fundAllocations.disbursedAt,
        referenceCode: fundAllocations.referenceCode,
        campaignTitle: campaigns.title,
        category: fundAllocations.category,
        vendor: fundAllocations.vendor,
        description: fundAllocations.description,
        amountUsdCents: fundAllocations.amountUsdCents,
      })
      .from(fundAllocations)
      .innerJoin(campaigns, eq(fundAllocations.campaignId, campaigns.id))
      .orderBy(desc(fundAllocations.disbursedAt));

    const header = [
      'Date Disbursed',
      'Reference Code',
      'Campaign',
      'Category',
      'Vendor / Recipient',
      'Description',
      'Amount (USD)',
    ].map(csvCell);

    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.disbursedAt,
          r.referenceCode,
          r.campaignTitle,
          r.category,
          r.vendor,
          r.description,
          (r.amountUsdCents / 100).toFixed(2),
        ]
          .map(csvCell)
          .join(','),
      );
    }

    return {
      ok: true,
      data: {
        filename: `mathare-north-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
        csv: lines.join('\r\n'),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: 'Unable to export allocations report.',
    };
  }
}
