'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { isCurrencyCode, type CurrencyCode } from '@/lib/currency.ts';
import type { CampaignDTO } from '@/lib/types.ts';
import { DonationDrawer } from './DonationDrawer.tsx';

interface PreferencesContextValue {
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  openDonate: (campaignId?: number) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({
  children,
  campaigns,
}: {
  children: ReactNode;
  campaigns: CampaignDTO[];
}) {
  const [currency, setCurrencyState] = useState<CurrencyCode>('USD');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | undefined>(
    campaigns[0]?.id,
  );

  useEffect(() => {
    try {
      const savedCurrency = window.localStorage.getItem('amana_currency');
      if (savedCurrency && isCurrencyCode(savedCurrency)) {
        setCurrencyState(savedCurrency);
      }
      const savedTheme = window.localStorage.getItem('amana_theme');
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const resolved =
        savedTheme === 'dark' || savedTheme === 'light'
          ? savedTheme
          : prefersDark
            ? 'dark'
            : 'light';
      setTheme(resolved);
      document.documentElement.classList.toggle('dark', resolved === 'dark');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setCurrency = useCallback((code: CurrencyCode) => {
    setCurrencyState(code);
    try {
      window.localStorage.setItem('amana_currency', code);
    } catch {
      // Ignore storage error
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        window.localStorage.setItem('amana_theme', next);
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const openDonate = useCallback(
    (campaignId?: number) => {
      setSelectedCampaignId(campaignId ?? campaigns.find((c) => c.status === 'active')?.id ?? campaigns[0]?.id);
      setDrawerOpen(true);
    },
    [campaigns],
  );

  return (
    <PreferencesContext.Provider
      value={{ currency, setCurrency, theme, toggleTheme, openDonate }}
    >
      {children}
      <DonationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        campaigns={campaigns}
        initialCampaignId={selectedCampaignId}
      />
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}
