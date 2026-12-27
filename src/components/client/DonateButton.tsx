'use client';

import { usePreferences } from './PreferencesProvider.tsx';

export function DonateButton({
  campaignId,
  label = 'Donate',
  variant = 'primary',
  className = '',
}: {
  campaignId?: number;
  label?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  className?: string;
}) {
  const { openDonate, canDonate } = usePreferences();
  if (!canDonate) return null;

  const styles =
    variant === 'primary'
      ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white'
      : variant === 'secondary'
        ? 'bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
        : 'text-[var(--accent-text)] hover:underline px-0 py-0';

  return (
    <button
      type="button"
      onClick={() => openDonate(campaignId)}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] cursor-pointer ${styles} ${className}`}
    >
      {label}
    </button>
  );
}
