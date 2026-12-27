'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, RefreshCw } from 'lucide-react';
import {
  exportAllocationsCsvAction,
  refreshTransparencyAction,
} from '@/actions/analytics.ts';
import { exportDonationsCsvAction } from '@/actions/donations.ts';
import { formatUsdInCurrency } from '@/lib/currency.ts';
import type { TransparencyOverviewDTO } from '@/lib/types.ts';
import { usePreferences } from './PreferencesProvider.tsx';

const GW_COLORS = ['#14532D', '#2D6A4F', '#52B788'];
const CAT_COLORS = ['#14532D', '#2D6A4F', '#40916C', '#52B788', '#74C69D'];

function triggerCsvDownload(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function TransparencyChartsClient({
  initialOverview,
  token,
}: {
  initialOverview: TransparencyOverviewDTO;
  token: string;
}) {
  const { currency } = usePreferences();
  const [overview, setOverview] = useState(initialOverview);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleRefresh() {
    setRefreshing(true);
    setMessage(null);
    try {
      const res = await refreshTransparencyAction(token);
      if (res.ok && res.data) {
        setOverview(res.data);
        setMessage('Figures updated.');
      } else {
        setMessage(res.error || 'Could not refresh ledger.');
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleExportDonations() {
    setExporting('donations');
    setMessage(null);
    try {
      const res = await exportDonationsCsvAction(token);
      if (res.ok && res.data) {
        triggerCsvDownload(res.data.filename, res.data.csv);
      } else {
        setMessage(res.error || 'Unable to export donations report.');
      }
    } finally {
      setExporting(null);
    }
  }

  async function handleExportAllocations() {
    setExporting('allocations');
    setMessage(null);
    try {
      const res = await exportAllocationsCsvAction(token);
      if (res.ok && res.data) {
        triggerCsvDownload(res.data.filename, res.data.csv);
      } else {
        setMessage(res.error || 'Unable to export allocations report.');
      }
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--text-primary)]">
            Real-time financial analytics
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Direct donation inflows, payment gateway breakdown, and recorded spending categories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportDonations}
            disabled={exporting === 'donations'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Contributions CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportAllocations}
            disabled={exporting === 'allocations'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Expenses CSV</span>
          </button>
        </div>
      </div>

      {message && (
        <p className="text-xs text-[var(--accent-text)]">{message}</p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly inflow velocity */}
        <div className="lg:col-span-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Monthly contribution velocity (USD)
            </h3>
            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {overview.monthlyVelocity.length} months tracked
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.monthlyVelocity} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--border-hairline)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="amountUsd" name="Contributions (USD)" fill="var(--accent-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gateway breakdown */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            Contributions by payment rail
          </h3>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={overview.gatewayBreakdown}
                  dataKey="totalUsdCents"
                  nameKey="label"
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={2}
                >
                  {overview.gatewayBreakdown.map((entry, idx) => (
                    <Cell key={entry.gateway} fill={GW_COLORS[idx % GW_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) =>
                    formatUsdInCurrency(Number(value ?? 0), currency)
                  }
                  contentStyle={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 space-y-2 border-t border-[var(--border-hairline)] pt-3 text-xs">
            {overview.gatewayBreakdown.map((gw, idx) => (
              <div key={gw.gateway} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: GW_COLORS[idx % GW_COLORS.length] }}
                  />
                  <span>{gw.label}</span>
                  <span className="text-[var(--text-muted)]">({gw.count})</span>
                </div>
                <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatUsdInCurrency(gw.totalUsdCents, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category allocation bars */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 mb-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            How every disbursed dollar is allocated
          </h3>
          <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
            {overview.programEfficiencyPct}% grassroots field spend
          </span>
        </div>
        <div className="space-y-3">
          {overview.categoryAllocations.map((cat, idx) => (
            <div key={cat.category}>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="font-medium text-[var(--text-primary)]">{cat.category}</span>
                <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                  {formatUsdInCurrency(cat.totalUsdCents, currency)} · {cat.percentage}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full rounded-full transition-transform duration-500 origin-left"
                  style={{
                    backgroundColor: CAT_COLORS[idx % CAT_COLORS.length],
                    transform: `scaleX(${Math.min(1, cat.percentage / 100)})`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
