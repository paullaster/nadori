'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import { checkDonationAction, startDonationAction } from '@/actions/donations.ts';
import {
  CURRENCIES,
  CURRENCY_LIST,
  convertCurrencyCentsToUsdCents,
  formatMoneyFromCents,
  type CurrencyCode,
} from '@/lib/currency.ts';
import {
  gatewayLabel,
  type CampaignDTO,
  type DonationReceiptDTO,
  type PaymentGateway,
} from '@/lib/types.ts';

type Gateway = 'paypal' | 'mpesa';

const GATEWAYS: Record<Gateway, { label: string; hint: string; currencies: CurrencyCode[] }> = {
  mpesa: { label: 'M-Pesa', hint: 'Prompt sent to your phone', currencies: ['KES'] },
  paypal: { label: 'PayPal', hint: 'Card or PayPal balance', currencies: ['USD', 'EUR', 'GBP'] },
};

const POLL_INTERVAL_MS = 6000;
const POLL_ATTEMPTS = 18;

export function DonationDrawer({
  open,
  onClose,
  campaigns,
  initialCampaignId,
  methods,
}: {
  open: boolean;
  onClose: () => void;
  campaigns: CampaignDTO[];
  initialCampaignId?: number;
  methods: PaymentGateway[];
}) {
  const router = useRouter();
  const available = CURRENCY_LIST.filter((code) =>
    methods.some((m) => GATEWAYS[m as Gateway]?.currencies.includes(code)),
  );
  const [chosenCurrency, setCurrency] = useState<CurrencyCode | null>(null);
  const currency = chosenCurrency ?? (available.includes('KES') ? 'KES' : available[0] ?? 'USD');
  const [chosenAmount, setAmountMajor] = useState<string | null>(null);
  const amountMajor = chosenAmount ?? String(CURRENCIES[currency].presets[1]);
  const gateway: Gateway =
    (methods as Gateway[]).find((m) => GATEWAYS[m].currencies.includes(currency)) ?? 'mpesa';
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donorPhone, setDonorPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DonationReceiptDTO | null>(null);
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const attempt = useRef(0);

  useEffect(() => {
    if (open) {
      setError(null);
      setReceipt(null);
      setWaitingFor(null);
      setSubmitting(false);
    } else {
      attempt.current += 1; // stops polling once the dialog closes
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeCampaign =
    campaigns.find((c) => c.id === initialCampaignId) ??
    campaigns.find((c) => c.featured) ??
    campaigns[0];
  const parsedAmount = Number(amountMajor) || 0;
  const amountUsdCents =
    parsedAmount > 0
      ? convertCurrencyCentsToUsdCents(Math.round(parsedAmount * 100), currency)
      : 0;

  function handleCurrencyChange(next: CurrencyCode) {
    setCurrency(next);
    setAmountMajor(null);
  }

  async function waitForPayment(receiptNumber: string) {
    const current = ++attempt.current;
    setWaitingFor(receiptNumber);
    for (let i = 0; i < POLL_ATTEMPTS; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      if (attempt.current !== current) return;
      const res = await checkDonationAction(receiptNumber).catch(() => null);
      if (attempt.current !== current) return;
      if (res?.data?.status === 'completed' && res.data.receipt) {
        setReceipt(res.data.receipt);
        setWaitingFor(null);
        router.refresh();
        return;
      }
      if (res?.data?.status === 'failed') {
        setWaitingFor(null);
        setError('The payment was cancelled or declined. You have not been charged.');
        return;
      }
    }
    setWaitingFor(null);
    setError(
      `We have not received confirmation yet. If M-Pesa sent you a confirmation SMS, do not pay again: check receipt ${receiptNumber} later.`,
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeCampaign) return;
    setError(null);
    setSubmitting(true);

    try {
      const result = await startDonationAction({
        campaignId: activeCampaign.id,
        donorName: donorName.trim() || undefined,
        donorEmail: donorEmail.trim() || undefined,
        donorPhone: gateway === 'mpesa' ? donorPhone : undefined,
        amountMajor: parsedAmount,
        currency,
        gateway,
      });

      if (!result.ok || !result.data) {
        setError(result.error || 'Payment could not be started.');
        return;
      }
      if (result.data.redirectUrl) {
        window.location.assign(result.data.redirectUrl);
        return;
      }
      await waitForPayment(result.data.receiptNumber);
    } catch {
      setError('Something went wrong. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-dialog-title"
    >
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-sheet-in relative z-10 flex max-h-[100dvh] sm:max-h-[92vh] w-full max-w-xl flex-col overflow-hidden sm:rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div>
            <h2
              id="donate-dialog-title"
              className="font-display text-xl font-semibold text-[var(--text-primary)]"
            >
              {receipt ? 'Contribution confirmed' : 'Complete your contribution'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              No account required
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contribution dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {receipt ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-soft)] p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]">
                  <ShieldCheck className="h-5 w-5" />
                  <span>Thank you for standing with Nelly Noels</span>
                </div>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Thank you,{' '}
                  <strong className="text-[var(--text-primary)]">{receipt.donorName}</strong>. Your
                  contribution of{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {formatMoneyFromCents(receipt.amountOriginalCents, receipt.currency)}
                  </strong>{' '}
                  has been received via {gatewayLabel(receipt.gateway)}.
                </p>
              </div>

              <dl className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] text-sm">
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-[var(--text-muted)]">Receipt Number</dt>
                  <dd className="font-mono font-semibold text-[var(--text-primary)]">
                    {receipt.receiptNumber}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-[var(--text-muted)]">Gateway Reference</dt>
                  <dd className="font-mono text-[var(--text-primary)]">{receipt.gatewayReference}</dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-[var(--text-muted)]">USD Equivalent</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatMoneyFromCents(receipt.amountUsdCents, 'USD')}
                  </dd>
                </div>
                {receipt.deliveryStatus === 'sent' && donorEmail && (
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--text-muted)]">Email Receipt</dt>
                    <dd className="text-[var(--text-primary)] text-right">Sent to {donorEmail}</dd>
                  </div>
                )}
              </dl>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  href={`/receipts/${receipt.receiptNumber}`}
                  onClick={onClose}
                  className="flex-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-4 py-2.5 text-sm font-medium text-white transition-colors"
                >
                  View &amp; print receipt
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-lg border border-[var(--border-hairline)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
                >
                  {error}
                </div>
              )}

              {waitingFor && (
                <div role="status" className="rounded-lg border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-text)]">
                  Check your phone and enter your M-Pesa PIN. Waiting for confirmation of {waitingFor}.
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Currency
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1">
                  {available.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleCurrencyChange(code)}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        currency === code
                          ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount presets + custom */}
              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Contribution amount ({CURRENCIES[currency].label})
                </span>
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {CURRENCIES[currency].presets.map((preset) => {
                    const active = Number(amountMajor) === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountMajor(String(preset))}
                        className={`rounded-lg border py-2 font-mono text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                            : 'border-[var(--border-hairline)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        {CURRENCIES[currency].symbol}
                        {preset.toLocaleString()}
                      </button>
                    );
                  })}
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-[var(--text-muted)]">
                    {CURRENCIES[currency].symbol}
                  </span>
                  <input
                    type="number"
                    min={CURRENCIES[currency].minAmount}
                    step={gateway === 'mpesa' ? 1 : 0.01}
                    required
                    value={amountMajor}
                    onChange={(e) => setAmountMajor(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] py-2.5 pl-12 pr-3 font-mono text-sm tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    placeholder="Custom amount"
                  />
                </div>
                {parsedAmount > 0 && currency !== 'USD' && (
                  <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                    ≈ {formatMoneyFromCents(amountUsdCents, 'USD')} USD
                  </p>
                )}
              </div>

              <p className="text-xs text-[var(--text-secondary)]">
                Paying with <strong>{GATEWAYS[gateway].label}</strong>. {GATEWAYS[gateway].hint}.
              </p>

              {gateway === 'mpesa' && (
                <div>
                  <label
                    htmlFor="donor-phone"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Safaricom M-Pesa phone number
                  </label>
                  <input
                    id="donor-phone"
                    type="tel"
                    required
                    value={donorPhone}
                    onChange={(e) => setDonorPhone(e.target.value)}
                    placeholder="e.g. 0712345678"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              )}

              {/* Optional supporter details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="donor-name"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Full name (leave blank to stay anonymous)
                  </label>
                  <input
                    id="donor-name"
                    type="text"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="Grace Wanjiku"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="donor-email"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Email address (optional)
                  </label>
                  <input
                    id="donor-email"
                    type="email"
                    value={donorEmail}
                    onChange={(e) => setDonorEmail(e.target.value)}
                    placeholder="grace@example.org"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !activeCampaign}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 px-4 py-3 text-sm font-semibold text-white transition-all cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{waitingFor ? 'Waiting for confirmation...' : `Contacting ${gatewayLabel(gateway)}...`}</span>
                  </>
                ) : (
                  <span>
                    Give {CURRENCIES[currency].symbol}
                    {parsedAmount > 0 ? parsedAmount.toLocaleString() : '0'} with {gatewayLabel(gateway)}
                  </span>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
