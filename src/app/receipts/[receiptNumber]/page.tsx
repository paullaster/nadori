import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { getReceiptByNumber } from '@/lib/data-queries.ts';
import { reconcileByReceipt } from '@/lib/payments.ts';
import { formatMoneyFromCents } from '@/lib/currency.ts';
import { gatewayLabel } from '@/lib/types.ts';
import { PrintReceiptButton } from '@/components/client/PrintReceiptButton.tsx';

export const dynamic = 'force-dynamic';

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ receiptNumber: string }>;
}) {
  const { receiptNumber } = await params;
  let receipt = await getReceiptByNumber(receiptNumber);
  if (!receipt) {
    const status = await reconcileByReceipt(receiptNumber);
    if (!status) notFound();
    receipt = status === 'completed' ? await getReceiptByNumber(receiptNumber) : null;
    if (!receipt) {
      return (
        <div className="mx-auto max-w-xl px-4 pt-16 text-center">
          <h1 className="font-display text-2xl font-medium text-[var(--text-primary)]">
            {status === 'failed' ? 'Payment not completed' : 'Payment not yet confirmed'}
          </h1>
          <p className="mt-3 text-sm text-[var(--text-secondary)]">
            {status === 'failed'
              ? 'This payment was cancelled or declined, so no receipt was issued.'
              : 'We have not received confirmation from the payment provider. Refresh this page in a few minutes before trying to pay again.'}
          </p>
          <Link href="/" className="mt-6 inline-block text-sm font-medium text-[var(--accent-text)] underline">
            Return home
          </Link>
        </div>
      );
    }
  }

  const dateFormatted = new Date(receipt.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
      <div className="no-print mb-6 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to home</span>
        </Link>
        <PrintReceiptButton />
      </div>

      <article className="print-only-sheet rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-8 sm:p-12">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
          <div>
            <p className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              Nelly Noels for Mathare North ward MCA
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Campaign Contribution Receipt
            </p>
          </div>
          <div className="sm:text-right">
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
              {receipt.receiptNumber}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">Issued {dateFormatted}</p>
          </div>
        </div>

        {receipt.gatewayMode === 'sandbox' && (
          <p className="mt-6 rounded-lg border border-amber-500 bg-amber-100 px-4 py-2 text-sm font-semibold text-black">
            TEST RECEIPT: no real money was contributed.
          </p>
        )}

        <div className="mt-6 flex items-center gap-2 text-sm font-medium text-[var(--accent-text)]">
          <ShieldCheck className="h-5 w-5" />
          <span>Verified contribution recorded for Nelly Noels for Mathare North ward MCA</span>
        </div>

        <dl className="mt-8 divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)] text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Donor Name</dt>
            <dd className="sm:col-span-2 font-medium text-[var(--text-primary)] sm:text-right">
              {receipt.donorName}
            </dd>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Designated Campaign</dt>
            <dd className="sm:col-span-2 text-[var(--text-primary)] sm:text-right">
              {receipt.campaignTitle} ({receipt.campaignLocation})
            </dd>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Contribution Amount</dt>
            <dd className="sm:col-span-2 font-mono font-semibold text-[var(--text-primary)] sm:text-right tabular-nums">
              {formatMoneyFromCents(receipt.amountOriginalCents, receipt.currency)}
              {receipt.currency !== 'USD' && (
                <span className="ml-2 font-normal text-[var(--text-muted)]">
                  (≈ {formatMoneyFromCents(receipt.amountUsdCents, 'USD')} USD)
                </span>
              )}
            </dd>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Payment Rail</dt>
            <dd className="sm:col-span-2 text-[var(--text-primary)] sm:text-right">
              {gatewayLabel(receipt.gateway)}
            </dd>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Transaction Reference</dt>
            <dd className="sm:col-span-2 font-mono text-[var(--text-primary)] sm:text-right">
              {receipt.gatewayReference}
            </dd>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Giving Cadence</dt>
            <dd className="sm:col-span-2 capitalize text-[var(--text-primary)] sm:text-right">
              {receipt.frequency.replace('_', ' ')}
            </dd>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 py-3.5 gap-1">
            <dt className="text-[var(--text-muted)]">Tax Year &amp; Status</dt>
            <dd className="sm:col-span-2 text-[var(--text-primary)] sm:text-right">
              {receipt.taxYear} · {receipt.taxJurisdiction}
            </dd>
          </div>
        </dl>

        <p className="mt-8 text-xs leading-relaxed text-[var(--text-muted)]">
          Official acknowledgment: This receipt records a voluntary contribution to the Mathare
          North Ward MCA campaign mobilization effort. No goods or services were provided in
          exchange. Political campaign contributions are generally not tax-deductible as charitable
          donations. Please retain this document for your {receipt.taxYear} records.
        </p>
      </article>
    </div>
  );
}
