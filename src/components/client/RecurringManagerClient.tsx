'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import {
  lookupRecurringByTokenAction,
  updateRecurringStatusAction,
} from '@/actions/donations.ts';
import { formatMoneyFromCents } from '@/lib/currency.ts';
import {
  gatewayLabel,
  type RecurringPlanDTO,
  type RecurringStatus,
} from '@/lib/types.ts';

export function RecurringManagerClient() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [plans, setPlans] = useState<RecurringPlanDTO[]>([]);

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setLoading(true);
    try {
      const res = await lookupRecurringByTokenAction(email, token);
      if (!res.ok || !res.data) {
        setPlans([]);
        setError(res.error || 'No matching recurring pledge found.');
        return;
      }
      setPlans(res.data);
    } finally {
      setLoading(false);
    }
  }

  async function handleStatusChange(planId: number, status: RecurringStatus) {
    setError(null);
    setFeedback(null);
    setUpdatingId(planId);
    try {
      const res = await updateRecurringStatusAction({
        planId,
        donorEmail: email,
        manageToken: token,
        status,
      });
      if (!res.ok || !res.data) {
        setError(res.error || 'Could not update pledge status.');
        return;
      }
      setPlans((prev) => prev.map((p) => (p.id === planId ? res.data! : p)));
      setFeedback(`Recurring pledge updated to ${status}.`);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleLookup}
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="rec-email"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Donor email address
            </label>
            <input
              id="rec-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="faith.wambui@example.org"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="rec-token"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Management token (included on receipt)
            </label>
            <input
              id="rec-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="MNW-XXXXXX"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-muted)]">
            No password or login required. Tokens are verified using SHA-256 hashes on the server.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Find my pledges</span>
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        )}
        {feedback && (
          <p className="text-sm text-[var(--accent-text)]">{feedback}</p>
        )}
      </form>

      {plans.length > 0 && (
        <div className="space-y-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {gatewayLabel(plan.gateway)} · {plan.frequency} · Status: {plan.status}
                  </p>
                  <Link
                    href={`/campaigns/${plan.campaignSlug}`}
                    className="mt-1 block font-display text-xl font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                  >
                    {plan.campaignTitle}
                  </Link>
                  <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                    Next scheduled gift: {new Date(plan.nextChargeDate).toLocaleDateString('en-US')}
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    {plan.cyclesCompleted} cycles completed
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    Lifetime: {formatMoneyFromCents(plan.totalContributedUsdCents, 'USD')}
                  </p>
                </div>

                <div className="sm:text-right">
                  <p className="font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatMoneyFromCents(plan.amountOriginalCents, plan.currency)}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">per {plan.frequency.replace('ly', '')}</p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-4">
                {plan.status === 'active' && (
                  <button
                    type="button"
                    disabled={updatingId === plan.id}
                    onClick={() => handleStatusChange(plan.id, 'paused')}
                    className="rounded-lg border border-[var(--border-hairline)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-60"
                  >
                    Pause pledge
                  </button>
                )}
                {plan.status === 'paused' && (
                  <button
                    type="button"
                    disabled={updatingId === plan.id}
                    onClick={() => handleStatusChange(plan.id, 'active')}
                    className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-4 py-2 text-xs font-medium text-white cursor-pointer disabled:opacity-60"
                  >
                    Resume pledge
                  </button>
                )}
                {plan.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={updatingId === plan.id}
                    onClick={() => handleStatusChange(plan.id, 'cancelled')}
                    className="rounded-lg border border-red-300 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-60"
                  >
                    Cancel recurring gift
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
