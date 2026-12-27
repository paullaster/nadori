'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { lookupReceiptAction } from '@/actions/donations.ts';

export function ReceiptLookupClient() {
  const router = useRouter();
  const [receiptNumber, setReceiptNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await lookupReceiptAction(receiptNumber);
      if (!res.ok || !res.data) {
        setError(res.error || 'No receipt found for that number.');
        return;
      }
      router.push(`/receipts/${res.data.receiptNumber}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5">
      <h3 className="font-display text-lg font-medium text-[var(--text-primary)]">
        Verify or download an official contribution receipt
      </h3>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">
        Enter your receipt number (for example, <code className="font-mono text-xs">MNW-2026-1001</code>)
        to open the printable receipt record.
      </p>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={receiptNumber}
            onChange={(e) => setReceiptNumber(e.target.value)}
            placeholder="MNW-2026-1001"
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] py-2.5 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {loading ? 'Searching...' : 'Find receipt'}
        </button>
      </form>
      {error && (
        <p className="mt-2 text-xs text-red-700 dark:text-red-300">{error}</p>
      )}
    </div>
  );
}
