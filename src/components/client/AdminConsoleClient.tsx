'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Loader2, LogOut, Shield, Trash2, UserPlus } from 'lucide-react';
import {
  adminSignInAction,
  adminSignOutAction,
  createAdminAccountAction,
  listTeamMembersAction,
  updateAdminAccountAction,
} from '@/actions/auth.ts';
import {
  addCampaignUpdateAction,
  addFundAllocationAction,
  createCampaignAction,
  deleteCampaignAction,
  updateCampaignStatusAction,
} from '@/actions/campaigns.ts';
import {
  adminToggleRecurringStatusAction,
  exportDonationsCsvAction,
  listAllRecurringAdminAction,
} from '@/actions/donations.ts';
import { formatMoneyFromCents } from '@/lib/currency.ts';
import {
  gatewayLabel,
  type CampaignDTO,
  type CampaignStatus,
  type RecurringPlanDTO,
  type RecurringStatus,
  type TeamMemberDTO,
  type TransparencyOverviewDTO,
  type UserRole,
} from '@/lib/types.ts';

type AdminTab = 'campaigns' | 'updates' | 'allocations' | 'recurring' | 'accounts';

interface SessionState {
  token: string;
  user: {
    id: number;
    email: string;
    displayName: string;
    role: UserRole;
  };
}

