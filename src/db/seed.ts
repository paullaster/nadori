import 'dotenv/config';
import { sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from './index.ts';
import {
  campaigns,
  donations,
  recurringSubscriptions,
  campaignUpdates,
  emailReceipts,
  fundAllocations,
} from './schema.ts';

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

const RECEIPT_CLASSIFICATION = 'Campaign Contribution Ledger Record';

const SEED_CAMPAIGNS = [
  {
    slug: 'door-to-door-civic-listening',
    title: 'Ward-Wide Listening & Area 1–4 Mobilization',
    category: 'Grassroots Outreach',
    location: 'Areas 1, 2, 3 & 4, Mathare North',
    summary:
      'Funding neighborhood barazas, household listening tours, and volunteer civic education across all four zones of Mathare North Ward.',
    description:
      'With 29,334 residents living across roughly 0.5 square kilometers (KNBS 2019 Census), effective representation in Mathare North begins by hearing directly from every lane, plot, and courtyard. This fund supports door-to-door listening walks, bilingual English and Kiswahili policy briefs, open-air town halls, and trained local volunteers across Areas 1, 2, 3, and 4—ensuring the ward charter reflects lived resident priorities before Budget Day and public participation forums.',
    imageUrl: '/images/mn_community_baraza_1797783782974.jpg',
    goalUsdCents: 3200000, // $32,000
    raisedUsdCents: 2485000, // $24,850
    donorCount: 214,
    impactUnitLabel: 'household baraza packet',
    impactUnitCostUsdCents: 800, // $8
    status: 'active',
    featured: true,
  },
  {
    slug: 'clean-water-drainage-blueprint',
    title: 'Clean Water, Sewer Repair & Flood-Resilience Plan',
    category: 'Water & Drainage',
    location: 'Mathare North Corridor',
    summary:
      'Commissioning technical ward mapping of clogged drains, broken sewer lines, water kiosk gaps, and flood hotspots along Nairobi River tributaries.',
    description:
      'Irregular piped water supply, sewage leaks, uncollected solid waste, and seasonal flooding remain among the most urgent daily pressures in Mathare North. Rather than broad promises, this initiative funds open-data engineering walk-throughs with local youth mappers and civil technicians to document exact drainage pinch-points, blocked culverts, and water-vending cost disparities—equipping our MCA office with costed bills of quantities for the Nairobi City County Ward Development Programme.',
    imageUrl: '/images/mn_water_drainage_1797783783060.jpg',
    goalUsdCents: 2400000, // $24,000
    raisedUsdCents: 1890000, // $18,900
    donorCount: 168,
    impactUnitLabel: 'drainage hazard point mapped',
    impactUnitCostUsdCents: 4500, // $45
    status: 'active',
    featured: true,
  },
  {
    slug: 'health-centre-maternal-care',
    title: 'Mathare North Health Centre & Maternal Care Drive',
    category: 'Healthcare',
    location: 'Mathare North Health Centre',
    summary:
      'Organizing maternal health roundtables, Community Health Promoter stipends, and public accountability tracking for the stalled medical block.',
    description:
      'Mathare North Health Centre serves thousands of families across Ruaraka Sub-County who rely on affordable outpatient, immunization, and maternal services. Completing and properly staffing the stalled new medical block is a top county priority. This campaign fund finances community health dialogues with nurses and mothers, printed public-service scorecards tracking medicine stockouts, and volunteer coordination with Community Health Promoters (CHPs) supporting households in Areas 1 through 4.',
    imageUrl: '/images/mn_health_centre_1797783781790.jpg',
    goalUsdCents: 1850000, // $18,500
    raisedUsdCents: 1420000, // $14,200
    donorCount: 132,
    impactUnitLabel: 'community health outreach visit',
    impactUnitCostUsdCents: 1800, // $18
    status: 'active',
    featured: false,
  },
  {
    slug: 'youth-jobs-market-enterprise',
    title: 'Youth Skills, Artisan Tools & Market Trader Forums',
    category: 'Jobs & Enterprise',
    location: 'Mathare North Market',
    summary:
      'Backing livelihoods clinics, boda boda and mama mboga cooperatives, and county procurement literacy workshops across Mathare North Market and Thika Road.',
    description:
      'Mathare North is powered by hardworking young people, small-scale produce traders, artisans, and transport operators along Mathare North Road, North Point Road, and Tumaini Road. This fund convenes practical economic forums helping informal businesses register as groups, prepare county tender applications, address punitive harassment or stall fees, and build a transparent Ward Youth Skills & Enterprise blueprint for Nairobi City County Assembly legislation.',
    imageUrl: '/images/mn_youth_market_1797783783937.jpg',
    goalUsdCents: 1600000, // $16,000
    raisedUsdCents: 1264000, // $12,640
    donorCount: 119,
    impactUnitLabel: 'youth & trader forum seat',
    impactUnitCostUsdCents: 1200, // $12
    status: 'active',
    featured: false,
  },
  {
    slug: 'safe-streets-schools-lighting',
    title: 'Safe Streets Lighting, ECDE & School Support Coalition',
    category: 'Safety & Education',
    location: 'Area 2 & Drive-In Zone',
    summary:
      'Auditing dark alleys, emergency-vehicle access roads, and overcrowded classroom needs at Mathare North Primary, Secondary, and Drive-In Primary.',
    description:
      'Poor nighttime lighting along interior alleys increases crime and gender-based violence risks for women, students, and shift workers returning home after dark, while narrow access ways slow ambulances and fire trucks. At the same time, public schools including Mathare North Primary, Mathare North Secondary, and Drive-In Primary face heavy enrollment demand. This fully subscribed phase funded our ward-wide street-lighting audit and parent-teacher education memorandum.',
    imageUrl: '/images/mn_safe_streets_1797783785426.jpg',
    goalUsdCents: 1500000, // $15,000
    raisedUsdCents: 1500000, // $15,000
    donorCount: 154,
    impactUnitLabel: 'alley lighting audit completed',
    impactUnitCostUsdCents: 2500, // $25
    status: 'funded',
    featured: false,
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(campaigns);
  if ((existingCount[0]?.count ?? 0) > 0) {
    return;
  }

  console.log('Seeding Mathare North Ward MCA campaign database...');

  const insertedCampaigns = await db
    .insert(campaigns)
    .values(SEED_CAMPAIGNS)
    .onConflictDoNothing({ target: campaigns.slug })
    .returning();

  const allCampaigns =
    insertedCampaigns.length > 0 ? insertedCampaigns : await db.select().from(campaigns);

  const bySlug = new Map(allCampaigns.map((c) => [c.slug, c]));

  const outreach = bySlug.get('door-to-door-civic-listening')!;
  const drainage = bySlug.get('clean-water-drainage-blueprint')!;
  const health = bySlug.get('health-centre-maternal-care')!;
  const youth = bySlug.get('youth-jobs-market-enterprise')!;
  const safety = bySlug.get('safe-streets-schools-lighting')!;

  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

  const seedDonations = [
    {
      campaignId: outreach.id,
      donorName: 'Faith Wambui',
      donorEmail: 'faith.wambui@example.org',
      donorPhone: '+254712445566',
      isAnonymous: false,
      note: 'Standing with honest, listening leadership for Areas 1 to 4.',
      amountOriginalCents: 1000000, // KSh 10,000
      currency: 'KES',
      exchangeRateToUsd: '0.00775',
      amountUsdCents: 7750,
      gateway: 'mpesa',
      gatewayReference: 'TKL9B4M2QX',
      gatewayMode: 'sandbox',
      frequency: 'monthly',
      status: 'completed',
      receiptNumber: 'MNW-2026-1001',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(1),
    },
    {
      campaignId: drainage.id,
      donorName: 'Brian Otieno',
      donorEmail: 'brian.otieno@example.org',
      donorPhone: '+254722112233',
      isAnonymous: false,
      note: 'Clean drainage before the next rainy season should be non-negotiable.',
      amountOriginalCents: 1500000, // KSh 15,000
      currency: 'KES',
      exchangeRateToUsd: '0.00775',
      amountUsdCents: 11625,
      gateway: 'mpesa',
      gatewayReference: 'TKL7P2W9QN',
      gatewayMode: 'sandbox',
      frequency: 'monthly',
      status: 'completed',
      receiptNumber: 'MNW-2026-1002',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(2),
    },
    {
      campaignId: health.id,
      donorName: 'Anonymous Well-Wisher',
      donorEmail: 'supporter.mnw@example.org',
      donorPhone: null,
      isAnonymous: true,
      note: 'For mothers and infants relying on Mathare North Health Centre.',
      amountOriginalCents: 15000, // $150
      currency: 'USD',
      exchangeRateToUsd: '1',
      amountUsdCents: 15000,
      gateway: 'google_pay',
      gatewayReference: 'GPAY-55829104',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1003',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(3),
    },
    {
      campaignId: outreach.id,
      donorName: 'Mercy Njeri',
      donorEmail: 'mercy.njeri@example.org',
      donorPhone: null,
      isAnonymous: false,
      note: 'Diaspora support from London for accountable ward representation.',
      amountOriginalCents: 12000, // £120
      currency: 'GBP',
      exchangeRateToUsd: '1.27',
      amountUsdCents: 15240,
      gateway: 'paypal',
      gatewayReference: 'PP-7730192841',
      gatewayMode: 'sandbox',
      frequency: 'monthly',
      status: 'completed',
      receiptNumber: 'MNW-2026-1004',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(5),
    },
    {
      campaignId: youth.id,
      donorName: 'Kevin Mwangi',
      donorEmail: 'kevin.mwangi@example.org',
      donorPhone: '+254701778899',
      isAnonymous: false,
      note: 'Youth and market traders deserve a fair seat at County Hall.',
      amountOriginalCents: 500000, // KSh 5,000
      currency: 'KES',
      exchangeRateToUsd: '0.00775',
      amountUsdCents: 3875,
      gateway: 'mpesa',
      gatewayReference: 'TKL3B8K5TR',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1005',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(8),
    },
    {
      campaignId: safety.id,
      donorName: 'Dr. Esther Achieng',
      donorEmail: 'esther.achieng@example.org',
      donorPhone: null,
      isAnonymous: false,
      note: 'Well-lit alleys mean safer walks home for girls and night-shift workers.',
      amountOriginalCents: 30000, // $300
      currency: 'USD',
      exchangeRateToUsd: '1',
      amountUsdCents: 30000,
      gateway: 'google_pay',
      gatewayReference: 'GPAY-44918273',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1006',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(12),
    },
    {
      campaignId: drainage.id,
      donorName: 'Daniel Kamau',
      donorEmail: 'daniel.kamau@example.org',
      donorPhone: null,
      isAnonymous: false,
      note: 'Good to see itemized campaign spending published openly.',
      amountOriginalCents: 20000, // €200
      currency: 'EUR',
      exchangeRateToUsd: '1.08',
      amountUsdCents: 21600,
      gateway: 'paypal',
      gatewayReference: 'PP-8492019384',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1007',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(18),
    },
    {
      campaignId: outreach.id,
      donorName: 'Lydia Muthoni',
      donorEmail: 'lydia.muthoni@example.org',
      donorPhone: null,
      isAnonymous: false,
      note: 'Supporting grassroots civic education in Ruaraka.',
      amountOriginalCents: 25000, // $250
      currency: 'USD',
      exchangeRateToUsd: '1',
      amountUsdCents: 25000,
      gateway: 'paypal',
      gatewayReference: 'PP-6612093482',
      gatewayMode: 'sandbox',
      frequency: 'quarterly',
      status: 'completed',
      receiptNumber: 'MNW-2026-1008',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(29),
    },
    {
      campaignId: health.id,
      donorName: 'Halima Abdi',
      donorEmail: 'halima.abdi@example.org',
      donorPhone: '+254733556677',
      isAnonymous: false,
      note: 'Completing the new medical block is overdue for our families.',
      amountOriginalCents: 750000, // KSh 7,500
      currency: 'KES',
      exchangeRateToUsd: '0.00775',
      amountUsdCents: 5813,
      gateway: 'mpesa',
      gatewayReference: 'TKL1Z9X4PL',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1009',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(41),
    },
    {
      campaignId: youth.id,
      donorName: 'Peter Njoroge',
      donorEmail: 'peter.njoroge@example.org',
      donorPhone: null,
      isAnonymous: false,
      note: 'Backing practical skills and fair trading conditions.',
      amountOriginalCents: 10000, // £100
      currency: 'GBP',
      exchangeRateToUsd: '1.27',
      amountUsdCents: 12700,
      gateway: 'paypal',
      gatewayReference: 'PP-5591820341',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1010',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(58),
    },
    {
      campaignId: outreach.id,
      donorName: 'Beatrice Akinyi',
      donorEmail: 'beatrice.akinyi@example.org',
      donorPhone: '+254710223344',
      isAnonymous: false,
      note: null,
      amountOriginalCents: 300000, // KSh 3,000
      currency: 'KES',
      exchangeRateToUsd: '0.00775',
      amountUsdCents: 2325,
      gateway: 'mpesa',
      gatewayReference: 'TKL8C6N2VB',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1011',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(76),
    },
    {
      campaignId: safety.id,
      donorName: 'Martin Karanja',
      donorEmail: 'martin.karanja@example.org',
      donorPhone: null,
      isAnonymous: false,
      note: 'Strong public schools and lit streets lift the whole ward.',
      amountOriginalCents: 18000, // €180
      currency: 'EUR',
      exchangeRateToUsd: '1.08',
      amountUsdCents: 19440,
      gateway: 'google_pay',
      gatewayReference: 'GPAY-22849102',
      gatewayMode: 'sandbox',
      frequency: 'one_time',
      status: 'completed',
      receiptNumber: 'MNW-2026-1012',
      taxYear: 2026,
      taxDeductible: false,
      createdAt: daysAgo(95),
    },
  ];

  const insertedDonations = await db
    .insert(donations)
    .values(seedDonations)
    .onConflictDoNothing({ target: donations.receiptNumber })
    .returning();

  for (const d of insertedDonations) {
    await db
      .insert(emailReceipts)
      .values({
        donationId: d.id,
        receiptNumber: d.receiptNumber,
        recipientEmail: d.donorEmail,
        subject: `Official Contribution Receipt ${d.receiptNumber} — Nelly Noels for Mathare North ward MCA`,
        deliveryStatus: 'logged_no_smtp',
        taxJurisdiction: RECEIPT_CLASSIFICATION,
        sentAt: d.createdAt,
      })
      .onConflictDoNothing({ target: emailReceipts.receiptNumber });
  }

  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await db.insert(recurringSubscriptions).values([
    {
      campaignId: outreach.id,
      donorName: 'Faith Wambui',
      donorEmail: 'faith.wambui@example.org',
      manageTokenHash: sha256('mnw-demo-faith-2026'),
      amountOriginalCents: 1000000,
      currency: 'KES',
      amountUsdCents: 7750,
      gateway: 'mpesa',
      frequency: 'monthly',
      status: 'active',
      nextChargeDate: nextMonth,
      totalContributedUsdCents: 31000,
      cyclesCompleted: 4,
    },
    {
      campaignId: drainage.id,
      donorName: 'Brian Otieno',
      donorEmail: 'brian.otieno@example.org',
      manageTokenHash: sha256('mnw-demo-brian-2026'),
      amountOriginalCents: 1500000,
      currency: 'KES',
      amountUsdCents: 11625,
      gateway: 'mpesa',
      frequency: 'monthly',
      status: 'active',
      nextChargeDate: nextMonth,
      totalContributedUsdCents: 58125,
      cyclesCompleted: 5,
    },
    {
      campaignId: outreach.id,
      donorName: 'Mercy Njeri',
      donorEmail: 'mercy.njeri@example.org',
      manageTokenHash: sha256('mnw-demo-mercy-2026'),
      amountOriginalCents: 12000,
      currency: 'GBP',
      amountUsdCents: 15240,
      gateway: 'paypal',
      frequency: 'monthly',
      status: 'active',
      nextChargeDate: nextMonth,
      totalContributedUsdCents: 45720,
      cyclesCompleted: 3,
    },
  ]);

  await db.insert(campaignUpdates).values([
    {
      campaignId: outreach.id,
      title: '1,400 households consulted across Areas 1 and 2',
      body: 'Volunteer teams walked Mavideo Road, North Point Road, and adjacent lanes gathering written priority sheets from tenants, landlords, and small traders ahead of the ward public participation memorandum.',
      amountDisbursedUsdCents: 640000,
      milestoneDate: '2026-11-28',
      authorEmail: 'campaign@matharenorth.org',
    },
    {
      campaignId: drainage.id,
      title: '48 flood-prone culverts and broken sewer junctions mapped',
      body: 'Community youth mappers GPS-tagged recurring stormwater blockages and overflowing sewer manholes along key corridors draining toward the Nairobi River basin, creating a prioritized repair dossier.',
      amountDisbursedUsdCents: 520000,
      milestoneDate: '2026-11-16',
      authorEmail: 'campaign@matharenorth.org',
    },
    {
      campaignId: health.id,
      title: 'Maternal health listening forum held near Mathare North Health Centre',
      body: 'Over 95 expectant mothers, nurses, and Community Health Promoters reviewed essential medicine availability, emergency referral delays, and completion timelines for the new medical block.',
      amountDisbursedUsdCents: 340000,
      milestoneDate: '2026-10-25',
      authorEmail: 'campaign@matharenorth.org',
    },
    {
      campaignId: safety.id,
      title: 'Ward-wide street lighting & school access audit published',
      body: 'Volunteers documented dark footpath corridors and narrow ambulance access points around Mathare North Primary, Mathare North Secondary, and Drive-In Primary, completing Phase 1 ahead of schedule.',
      amountDisbursedUsdCents: 1120000,
      milestoneDate: '2026-12-02',
      authorEmail: 'campaign@matharenorth.org',
    },
  ]);

  await db.insert(fundAllocations).values([
    {
      campaignId: outreach.id,
      category: 'Civic Printing & Media',
      description: 'Bilingual English/Kiswahili ward manifesto briefs & feedback cards (8,000 copies)',
      amountUsdCents: 325000,
      vendor: 'River Road Print Collective Ltd',
      referenceCode: 'INV-MNW-4418',
      disbursedAt: '2026-11-20',
    },
    {
      campaignId: outreach.id,
      category: 'Grassroots Outreach',
      description: 'Area 1–4 volunteer mobilization stipends, water & reflection vests',
      amountUsdCents: 468000,
      vendor: 'Ruaraka Civic Mobilizers Team',
      referenceCode: 'INV-MNW-4452',
      disbursedAt: '2026-11-29',
    },
    {
      campaignId: drainage.id,
      category: 'Community Assessments',
      description: 'Hydrological & sewer-junction GPS field survey with ward engineering team',
      amountUsdCents: 580000,
      vendor: 'Nairobi Urban Commons Surveyors',
      referenceCode: 'INV-MNW-4109',
      disbursedAt: '2026-11-05',
    },
    {
      campaignId: drainage.id,
      category: 'Civic Printing & Media',
      description: 'Large-format drainage hazard maps for county public participation hearings',
      amountUsdCents: 145000,
      vendor: 'Kasarani Graphics & Maps',
      referenceCode: 'INV-MNW-4187',
      disbursedAt: '2026-11-12',
    },
    {
      campaignId: health.id,
      category: 'Venue & Logistics',
      description: 'Community hall seating, PA system & refreshments for maternal health town hall',
      amountUsdCents: 240000,
      vendor: 'Tumaini Community Hall Committee',
      referenceCode: 'INV-MNW-3991',
      disbursedAt: '2026-10-19',
    },
    {
      campaignId: youth.id,
      category: 'Grassroots Outreach',
      description: 'Market trader cooperative registration clinics & youth enterprise toolkits',
      amountUsdCents: 312000,
      vendor: 'Mathare North Enterprise Hub',
      referenceCode: 'INV-MNW-4033',
      disbursedAt: '2026-10-28',
    },
    {
      campaignId: safety.id,
      category: 'Community Assessments',
      description: 'Nighttime alley lighting & emergency access road safety audit (Areas 1–4)',
      amountUsdCents: 615000,
      vendor: 'Safe Streets Nairobi Initiative',
      referenceCode: 'INV-MNW-4290',
      disbursedAt: '2026-11-18',
    },
    {
      campaignId: safety.id,
      category: 'Venue & Logistics',
      description: 'School parents & ECDE stakeholder consultation roundtable logistics',
      amountUsdCents: 195000,
      vendor: 'Drive-In Community Centre',
      referenceCode: 'INV-MNW-3804',
      disbursedAt: '2026-11-01',
    },
    {
      campaignId: outreach.id,
      category: 'Independent Audit',
      description: 'Independent campaign finance ledger review & statutory compliance check',
      amountUsdCents: 185000,
      vendor: 'Wanjiku & Associates CPA',
      referenceCode: 'AUD-MNW-0112',
      disbursedAt: '2026-12-01',
    },
  ]);

  console.log('Mathare North Ward MCA campaign database seeded successfully.');
}

// Allow direct CLI execution via `npx tsx src/db/seed.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.endsWith('seed.ts'));

if (isDirectRun) {
  runSeed()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
