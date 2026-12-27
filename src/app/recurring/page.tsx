import { RecurringManagerClient } from '@/components/client/RecurringManagerClient.tsx';
import { UtilityControls } from '@/components/client/UtilityControls.tsx';

export const dynamic = 'force-dynamic';

export default function RecurringPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div>
          <p className="text-xs font-medium text-[var(--accent-text)]">
            Donor self-service
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-medium text-[var(--text-primary)]">
            Manage recurring giving
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            Pause, resume, or cancel your monthly, quarterly, or annual pledge using your email and
            receipt management token.
          </p>
        </div>
        <UtilityControls />
      </div>

      <RecurringManagerClient />

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">Where do I find my management token?</p>
        <p className="mt-1">
          Every recurring donation confirmation and automated email receipt includes a unique
          management token (format <code className="font-mono">MNW-XXXXXXXXXXXX</code>). Sample
          demo lookup: <code className="font-mono">faith.wambui@example.org</code> with token{' '}
          <code className="font-mono">mnw-demo-faith-2026</code>.
        </p>
      </div>
    </div>
  );
}
