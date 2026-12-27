import type { FundAllocationDTO } from '@/lib/types.ts';
import { MoneyText } from './client/MoneyText.tsx';

export function AllocationLedgerTable({
  allocations,
  compact = false,
}: {
  allocations: FundAllocationDTO[];
  compact?: boolean;
}) {
  if (allocations.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-8 text-center">
        <p className="text-sm text-[var(--text-secondary)]">
          No fund disbursements have been recorded yet.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
      <table className="w-full min-w-[680px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 text-xs font-medium text-[var(--text-muted)]">
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 font-medium">Reference</th>
            {!compact && <th className="px-4 py-3 font-medium">Campaign</th>}
            <th className="px-4 py-3 font-medium">Category &amp; Vendor</th>
            <th className="px-4 py-3 font-medium">Description</th>
            <th className="px-4 py-3 text-right font-medium">Disbursed</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-hairline)]">
          {allocations.map((row) => (
            <tr
              key={row.id}
              className="hover:bg-[var(--surface-subtle)]/40 transition-colors"
            >
              <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                {row.disbursedAt}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)] whitespace-nowrap">
                {row.referenceCode}
              </td>
              {!compact && (
                <td className="px-4 py-3 text-[var(--text-primary)] max-w-[180px] truncate">
                  {row.campaignTitle}
                </td>
              )}
              <td className="px-4 py-3">
                <p className="font-medium text-[var(--text-primary)]">{row.vendor}</p>
                <p className="text-xs text-[var(--text-muted)]">{row.category}</p>
              </td>
              <td className="px-4 py-3 text-[var(--text-secondary)] max-w-[260px]">
                {row.description}
              </td>
              <td className="px-4 py-3 text-right font-mono font-medium text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                <MoneyText usdCents={row.amountUsdCents} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
