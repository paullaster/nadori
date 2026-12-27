'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';

export interface FilterableCampaignItem {
  id: number;
  category: string;
  title: string;
  location: string;
  status: string;
  card: ReactNode;
}

const CATEGORIES = [
  'All',
  'Grassroots Outreach',
  'Water & Drainage',
  'Healthcare',
  'Jobs & Enterprise',
  'Safety & Education',
];

export function CampaignCatalogClient({
  items,
}: {
  items: FilterableCampaignItem[];
}) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const catMatch = selectedCategory === 'All' || item.category === selectedCategory;
      const queryMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && queryMatch;
    });
  }, [items, selectedCategory, query]);

  return (
    <div>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6">
        <div
          role="tablist"
          aria-label="Filter campaigns by sector"
          className="flex items-center gap-1 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        <label className="relative flex items-center lg:w-72">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search priority or ward area..."
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-12 text-center">
          <p className="font-display text-lg text-[var(--text-primary)]">No matching priority funds</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Try clearing your search or selecting another focus area.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setQuery('');
            }}
            className="mt-4 rounded-lg border border-[var(--border-hairline)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <div key={item.id}>{item.card}</div>
          ))}
        </div>
      )}
    </div>
  );
}
