import Link from 'next/link';
import { formatMoneyFromCents } from '@/lib/currency.ts';
import { gatewayLabel, type DonationPublicDTO } from '@/lib/types.ts';

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function RecentDonorsList({
  donations,
  showCampaign = true,
}: {
  donations: DonationPublicDTO[];
  showCampaign?: boolean;
}) {
  if (donations.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-8 text-center">
        <p className="text-sm text-[var(--text-secondary)]">
          Be the first to contribute and appear on the public ledger.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
      {donations.map((d) => (
        <div
          key={d.id}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-4 hover:bg-[var(--surface-subtle)]/40 transition-colors"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {d.donorName}
              {showCampaign && (
                <span className="font-normal text-[var(--text-secondary)]">
                  {' '}
                  supported{' '}
                  <Link
                    href={`/campaigns/${d.campaignSlug}`}
                    className="text-[var(--text-primary)] hover:text-[var(--accent-text)] hover:underline underline-offset-4"
                  >
                    {d.campaignTitle}
                  </Link>
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              <span>{gatewayLabel(d.gateway)}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>{d.frequency === 'one_time' ? 'One-time' : d.frequency}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="tabular-nums">{formatShortDate(d.createdAt)}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <Link
                href={`/receipts/${d.receiptNumber}`}
                className="font-mono hover:text-[var(--accent-text)] hover:underline"
              >
                {d.receiptNumber}
              </Link>
            </p>
            {d.note && (
              <p className="mt-1.5 text-xs italic text-[var(--text-secondary)]">
                &ldquo;{d.note}&rdquo;
              </p>
            )}
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {formatMoneyFromCents(d.amountOriginalCents, d.currency)}
            </p>
            {d.currency !== 'USD' && (
              <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                ≈ {formatMoneyFromCents(d.amountUsdCents, 'USD')}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
