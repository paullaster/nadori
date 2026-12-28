import type { Metadata } from 'next';
import { Fraunces, IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { listCampaigns } from '@/lib/data-queries.ts';
import { PreferencesProvider } from '@/components/client/PreferencesProvider.tsx';
import { SiteHeader } from '@/components/SiteHeader.tsx';
import { SiteFooter } from '@/components/SiteFooter.tsx';
import { enabledGateways, gatewayMode } from '@/lib/gateways.ts';
import { gatewayLabel, type CampaignDTO } from '@/lib/types.ts';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-fraunces',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Nelly Noels for Mathare North ward MCA',
  description:
    'Support Nelly Noels for Mathare North ward MCA.',
  openGraph: {
    title: 'Nelly Noels for Mathare North ward MCA',
    description:
      'Support Nelly Noels for Mathare North ward MCA — running taps, lit streets, and leadership that shows up.',
    type: 'website',
  },
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: ReactNode }) {
  let campaigns: CampaignDTO[] = [];
  try {
    campaigns = await listCampaigns();
  } catch (error) {
    console.error('RootLayout failed to preload campaigns:', error);
  }

  const methods = enabledGateways();
  const payable = methods.filter((m) => m !== 'google_pay');
  const testMethods = payable.filter((m) => gatewayMode(m) === 'sandbox');
  const testNotice =
    testMethods.length === payable.length
      ? 'Test mode: payments on this site are not real donations yet. Please do not send money.'
      : `${testMethods.map(gatewayLabel).join(' and ')} is in test mode and does not make a real donation yet. Please do not send money that way. ${payable
          .filter((m) => !testMethods.includes(m))
          .map(gatewayLabel)
          .join(' and ')} payments are real.`;

  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${jakarta.variable} ${ibmMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--text-primary)] font-sans antialiased">
        <PreferencesProvider campaigns={campaigns} methods={methods}>
          {testMethods.length > 0 && (
            <p role="alert" className="no-print bg-amber-300 px-4 py-2 text-center text-sm font-semibold text-black">
              {testNotice}
            </p>
          )}
          <SiteHeader />
          <main>{children}</main>
          <SiteFooter methods={methods.map(gatewayLabel)} />
        </PreferencesProvider>
      </body>
    </html>
  );
}
