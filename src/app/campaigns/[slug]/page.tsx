import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getCampaignBySlug } from '@/lib/data-queries.ts';
import { AllocationLedgerTable } from '@/components/AllocationLedgerTable.tsx';
import { RecentDonorsList } from '@/components/RecentDonorsList.tsx';
import { CampaignImage } from '@/components/client/CampaignImage.tsx';
import { DonateButton } from '@/components/client/DonateButton.tsx';
import { MoneyText } from '@/components/client/MoneyText.tsx';
import { UtilityControls } from '@/components/client/UtilityControls.tsx';

export const dynamic = 'force-dynamic';

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCampaignBySlug(slug);
  if (!data) notFound();

  const { campaign, updates, allocations, recentDonations } = data;
  const pct = Math.min(
    100,
    Math.round((campaign.raisedUsdCents / Math.max(1, campaign.goalUsdCents)) * 100),
  );
  const fundedUnits = Math.floor(
    campaign.raisedUsdCents / Math.max(1, campaign.impactUnitCostUsdCents),
  );
  const totalDisbursed = allocations.reduce((s, a) => s + a.amountUsdCents, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-[var(--border-hairline)]">
        <Link
          href="/#campaigns"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>All ward priorities</span>
        </Link>
        <UtilityControls />
      </div>

      {/* Hero split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 py-10 items-stretch">
        <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] min-h-[280px]">
          <CampaignImage
            src={campaign.imageUrl}
            alt={campaign.title}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {campaign.category} · {campaign.location}
              {campaign.status === 'funded' && ' · Fully funded'}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-medium leading-tight text-[var(--text-primary)]">
              {campaign.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              {campaign.summary}
            </p>
          </div>

          <div className="mt-8 space-y-4 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="font-mono text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  <MoneyText usdCents={campaign.raisedUsdCents} />
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  raised of <MoneyText usdCents={campaign.goalUsdCents} className="font-mono" /> goal
                </p>
              </div>
              <span className="font-mono text-sm font-semibold text-[var(--accent-text)] tabular-nums">
                {pct}%
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] origin-left"
                style={{ transform: `scaleX(${pct / 100})` }}
              />
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <dt className="text-[var(--text-muted)]">Impact delivered</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                  {fundedUnits.toLocaleString()} {campaign.impactUnitLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Total disbursed</dt>
                <dd className="mt-0.5 font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  <MoneyText usdCents={totalDisbursed} />
                </dd>
              </div>
            </dl>

            <DonateButton
              campaignId={campaign.id}
              label="Support this priority"
              className="w-full py-3 text-sm font-semibold"
            />
          </div>
        </div>
      </section>

      {/* Narrative + Field Milestones */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 py-6 border-t border-[var(--border-hairline)]">
        <div className="lg:col-span-7 space-y-4 pt-6">
          <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">
            Ward scope &amp; accountability
          </h2>
          <p className="max-w-prose text-base leading-relaxed text-[var(--text-secondary)]">
            {campaign.description}
          </p>
          <p className="text-sm text-[var(--text-muted)]">
            Cost benchmark: approximately{' '}
            <MoneyText usdCents={campaign.impactUnitCostUsdCents} className="font-mono font-medium text-[var(--text-primary)]" />{' '}
            per {campaign.impactUnitLabel}.
          </p>
        </div>

        <div className="lg:col-span-5 space-y-4 pt-6">
          <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">
            Verified field milestones
          </h2>
          {updates.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Field updates will appear here as disbursements are deployed.
            </p>
          ) : (
            <div className="space-y-4">
              {updates.map((u) => (
                <article
                  key={u.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-4"
                >
                  <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    {u.milestoneDate}
                    {u.amountDisbursedUsdCents > 0 && (
                      <>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <MoneyText usdCents={u.amountDisbursedUsdCents} /> deployed
                      </>
                    )}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {u.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {u.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Campaign-specific Ledger & Donors */}
      <section className="py-10 space-y-10 border-t border-[var(--border-hairline)]">
        <div>
          <h2 className="mb-4 font-display text-2xl font-medium text-[var(--text-primary)]">
            Itemized vendor disbursements
          </h2>
          <AllocationLedgerTable allocations={allocations} compact />
        </div>
        <div>
          <h2 className="mb-4 font-display text-2xl font-medium text-[var(--text-primary)]">
            Recent campaign supporters
          </h2>
          <RecentDonorsList donations={recentDonations} showCampaign={false} />
        </div>
      </section>
    </div>
  );
}
