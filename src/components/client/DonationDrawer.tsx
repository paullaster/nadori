'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, Loader2, ShieldCheck, X } from 'lucide-react';
import { processDonationAction } from '@/actions/donations.ts';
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
  type DonationFrequency,
  type DonationReceiptDTO,
  type PaymentGateway,
} from '@/lib/types.ts';

const FREQUENCIES: { value: DonationFrequency; label: string }[] = [
  { value: 'one_time', label: 'One-time' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'annually', label: 'Annual' },
];

const GATEWAYS: { value: PaymentGateway; label: string; hint: string }[] = [
  { value: 'paypal', label: 'PayPal', hint: 'Card or PayPal balance' },
  { value: 'google_pay', label: 'Google Pay', hint: 'Express wallet checkout' },
  { value: 'mpesa', label: 'M-Pesa', hint: 'Safaricom STK Push' },
];

export function DonationDrawer({
  open,
  onClose,
  campaigns,
  initialCampaignId,
}: {
  open: boolean;
  onClose: () => void;
  campaigns: CampaignDTO[];
  initialCampaignId?: number;
}) {
  const router = useRouter();
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [amountMajor, setAmountMajor] = useState<string>('50');
  const [frequency, setFrequency] = useState<DonationFrequency>('one_time');
  const [gateway, setGateway] = useState<PaymentGateway>('paypal');
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donorPhone, setDonorPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DonationReceiptDTO | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setReceipt(null);
      setCopiedToken(false);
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
    const defaultPreset = CURRENCIES[next].presets[1] ?? CURRENCIES[next].presets[0];
    setAmountMajor(String(defaultPreset));
    if (next === 'KES') setGateway('mpesa');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeCampaign) return;
    setError(null);
    setSubmitting(true);

    try {
      const result = await processDonationAction({
        campaignId: activeCampaign.id,
        donorName: donorName.trim() || undefined,
        donorEmail: donorEmail.trim() || undefined,
        donorPhone: gateway === 'mpesa' ? donorPhone : undefined,
        amountMajor: parsedAmount,
        currency,
        gateway,
        frequency,
        googlePayToken:
          gateway === 'google_pay' ? `gpay_web_${Date.now()}_${parsedAmount}` : undefined,
      });

      if (!result.ok || !result.data) {
        setError(result.error || 'Payment could not be completed.');
        return;
      }

      setReceipt(result.data);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyToken(token: string) {
    navigator.clipboard?.writeText(token).then(() => {
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    });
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
              No account required · Fast, secure checkout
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
                  has been processed via {gatewayLabel(receipt.gateway)}.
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
                {receipt.donorEmail && (
                  <div className="flex items-center justify-between px-4 py-3">
                    <dt className="text-[var(--text-muted)]">Email Receipt</dt>
                    <dd className="text-[var(--text-primary)] text-right">
                      {receipt.deliveryStatus === 'sent'
                        ? `Sent to ${receipt.donorEmail}`
                        : `Archived for ${receipt.donorEmail}`}
                    </dd>
                  </div>
                )}
              </dl>

              {receipt.manageToken && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-4">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Your Recurring Pledge Management Token
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Save this token to pause, resume, or cancel your {receipt.frequency} pledge
                    anytime on the Recurring page without creating an account.
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2">
                    <code className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                      {receipt.manageToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyToken(receipt.manageToken!)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--accent-text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedToken ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  href={`/receipts/${receipt.receiptNumber}`}
                  onClick={onClose}
                  className="flex-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-4 py-2.5 text-sm font-medium text-white transition-colors"
                >
                  View &amp; print official receipt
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

              {/* Frequency & Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Giving cadence
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1">
                    {FREQUENCIES.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        onClick={() => setFrequency(f.value)}
                        className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          frequency === f.value
                            ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Currency
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1">
                    {CURRENCY_LIST.map((code) => (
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
                    step="any"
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

              {/* Payment gateway */}
              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Payment method
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {GATEWAYS.map((gw) => {
                    const active = gateway === gw.value;
                    return (
                      <button
                        key={gw.value}
                        type="button"
                        onClick={() => setGateway(gw.value)}
                        className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {gw.label}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-tight">
                          {gw.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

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
                    placeholder="e.g. 254712345678"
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
                    Full name (optional)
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
                    <span>Processing via {gatewayLabel(gateway)}...</span>
                  </>
                ) : (
                  <span>
                    Give {CURRENCIES[currency].symbol}
                    {parsedAmount > 0 ? parsedAmount.toLocaleString() : '0'}{' '}
                    {frequency !== 'one_time' ? `${frequency} ` : ''}with {gatewayLabel(gateway)}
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