export function AdminConsoleClient({
  initialCampaigns,
  initialOverview,
}: {
  initialCampaigns: CampaignDTO[];
  initialOverview: TransparencyOverviewDTO;
}) {
  const router = useRouter();
  // Session token is held strictly in React memory (never persisted in localStorage or sessionStorage)
  const [session, setSession] = useState<SessionState | null>(null);

  // Standard email/password sign-in form (no social login, no self-registration, no web bootstrap)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('campaigns');
  const [campaigns, setCampaigns] = useState<CampaignDTO[]>(initialCampaigns);
  const [recurringPlans, setRecurringPlans] = useState<RecurringPlanDTO[]>([]);
  const [accounts, setAccounts] = useState<TeamMemberDTO[]>([]);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Manual admin creation form (system role only)
  const [acctEmail, setAcctEmail] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctPassword, setAcctPassword] = useState('');
  const [acctRole, setAcctRole] = useState<'admin' | 'manager'>('admin');
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  // Campaign creation form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<
    | 'Grassroots Outreach'
    | 'Water & Drainage'
    | 'Healthcare'
    | 'Jobs & Enterprise'
    | 'Safety & Education'
  >('Grassroots Outreach');
  const [newLocation, setNewLocation] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newGoalUsd, setNewGoalUsd] = useState('50000');
  const [newImpactLabel, setNewImpactLabel] = useState('person supported');
  const [newImpactCost, setNewImpactCost] = useState('20');

  // Field update form state
  const [updCampaignId, setUpdCampaignId] = useState<number>(initialCampaigns[0]?.id ?? 0);
  const [updTitle, setUpdTitle] = useState('');
  const [updBody, setUpdBody] = useState('');
  const [updDisbursed, setUpdDisbursed] = useState('0');
  const [updDate, setUpdDate] = useState(new Date().toISOString().slice(0, 10));

  // Fund allocation form state
  const [allocCampaignId, setAllocCampaignId] = useState<number>(initialCampaigns[0]?.id ?? 0);
  const [allocCategory, setAllocCategory] = useState<
    | 'Grassroots Outreach'
    | 'Civic Printing & Media'
    | 'Venue & Logistics'
    | 'Community Assessments'
    | 'Independent Audit'
  >('Grassroots Outreach');
  const [allocVendor, setAllocVendor] = useState('');
  const [allocRef, setAllocRef] = useState('');
  const [allocDesc, setAllocDesc] = useState('');
  const [allocAmount, setAllocAmount] = useState('');
  const [allocDate, setAllocDate] = useState(new Date().toISOString().slice(0, 10));

  async function loadProtectedData(token: string, role: UserRole) {
    const recRes = await listAllRecurringAdminAction(token);
    if (recRes.ok && recRes.data) setRecurringPlans(recRes.data);
    if (role === 'system') {
      const teamRes = await listTeamMembersAction(token);
      if (teamRes.ok && teamRes.data) setAccounts(teamRes.data);
    }
  }

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await adminSignInAction({
        email: loginEmail,
        password: loginPassword,
      });
      if (!res.ok || !res.data) {
        setAuthError(res.error || 'Invalid email or password.');
        return;
      }
      setSession({ token: res.data.sessionToken, user: res.data.user });
      setLoginPassword('');
      setTab(res.data.user.role === 'system' ? 'accounts' : 'campaigns');
      await loadProtectedData(res.data.sessionToken, res.data.user.role);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    if (session) {
      await adminSignOutAction(session.token);
    }
    setSession(null);
    setRecurringPlans([]);
    setAccounts([]);
    setBanner(null);
  }

  async function handleCreateAccount(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBanner(null);
    setBusy(true);
    try {
      const res = await createAdminAccountAction(session.token, {
        email: acctEmail,
        displayName: acctName,
        password: acctPassword,
        role: acctRole,
      });
      if (!res.ok || !res.data) {
        setBanner({ type: 'err', text: res.error || 'Could not create account.' });
        return;
      }
      setAccounts((prev) => [...prev, res.data!]);
      setAcctEmail('');
      setAcctName('');
      setAcctPassword('');
      setBanner({
        type: 'ok',
        text: `Provisioned ${res.data.role} account for ${res.data.email}.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateAccount(
    accountId: number,
    patch: { role?: 'admin' | 'manager'; isActive?: boolean; newPassword?: string },
  ) {
    if (!session) return;
    setBanner(null);
    try {
      const res = await updateAdminAccountAction(session.token, {
        accountId,
        ...patch,
      });
      if (!res.ok || !res.data) {
        setBanner({ type: 'err', text: res.error || 'Could not update account.' });
        return;
      }
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? res.data! : a)));
      setResetTargetId(null);
      setResetPasswordValue('');
      setBanner({ type: 'ok', text: `Updated account ${res.data.email}.` });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  }

  async function handleCreateCampaign(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBanner(null);
    setBusy(true);
    try {
      const res = await createCampaignAction(session.token, {
        title: newTitle,
        category: newCategory,
        location: newLocation,
        summary: newSummary,
        description: newDescription,
        goalUsd: Number(newGoalUsd),
        impactUnitLabel: newImpactLabel,
        impactUnitCostUsd: Number(newImpactCost),
      });
      if (!res.ok || !res.data) {
        setBanner({ type: 'err', text: res.error || 'Failed to create campaign.' });
        return;
      }
      setCampaigns((prev) => [res.data!, ...prev]);
      setNewTitle('');
      setNewLocation('');
      setNewSummary('');
      setNewDescription('');
      setBanner({ type: 'ok', text: `Campaign "${res.data.title}" published.` });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(campaignId: number, status: CampaignStatus) {
    if (!session) return;
    setBanner(null);
    const res = await updateCampaignStatusAction(session.token, { campaignId, status });
    if (!res.ok || !res.data) {
      setBanner({ type: 'err', text: res.error || 'Could not update status.' });
      return;
    }
    setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? res.data! : c)));
    setBanner({ type: 'ok', text: `Status updated to ${status}.` });
    router.refresh();
  }

  async function handleDeleteCampaign(campaignId: number) {
    if (!session) return;
    setBanner(null);
    const res = await deleteCampaignAction(session.token, campaignId);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error || 'Could not delete campaign.' });
      return;
    }
    setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
    setBanner({ type: 'ok', text: 'Campaign removed.' });
    router.refresh();
  }

  async function handlePostUpdate(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBanner(null);
    setBusy(true);
    try {
      const res = await addCampaignUpdateAction(session.token, {
        campaignId: updCampaignId,
        title: updTitle,
        body: updBody,
        amountDisbursedUsd: Number(updDisbursed) || 0,
        milestoneDate: updDate,
      });
      if (!res.ok) {
        setBanner({ type: 'err', text: res.error || 'Could not publish update.' });
        return;
      }
      setUpdTitle('');
      setUpdBody('');
      setUpdDisbursed('0');
      setBanner({ type: 'ok', text: 'Field milestone update published.' });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAllocation(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBanner(null);
    setBusy(true);
    try {
      const res = await addFundAllocationAction(session.token, {
        campaignId: allocCampaignId,
        category: allocCategory,
        vendor: allocVendor,
        referenceCode: allocRef,
        description: allocDesc,
        amountUsd: Number(allocAmount),
        disbursedAt: allocDate,
      });
      if (!res.ok) {
        setBanner({ type: 'err', text: res.error || 'Could not log disbursement.' });
        return;
      }
      setAllocVendor('');
      setAllocRef('');
      setAllocDesc('');
      setAllocAmount('');
      setBanner({ type: 'ok', text: 'Fund allocation recorded on public ledger.' });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRecurring(planId: number, nextStatus: RecurringStatus) {
    if (!session) return;
    setBanner(null);
    const res = await adminToggleRecurringStatusAction(session.token, planId, nextStatus);
    if (!res.ok || !res.data) {
      setBanner({ type: 'err', text: res.error || 'Could not update recurring plan.' });
      return;
    }
    setRecurringPlans((prev) =>
      prev.map((p) => (p.id === planId ? { ...p, status: res.data!.status } : p)),
    );
    setBanner({ type: 'ok', text: `Recurring pledge marked ${nextStatus}.` });
  }

  async function handleExportFullReport() {
    if (!session) return;
    setBanner(null);
    const res = await exportDonationsCsvAction(session.token);
    if (!res.ok || !res.data) {
      setBanner({ type: 'err', text: res.error || 'Export failed.' });
      return;
    }
    const blob = new Blob([res.data.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.data.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBanner({ type: 'ok', text: 'Downloaded full financial CSV report.' });
  }

  // Strictly credential-only sign-in (NO social login, NO self-registration, NO web system setup)
  if (!session) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-8">
        <div className="text-center">
          <Shield className="mx-auto h-8 w-8 text-[var(--accent-text)] stroke-[1.5]" />
          <h2 className="mt-4 font-display text-2xl font-medium text-[var(--text-primary)]">
            Staff sign in
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Sign in with credentials issued by the deployment system account. Self-registration
            and social sign-in are disabled.
          </p>
        </div>

        <form onSubmit={handleSignIn} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Email address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="name@organization.org"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {authError && (
            <p className="text-xs text-red-700 dark:text-red-300">{authError}</p>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-5 py-3 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Sign in</span>
          </button>
        </form>
      </div>
    );
  }

  const isSystem = session.user.role === 'system';
  const canDeleteCampaign = session.user.role === 'system' || session.user.role === 'admin';

  return (
    <div className="space-y-6">
      {/* Session bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5">
        <div>
          <p className="text-xs text-[var(--text-muted)]">
            {session.user.displayName} ({session.user.email}) · Role: {session.user.role}
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
            Total raised: {formatMoneyFromCents(initialOverview.totalRaisedUsdCents, 'USD')}
            <span aria-hidden="true" className="mx-2 text-[var(--text-muted)]">·</span>
            Disbursed: {formatMoneyFromCents(initialOverview.totalDisbursedUsdCents, 'USD')}
            <span aria-hidden="true" className="mx-2 text-[var(--text-muted)]">·</span>
            MRR: {formatMoneyFromCents(initialOverview.recurringMonthlyUsdCents, 'USD')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportFullReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Full donor CSV</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1">
        {(
          [
            ...(isSystem ? [{ id: 'accounts', label: 'Admin accounts' }] : []),
            { id: 'campaigns', label: 'Campaigns' },
            { id: 'updates', label: 'Field updates' },
            { id: 'allocations', label: 'Fund allocations' },
            { id: 'recurring', label: 'Recurring pledges' },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setBanner(null);
            }}
            className={`rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            banner.type === 'ok'
              ? 'border-[var(--border-hairline)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
              : 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* System-only Tab: Manual Admin & Manager Provisioning */}
      {tab === 'accounts' && isSystem && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleCreateAccount}
            className="lg:col-span-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[var(--accent-text)]" />
              <h3 className="font-display text-lg font-medium text-[var(--text-primary)]">
                Provision staff account
              </h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Only the deployment-seeded system account can manually create or modify
              administrator and manager accounts.
            </p>
            <input
              type="text"
              required
              placeholder="Full name"
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
            <input
              type="email"
              required
              placeholder="Email address"
              value={acctEmail}
              onChange={(e) => setAcctEmail(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
            <input
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              placeholder="Initial password (min. 10 chars)"
              value={acctPassword}
              onChange={(e) => setAcctPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
            <select
              value={acctRole}
              onChange={(e) => setAcctRole(e.target.value as 'admin' | 'manager')}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="admin">Admin (campaigns, ledger &amp; deletes)</option>
              <option value="manager">Manager (campaigns, updates &amp; ledger)</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Creating...' : 'Create account'}
            </button>
          </form>

          <div className="lg:col-span-3 space-y-3">
            {accounts.map((acct) => (
              <div
                key={acct.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)]">
                      {acct.displayName}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {acct.email} · {acct.role === 'system' ? 'System (seeder)' : acct.role} ·{' '}
                      {acct.isActive ? 'Active' : 'Disabled'}
                    </p>
                  </div>

                  {acct.role !== 'system' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={acct.role}
                        onChange={(e) =>
                          handleUpdateAccount(acct.id, {
                            role: e.target.value as 'admin' | 'manager',
                          })
                        }
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateAccount(acct.id, { isActive: !acct.isActive })
                        }
                        className="rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {acct.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setResetTargetId(resetTargetId === acct.id ? null : acct.id)
                        }
                        className="rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        Reset password
                      </button>
                    </div>
                  )}
                </div>

                {resetTargetId === acct.id && (
                  <div className="flex flex-col sm:flex-row gap-2 border-t border-[var(--border-hairline)] pt-3">
                    <input
                      type="password"
                      minLength={10}
                      placeholder="New password (min. 10 chars)"
                      value={resetPasswordValue}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                      className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateAccount(acct.id, { newPassword: resetPasswordValue })
                      }
                      className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      Save password
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Campaigns */}
      {tab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleCreateCampaign}
            className="lg:col-span-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 space-y-3.5"
          >
            <h3 className="font-display text-lg font-medium text-[var(--text-primary)]">
              Launch a new campaign
            </h3>
            <input
              type="text"
              required
              placeholder="Campaign title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as typeof newCategory)}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option>Grassroots Outreach</option>
                <option>Water &amp; Drainage</option>
                <option>Healthcare</option>
                <option>Jobs &amp; Enterprise</option>
                <option>Safety &amp; Education</option>
              </select>
              <input
                type="text"
                required
                placeholder="Zone (e.g. Area 1, Mathare North)"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
            <input
              type="text"
              required
              placeholder="One-line campaign summary"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
            <textarea
              required
              rows={3}
              placeholder="Full campaign scope and accountability details"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Goal (USD)</label>
                <input
                  type="number"
                  required
                  min={100}
                  value={newGoalUsd}
                  onChange={(e) => setNewGoalUsd(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Unit cost ($)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={newImpactCost}
                  onChange={(e) => setNewImpactCost(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Unit label</label>
                <input
                  type="text"
                  required
                  value={newImpactLabel}
                  onChange={(e) => setNewImpactLabel(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Publishing...' : 'Publish campaign'}
            </button>
          </form>

          <div className="lg:col-span-3 space-y-3">
            {campaigns.map((c) => (
              <div
                key={c.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-4"
              >
                <div className="min-w-0">
                  <Link
                    href={`/campaigns/${c.slug}`}
                    className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                  >
                    {c.title}
                  </Link>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                    {c.category} · {formatMoneyFromCents(c.raisedUsdCents, 'USD')} of{' '}
                    {formatMoneyFromCents(c.goalUsdCents, 'USD')} · {c.donorCount} donors
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${c.title}`}
                    value={c.status}
                    onChange={(e) => handleStatusChange(c.id, e.target.value as CampaignStatus)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="active">Active</option>
                    <option value="funded">Funded</option>
                    <option value="paused">Paused</option>
                  </select>
                  {canDeleteCampaign && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCampaign(c.id)}
                      aria-label={`Delete ${c.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-red-600 hover:border-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Field Updates */}
      {tab === 'updates' && (
        <form
          onSubmit={handlePostUpdate}
          className="max-w-2xl rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-medium text-[var(--text-primary)]">
            Publish a verified field milestone
          </h3>
          <select
            value={updCampaignId}
            onChange={(e) => setUpdCampaignId(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
          >
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Milestone headline"
            value={updTitle}
            onChange={(e) => setUpdTitle(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
          />
          <textarea
            required
            rows={4}
            placeholder="Document progress, beneficiary reach, and site observations..."
            value={updBody}
            onChange={(e) => setUpdBody(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Amount disbursed (USD)
              </label>
              <input
                type="number"
                min={0}
                value={updDisbursed}
                onChange={(e) => setUpdDisbursed(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Milestone date</label>
              <input
                type="date"
                required
                value={updDate}
                onChange={(e) => setUpdDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            Publish milestone
          </button>
        </form>
      )}

      {/* Tab: Fund Allocations */}
      {tab === 'allocations' && (
        <form
          onSubmit={handleAddAllocation}
          className="max-w-2xl rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-medium text-[var(--text-primary)]">
            Log an audited vendor disbursement
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={allocCampaignId}
              onChange={(e) => setAllocCampaignId(Number(e.target.value))}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
            >
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              value={allocCategory}
              onChange={(e) => setAllocCategory(e.target.value as typeof allocCategory)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
            >
              <option>Grassroots Outreach</option>
              <option>Civic Printing &amp; Media</option>
              <option>Venue &amp; Logistics</option>
              <option>Community Assessments</option>
              <option>Independent Audit</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Vendor or recipient organization"
              value={allocVendor}
              onChange={(e) => setAllocVendor(e.target.value)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
            />
            <input
              type="text"
              required
              placeholder="Invoice reference (e.g. INV-2026-4501)"
              value={allocRef}
              onChange={(e) => setAllocRef(e.target.value)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-sm text-[var(--text-primary)]"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Brief description of goods or services delivered"
            value={allocDesc}
            onChange={(e) => setAllocDesc(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              min={1}
              step="0.01"
              placeholder="Amount (USD)"
              value={allocAmount}
              onChange={(e) => setAllocAmount(e.target.value)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-sm text-[var(--text-primary)]"
            />
            <input
              type="date"
              required
              value={allocDate}
              onChange={(e) => setAllocDate(e.target.value)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            Record disbursement
          </button>
        </form>
      )}

      {/* Tab: Recurring Pledges */}
      {tab === 'recurring' && (
        <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 text-xs text-[var(--text-muted)]">
                <th className="px-4 py-3 font-medium">Donor</th>
                <th className="px-4 py-3 font-medium">Campaign</th>
                <th className="px-4 py-3 font-medium">Gateway</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {recurringPlans.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[var(--text-primary)]">{p.donorName}</p>
                    <p className="text-xs text-[var(--text-muted)]">{p.donorEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)] max-w-[180px] truncate">
                    {p.campaignTitle}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                    {gatewayLabel(p.gateway)} · {p.frequency}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)] tabular-nums">
                    {formatMoneyFromCents(p.amountOriginalCents, p.currency)}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-primary)] capitalize">
                    {p.status}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        handleToggleRecurring(p.id, e.target.value as RecurringStatus)
                      }
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    >
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
