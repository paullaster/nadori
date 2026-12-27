import { listCampaigns } from '@/lib/data-queries.ts';
import { CampaignImage } from '@/components/client/CampaignImage.tsx';
import { DonateButton } from '@/components/client/DonateButton.tsx';
import { UtilityControls } from '@/components/client/UtilityControls.tsx';

export const dynamic = 'force-dynamic';

const PRESSING_CHALLENGES = [
  {
    title: 'Water & sewer',
    detail: 'Steady clean taps and sealed sewer lines—so families stop paying twice for water.',
  },
  {
    title: 'Floods & drainage',
    detail: 'Clear blocked drains before the rains hit, not photo-ops after homes flood.',
  },
  {
    title: 'Health centre',
    detail: 'Finish the stalled medical wing, stock essential medicine, and back health promoters.',
  },
  {
    title: 'Jobs & hustles',
    detail: 'Fair market spaces, predictable licensing, and real skills paths for youth and traders.',
  },
  {
    title: 'Safe lit streets',
    detail: 'Solar lights on dark footpaths and open lanes so ambulances reach every doorstep.',
  },
  {
    title: 'Public schools',
    detail: 'More ECDE rooms and upgraded classrooms across our public schools.',
  },
];

const VISION_PILLARS = [
  {
    number: '01',
    title: 'Always reachable',
    body: 'A ward office that stays open after election day—not just when votes are due.',
  },
  {
    number: '02',
    title: 'Clean hands',
    body: 'No kickbacks. No ghost projects. Every shilling tracked in daylight.',
  },
  {
    number: '03',
    title: 'Local first',
    body: 'Ward jobs, youth crews, and skills budgets go to our own people first.',
  },
  {
    number: '04',
    title: 'No excuses',
    body: 'Less talk at rallies, more pushing in County Hall until the work is done.',
  },
];

export default async function HomePage() {
  const campaigns = await listCampaigns();

  const open = campaigns.filter((c) => c.status !== 'paused');
  const leadCampaign = open.find((c) => c.featured) ?? open[0];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
      {/* Utility ribbon below top bar: currency & theme controls */}
      <div className="animate-fade-up flex flex-wrap items-center justify-end gap-3 pb-6 border-b border-[var(--border-hairline)]">
        <UtilityControls />
      </div>

      {/* Editorial 2-column Hero (items-stretch for balanced heights) */}
      <section className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 py-10 lg:py-14 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-medium leading-[1.08] tracking-tight text-[var(--text-primary)]">
            A cleaner, safer, working Mathare North for every resident
          </h1>
          <p className="mt-5 max-w-xl text-base sm:text-[17px] leading-relaxed text-[var(--text-secondary)]">
            Mathare Ward has had enough of louder promises. It&apos;s time for running taps, lit
            streets, and leadership that actually shows up—unbought, unbowed, and ready to work.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <DonateButton
              campaignId={leadCampaign?.id}
              label="Support the campaign"
              className="px-6 py-3 text-sm font-semibold"
            />
          </div>
        </div>

        <div className="lg:col-span-6 min-h-[300px] lg:min-h-[420px]">
          <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
            <CampaignImage
              src={leadCampaign?.imageUrl || '/images/mn_community_baraza_1797783782974.jpg'}
              alt="Community meeting in Mathare Ward"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* History, Mission & Vision of Mathare North Ward */}
      <section
        id="vision"
        className="scroll-mt-20 pt-16 sm:pt-20 space-y-10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 border-t border-[var(--border-hairline)] pt-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-medium text-[var(--accent-text)]">
              Why this race matters
            </p>
            <h2 className="font-display text-3xl font-medium tracking-tight text-[var(--text-primary)] leading-tight">
              Your backing puts people ahead of politics.
            </h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
              Grassroots campaigns don&apos;t run on handouts or backroom deals—they run on
              neighbors who decide enough is enough. Every contribution pays for door-to-door
              mobilization, community barazas, civic materials, and the ground team needed to win
              Mathare Ward cleanly.
            </p>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
              When the people fund the campaign, the candidate answers to the people.
            </p>
            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-[var(--border-hairline)]">
              <div>
                <p className="font-display text-lg font-medium text-[var(--text-primary)]">
                  People
                </p>
                <p className="text-xs text-[var(--text-muted)]">Over politics</p>
              </div>
              <div>
                <p className="font-display text-lg font-medium text-[var(--text-primary)]">
                  Work
                </p>
                <p className="text-xs text-[var(--text-muted)]">Over noise</p>
              </div>
              <div>
                <p className="font-display text-lg font-medium text-[var(--text-primary)]">
                  Open books
                </p>
                <p className="text-xs text-[var(--text-muted)]">From day one</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6">
              <p className="text-xs font-medium text-[var(--accent-text)]">Mission</p>
              <h3 className="mt-2 font-display text-xl font-medium text-[var(--text-primary)]">
                Show up. Speak up. Deliver.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Turn Mathare Ward&apos;s everyday struggles into County Hall budgets—and publish
                the receipts so residents never have to guess where the money went.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6">
              <p className="text-xs font-medium text-[var(--accent-text)]">Vision</p>
              <h3 className="mt-2 font-display text-xl font-medium text-[var(--text-primary)]">
                A ward we&apos;re proud to call home.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Clean taps, working clinics, safe walks home after dark, thriving classrooms, and
                a fair shot for every young person and trader.
              </p>
            </div>

            <div className="sm:col-span-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-6">
              <p className="text-xs font-medium text-[var(--text-muted)] mb-4">
                What changes under our watch
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                {PRESSING_CHALLENGES.map((item) => (
                  <div key={item.title}>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Four Action Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {VISION_PILLARS.map((pillar) => (
            <div
              key={pillar.number}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5"
            >
              <p className="font-mono text-xs font-medium text-[var(--accent-text)]">
                Pillar {pillar.number}
              </p>
              <h3 className="mt-2 font-display text-lg font-medium leading-snug text-[var(--text-primary)]">
                {pillar.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {pillar.body}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
