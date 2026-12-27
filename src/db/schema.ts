import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  role: text('role').notNull().default('viewer'), // 'admin' | 'manager' | 'viewer'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminAccounts = pgTable('admin_accounts', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('manager'), // 'system' | 'admin' | 'manager'
  isActive: boolean('is_active').notNull().default(true),
  createdById: integer('created_by_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminSessions = pgTable('admin_sessions', {
  id: serial('id').primaryKey(),
  accountId: integer('account_id')
    .references(() => adminAccounts.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campaigns = pgTable('campaigns', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  location: text('location').notNull(),
  summary: text('summary').notNull(),
  description: text('description').notNull(),
  imageUrl: text('image_url').notNull(),
  goalUsdCents: integer('goal_usd_cents').notNull(),
  raisedUsdCents: integer('raised_usd_cents').notNull().default(0),
  donorCount: integer('donor_count').notNull().default(0),
  impactUnitLabel: text('impact_unit_label').notNull(),
  impactUnitCostUsdCents: integer('impact_unit_cost_usd_cents').notNull(),
  status: text('status').notNull().default('active'), // 'active' | 'funded' | 'paused'
  featured: boolean('featured').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const donations = pgTable('donations', {
  id: serial('id').primaryKey(),
  campaignId: integer('campaign_id')
    .references(() => campaigns.id, { onDelete: 'cascade' })
    .notNull(),
  donorName: text('donor_name').notNull(),
  donorEmail: text('donor_email').notNull(),
  donorPhone: text('donor_phone'),
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  note: text('note'),
  amountOriginalCents: integer('amount_original_cents').notNull(),
  currency: text('currency').notNull().default('USD'), // 'USD' | 'EUR' | 'GBP' | 'KES'
  exchangeRateToUsd: text('exchange_rate_to_usd').notNull(),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  gateway: text('gateway').notNull(), // 'paypal' | 'google_pay' | 'mpesa'
  gatewayReference: text('gateway_reference').notNull(),
  gatewayMode: text('gateway_mode').notNull().default('sandbox'), // 'live' | 'sandbox'
  frequency: text('frequency').notNull().default('one_time'), // 'one_time' | 'monthly' | 'quarterly' | 'annually'
  status: text('status').notNull().default('completed'), // 'completed' | 'pending' | 'failed'
  receiptNumber: text('receipt_number').notNull().unique(),
  taxYear: integer('tax_year').notNull(),
  taxDeductible: boolean('tax_deductible').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const recurringSubscriptions = pgTable('recurring_subscriptions', {
  id: serial('id').primaryKey(),
  campaignId: integer('campaign_id')
    .references(() => campaigns.id, { onDelete: 'cascade' })
    .notNull(),
  donorName: text('donor_name').notNull(),
  donorEmail: text('donor_email').notNull(),
  manageTokenHash: text('manage_token_hash').notNull(),
  amountOriginalCents: integer('amount_original_cents').notNull(),
  currency: text('currency').notNull().default('USD'),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  gateway: text('gateway').notNull(),
  frequency: text('frequency').notNull(), // 'monthly' | 'quarterly' | 'annually'
  status: text('status').notNull().default('active'), // 'active' | 'paused' | 'cancelled'
  nextChargeDate: timestamp('next_charge_date').notNull(),
  totalContributedUsdCents: integer('total_contributed_usd_cents').notNull().default(0),
  cyclesCompleted: integer('cycles_completed').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const campaignUpdates = pgTable('campaign_updates', {
  id: serial('id').primaryKey(),
  campaignId: integer('campaign_id')
    .references(() => campaigns.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  amountDisbursedUsdCents: integer('amount_disbursed_usd_cents').notNull().default(0),
  milestoneDate: text('milestone_date').notNull(), // YYYY-MM-DD
  authorEmail: text('author_email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailReceipts = pgTable('email_receipts', {
  id: serial('id').primaryKey(),
  donationId: integer('donation_id')
    .references(() => donations.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  receiptNumber: text('receipt_number').notNull().unique(),
  recipientEmail: text('recipient_email').notNull(),
  subject: text('subject').notNull(),
  deliveryStatus: text('delivery_status').notNull(), // 'sent' | 'logged_no_smtp' | 'failed'
  taxJurisdiction: text('tax_jurisdiction').notNull().default('501(c)(3) & PBO Eligible'),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
});

export const fundAllocations = pgTable('fund_allocations', {
  id: serial('id').primaryKey(),
  campaignId: integer('campaign_id')
    .references(() => campaigns.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(), // 'Direct Program Aid' | 'Equipment & Materials' | 'Local Workforce' | 'Field Logistics' | 'Independent Audit'
  description: text('description').notNull(),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  vendor: text('vendor').notNull(),
  referenceCode: text('reference_code').notNull(),
  disbursedAt: text('disbursed_at').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campaignsRelations = relations(campaigns, ({ many }) => ({
  donations: many(donations),
  updates: many(campaignUpdates),
  allocations: many(fundAllocations),
  recurringSubscriptions: many(recurringSubscriptions),
}));

export const donationsRelations = relations(donations, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [donations.campaignId],
    references: [campaigns.id],
  }),
  emailReceipt: one(emailReceipts, {
    fields: [donations.id],
    references: [emailReceipts.donationId],
  }),
}));

export const campaignUpdatesRelations = relations(campaignUpdates, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [campaignUpdates.campaignId],
    references: [campaigns.id],
  }),
}));

export const fundAllocationsRelations = relations(fundAllocations, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [fundAllocations.campaignId],
    references: [campaigns.id],
  }),
}));

export const recurringSubscriptionsRelations = relations(recurringSubscriptions, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [recurringSubscriptions.campaignId],
    references: [campaigns.id],
  }),
}));
