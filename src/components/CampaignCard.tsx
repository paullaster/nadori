import Link from 'next/link';
import type { CampaignDTO } from '@/lib/types.ts';
import { CampaignImage } from './client/CampaignImage.tsx';
import { DonateButton } from './client/DonateButton.tsx';
import { MoneyText } from './client/MoneyText.tsx';

export function CampaignCard({ campaign }: { campaign: CampaignDTO }) {
  const pct = Math.min(
    100,
    Math.round((campaign.raisedUsdCents / Math.max(1, campaign.goalUsdCents)) * 100),
  );
  const fundedUnits = Math.floor(
    campaign.raisedUsdCents / Math.max(1, campaign.impactUnitCostUsdCents),
  );

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] transition-transform duration-200 hover:-translate-y-0.5">
      <Link
        href={`/campaigns/${campaign.slug}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-[var(--surface-subtle)]"
      >
        <CampaignImage
          src={campaign.imageUrl}
          alt={campaign.title}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </Link>

      <div className="flex flex-1 flex-col p-5">
        {/* Zero-pill static metadata */}
        <p className="text-xs font-medium text-[var(--text-muted)]">
          <span>{campaign.category}</span>
          <span aria-hidden="true" className="mx-1.5">·</span>
          <span>{campaign.location}</span>
          {campaign.status === 'funded' && (
            <>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="text-[var(--accent-text)] font-semibold">Goal reached</span>
            </>
          )}
        </p>

        <Link href={`/campaigns/${campaign.slug}`} className="mt-2 block">
          <h3 className="font-display text-xl font-medium leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors">
            {campaign.title}
          </h3>
        </Link>

        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-2">
          {campaign.summary}
        </p>

        <div className="mt-auto pt-5">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <div>
              <MoneyText
                usdCents={campaign.raisedUsdCents}
                className="font-mono font-semibold text-[var(--text-primary)]"
              />
              <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                of <MoneyText usdCents={campaign.goalUsdCents} className="font-mono" />
              </span>
            </div>
            <span className="font-mono text-xs font-medium text-[var(--accent-text)] tabular-nums">
              {pct}%
            </span>
          </div>

          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${campaign.title} funding progress`}
          >
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-transform duration-500 ease-out origin-left"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>

          <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
            {fundedUnits.toLocaleString()} {campaign.impactUnitLabel}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {campaign.donorCount.toLocaleString()} donors
          </p>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
            <Link
              href={`/campaigns/${campaign.slug}`}
              className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline underline-offset-4 whitespace-nowrap"
            >
              View details
            </Link>
            <DonateButton
              campaignId={campaign.id}
              label={campaign.status === 'funded' ? 'Add support' : 'Contribute'}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
