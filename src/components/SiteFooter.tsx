import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="no-print border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] mt-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-[var(--border-hairline)]">
          <div>
            <p className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Nelly Noels for Mathare North ward MCA
            </p>
          </div>
          <div className="text-sm space-y-2">
            <p className="font-semibold text-[var(--text-primary)]">Campaign</p>
            <div className="flex flex-col gap-1.5 text-[var(--text-secondary)]">
              <Link href="/#vision" className="hover:text-[var(--text-primary)]">
                Mission &amp; Vision
              </Link>
              <Link href="/recurring" className="hover:text-[var(--text-primary)]">
                Manage Recurring Giving
              </Link>
            </div>
          </div>
          <div className="text-sm space-y-2">
            <p className="font-semibold text-[var(--text-primary)]">Accepted Payment Rails</p>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              PayPal · Google Pay · Safaricom M-Pesa
            </p>
            <p className="text-xs text-[var(--text-muted)] pt-1">
              Multi-currency support: USD · EUR · GBP · KES
            </p>
          </div>
        </div>
        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <p>© {new Date().getUTCFullYear()} Nelly Noels for Mathare North ward MCA</p>
        </div>
      </div>
    </footer>
  );
}
