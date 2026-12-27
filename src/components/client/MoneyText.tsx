'use client';

import { formatUsdInCurrency } from '@/lib/currency.ts';
import { usePreferences } from './PreferencesProvider.tsx';

export function MoneyText({
  usdCents,
  compact = false,
  className = '',
}: {
  usdCents: number;
  compact?: boolean;
  className?: string;
}) {
  const { currency } = usePreferences();
  return (
    <span className={`tabular-nums ${className}`}>
      {formatUsdInCurrency(usdCents, currency, { compact })}
    </span>
  );
}
