'use client';

import type { TransparencyOverviewDTO } from '@/lib/types.ts';
import { AllocationLedgerTable } from '@/components/AllocationLedgerTable.tsx';
import { RecentDonorsList } from '@/components/RecentDonorsList.tsx';
import { MoneyText } from './MoneyText.tsx';
import { ReceiptLookupClient } from './ReceiptLookupClient.tsx';
import { TransparencyChartsClient } from './TransparencyChartsClient.tsx';

/** Rendered only inside the signed-in console; the data comes from an authorized action. */
export function AdminLedger({ overview, token }: { overview: TransparencyOverviewDTO; token: string }) {
  const stats = [
    { label: 'Cumulative raised', value: <MoneyText usdCents={overview.totalRaisedUsdCents} /> },
    { label: 'Recorded disbursements', value: <MoneyText usdCents={overview.totalDisbursedUsdCents} /> },
    {
      label: 'Grassroots spend ratio',
      value: overview.totalDisbursedUsdCents > 0 ? `${overview.programEfficiencyPct}%` : '—',
    },
  ];

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5">
            <p className="text-xs text-[var(--text-muted)]">{stat.label}</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">{stat.value}</p>
          </div>
        ))}
      </div>
      <TransparencyChartsClient key={overview.totalRaisedUsdCents} initialOverview={overview} token={token} />
      <ReceiptLookupClient />
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">Fund disbursement register</h2>
        <AllocationLedgerTable allocations={overview.allocations} />
      </section>
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">Latest confirmed contributions</h2>
        <RecentDonorsList donations={overview.recentDonations} />
      </section>
    </div>
  );
}
