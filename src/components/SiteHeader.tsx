import Link from 'next/link';
import { DonateButton } from './client/DonateButton.tsx';

export function SiteHeader() {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <Link
          href="/"
          className="font-display text-base sm:text-lg md:text-xl font-semibold tracking-tight text-[var(--text-primary)] leading-tight"
        >
          Nelly Noels for Mathare North ward MCA
        </Link>

        {/* Zone 2: Concise single-line text nav links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)] shrink-0"
        >
          <Link
            href="/#vision"
            className="whitespace-nowrap shrink-0 hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors"
          >
            Priorities
          </Link>
          <Link
            href="/recurring"
            className="whitespace-nowrap shrink-0 hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors"
          >
            Recurring
          </Link>
        </nav>

        {/* Zone 3: Primary action */}
        <div className="flex items-center shrink-0">
          <DonateButton label="Contribute" />
        </div>
      </div>

      {/* Compact mobile nav row */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-[var(--border-hairline)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
      >
        <Link href="/#vision" className="whitespace-nowrap hover:text-[var(--text-primary)]">
          Priorities
        </Link>
        <Link href="/recurring" className="whitespace-nowrap hover:text-[var(--text-primary)]">
          Recurring
        </Link>
      </nav>
    </header>
  );
}
