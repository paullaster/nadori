import type { CurrencyCode } from './currency.ts';

export type PaymentGateway = 'paypal' | 'google_pay' | 'mpesa';
export type DonationFrequency = 'one_time' | 'monthly' | 'quarterly' | 'annually';
export type RecurringFrequency = 'monthly' | 'quarterly' | 'annually';
export type CampaignStatus = 'active' | 'funded' | 'paused';
export type RecurringStatus = 'active' | 'paused' | 'cancelled';
export type UserRole = 'system' | 'admin' | 'manager' | 'viewer';

export interface CampaignDTO {
  id: number;
  slug: string;
  title: string;
  category: string;
  location: string;
  summary: string;
  description: string;
  imageUrl: string;
  goalUsdCents: number;
  raisedUsdCents: number;
  donorCount: number;
  impactUnitLabel: string;
  impactUnitCostUsdCents: number;
  status: CampaignStatus;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DonationPublicDTO {
  id: number;
  campaignId: number;
  campaignTitle: string;
  campaignSlug: string;
  donorName: string;
  isAnonymous: boolean;
  note: string | null;
  amountOriginalCents: number;
  currency: CurrencyCode;
  amountUsdCents: number;
  gateway: PaymentGateway;
  gatewayMode: 'live' | 'sandbox';
  frequency: DonationFrequency;
  receiptNumber: string;
  createdAt: string;
}

export interface DonationReceiptDTO {
  id: number;
  receiptNumber: string;
  campaignTitle: string;
  campaignSlug: string;
  campaignLocation: string;
  donorName: string;
  donorEmail: string;
  donorPhone: string | null;
  isAnonymous: boolean;
  amountOriginalCents: number;
  currency: CurrencyCode;
  exchangeRateToUsd: string;
  amountUsdCents: number;
  gateway: PaymentGateway;
  gatewayReference: string;
  gatewayMode: 'live' | 'sandbox';
  frequency: DonationFrequency;
  taxYear: number;
  taxDeductible: boolean;
  deliveryStatus: string;
  taxJurisdiction: string;
  createdAt: string;
  manageToken?: string;
}

export interface CampaignUpdateDTO {
  id: number;
  campaignId: number;
  title: string;
  body: string;
  amountDisbursedUsdCents: number;
  milestoneDate: string;
  authorEmail: string;
  createdAt: string;
}

export interface FundAllocationDTO {
  id: number;
  campaignId: number;
  campaignTitle: string;
  category: string;
  description: string;
  amountUsdCents: number;
  vendor: string;
  referenceCode: string;
  disbursedAt: string;
}

export interface RecurringPlanDTO {
  id: number;
  campaignId: number;
  campaignTitle: string;
  campaignSlug: string;
  donorName: string;
  donorEmail: string;
  amountOriginalCents: number;
  currency: CurrencyCode;
  amountUsdCents: number;
  gateway: PaymentGateway;
  frequency: RecurringFrequency;
  status: RecurringStatus;
  nextChargeDate: string;
  totalContributedUsdCents: number;
  cyclesCompleted: number;
}

export interface GatewayBreakdownItem {
  gateway: PaymentGateway;
  label: string;
  totalUsdCents: number;
  count: number;
}

export interface CurrencyBreakdownItem {
  currency: CurrencyCode;
  totalUsdCents: number;
  count: number;
}

export interface CategoryAllocationItem {
  category: string;
  totalUsdCents: number;
  percentage: number;
}

export interface MonthlyVelocityItem {
  month: string;
  amountUsd: number;
  donationsCount: number;
}

export interface TransparencyOverviewDTO {
  totalRaisedUsdCents: number;
  totalDisbursedUsdCents: number;
  totalGoalUsdCents: number;
  totalDonors: number;
  activeCampaignsCount: number;
  fundedCampaignsCount: number;
  recurringMonthlyUsdCents: number;
  activeRecurringCount: number;
  programEfficiencyPct: number;
  gatewayBreakdown: GatewayBreakdownItem[];
  currencyBreakdown: CurrencyBreakdownItem[];
  categoryAllocations: CategoryAllocationItem[];
  monthlyVelocity: MonthlyVelocityItem[];
  recentDonations: DonationPublicDTO[];
  allocations: FundAllocationDTO[];
  gatewayModes: {
    paypal: 'live' | 'sandbox';
    google_pay: 'live' | 'sandbox';
    mpesa: 'live' | 'sandbox';
    smtp: 'configured' | 'receipt_archive';
  };
}

export interface TeamMemberDTO {
  id: number;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface ActionResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function gatewayLabel(gateway: PaymentGateway): string {
  switch (gateway) {
    case 'paypal':
      return 'PayPal';
    case 'google_pay':
      return 'Google Pay';
    case 'mpesa':
      return 'Safaricom M-Pesa';
    default:
      return gateway;
  }
}
