import type { Metadata } from 'next';
import { getTransparencyOverview, listCampaigns } from '@/lib/data-queries.ts';
import { AdminConsoleClient } from '@/components/client/AdminConsoleClient.tsx';
import { UtilityControls } from '@/components/client/UtilityControls.tsx';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Private Console',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function AdminPage() {
  const [campaigns, overview] = await Promise.all([
    listCampaigns(),
    getTransparencyOverview(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[var(--text-primary)]">
            Private management console
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            Authorized staff sign in with credentials provisioned by the deployment system account.
          </p>
        </div>
        <UtilityControls />
      </div>

      <AdminConsoleClient initialCampaigns={campaigns} initialOverview={overview} />
    </div>
  );
}
