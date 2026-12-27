import { getTransparencyOverview } from '@/lib/data-queries.ts';
import { AllocationLedgerTable } from '@/components/AllocationLedgerTable.tsx';
import { RecentDonorsList } from '@/components/RecentDonorsList.tsx';
import { MoneyText } from '@/components/client/MoneyText.tsx';
import { ReceiptLookupClient } from '@/components/client/ReceiptLookupClient.tsx';
import { TransparencyChartsClient } from '@/components/client/TransparencyChartsClient.tsx';
import { UtilityControls } from '@/components/client/UtilityControls.tsx';

export const dynamic = 'force-dynamic';

export default async function LedgerPage() {
  const overview = await getTransparencyOverview();

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div>
          <p className="text-xs font-medium text-[var(--accent-text)]">
            Public supporter dashboard
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-medium text-[var(--text-primary)]">
            Financial transparency ledger
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            Real-time contributions, multi-currency conversion equivalents, payment rail
            breakdown, and itemized campaign expenses.
          </p>
        </div>
        <UtilityControls />
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
        <div className="p-5">
          <p className="text-xs text-[var(--text-muted)]">Cumulative raised</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            <MoneyText usdCents={overview.totalRaisedUsdCents} />
          </p>
        </div>
        <div className="p-5 border-l lg:border-l-0 border-[var(--border-hairline)]">
          <p className="text-xs text-[var(--text-muted)]">Verified disbursements</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            <MoneyText usdCents={overview.totalDisbursedUsdCents} />
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[var(--text-muted)]">Grassroots spend ratio</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent-text)] tabular-nums">
            {overview.programEfficiencyPct}%
          </p>
        </div>
        <div className="p-5 border-l lg:border-l-0 border-[var(--border-hairline)]">
          <p className="text-xs text-[var(--text-muted)]">Monthly recurring</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            <MoneyText usdCents={overview.recurringMonthlyUsdCents} />
          </p>
        </div>
      </div>

      {/* Interactive Recharts analytics + CSV export Server Actions */}
      <TransparencyChartsClient initialOverview={overview} />

      {/* Public Receipt Verification */}
      <ReceiptLookupClient />

      {/* Full Disbursements Table */}
      <section id="allocations" className="scroll-mt-20 space-y-4">
        <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">
          Complete fund disbursement register
        </h2>
        <AllocationLedgerTable allocations={overview.allocations} />
      </section>

      {/* Complete Recent Donations */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">
          Latest verified contributions
        </h2>
        <RecentDonorsList donations={overview.recentDonations} />
      </section>
    </div>
  );
}
