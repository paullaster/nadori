export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'KES';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  rateToUsd: number; // 1 unit of currency = rateToUsd USD
  presets: number[]; // suggested donation amounts in major units
  minAmount: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'US Dollar',
    rateToUsd: 1,
    presets: [25, 50, 100, 250],
    minAmount: 1,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'Euro',
    rateToUsd: 1.08,
    presets: [25, 50, 100, 250],
    minAmount: 1,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'British Pound',
    rateToUsd: 1.27,
    presets: [20, 40, 100, 200],
    minAmount: 1,
  },
  KES: {
    code: 'KES',
    symbol: 'KSh',
    label: 'Kenyan Shilling',
    rateToUsd: 0.00775,
    presets: [1000, 2500, 5000, 15000],
    minAmount: 100,
  },
};

export const CURRENCY_LIST: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'KES'];

export function isCurrencyCode(value: string): value is CurrencyCode {
  return value === 'USD' || value === 'EUR' || value === 'GBP' || value === 'KES';
}

export function convertUsdCentsToCurrency(usdCents: number, currency: CurrencyCode): number {
  const rate = CURRENCIES[currency].rateToUsd;
  const usdAmount = usdCents / 100;
  return Math.round((usdAmount / rate) * 100);
}

export function convertCurrencyCentsToUsdCents(amountCents: number, currency: CurrencyCode): number {
  const rate = CURRENCIES[currency].rateToUsd;
  return Math.max(1, Math.round(amountCents * rate));
}

export function formatMoneyFromCents(
  amountCents: number,
  currency: CurrencyCode = 'USD',
  options?: { compact?: boolean; decimals?: number },
): string {
  const major = amountCents / 100;
  const cfg = CURRENCIES[currency];
  if (options?.compact && major >= 1000000) {
    return `${cfg.symbol}${(major / 1000000).toFixed(2)}M`;
  }
  if (options?.compact && major >= 10000) {
    return `${cfg.symbol}${(major / 1000).toFixed(1)}k`;
  }
  const decimals = options?.decimals ?? (currency === 'KES' ? 0 : major % 1 === 0 ? 0 : 2);
  return new Intl.NumberFormat(currency === 'KES' ? 'en-KE' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(major);
}

export function formatUsdInCurrency(
  usdCents: number,
  displayCurrency: CurrencyCode,
  options?: { compact?: boolean; decimals?: number },
): string {
  const convertedCents = convertUsdCentsToCurrency(usdCents, displayCurrency);
  return formatMoneyFromCents(convertedCents, displayCurrency, options);
}
