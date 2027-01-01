'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ShieldCheck,
  HeartHandshake,
  SlidersHorizontal,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import {
  FilterDrawer,
  MarketplaceFilters,
} from '@/components/marketplace/FilterDrawer';
import {
  ProviderCard,
  ProviderCardSkeleton,
  MarketplaceProvider,
} from '@/components/marketplace/ProviderCard';

const EMPTY_FILTERS: MarketplaceFilters = {
  providerType: 'nurse',
  speciality: '',
  location: '',
  consultationType: '',
  maxPrice: '',
  availability: '',
};

const QUICK_SERVICES = [
  'All Nursing Care',
  'Maternal Health',
  'Breastfeeding Support',
  'Postnatal Guidance',
  'Telenursing',
  'Child Health',
];

type SortOption = 'recommended' | 'price_asc' | 'rating_desc' | 'experience_desc';

export default function FindNursePage() {
  const [nurses, setNurses] = useState<MarketplaceProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const requestRef = useRef<AbortController | null>(null);
  const [q, setQ] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<MarketplaceFilters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<MarketplaceFilters>(EMPTY_FILTERS);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');

  const fetchNurses = useCallback(
    async (queryText: string, f: MarketplaceFilters) => {
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      setLoading(true);
      setVisibleCount(12);
      setLoadError(false);
      try {
        const params = new URLSearchParams({ type: 'nurse' });
        if (queryText.trim()) params.set('q', queryText.trim());
        if (f.speciality.trim()) params.set('speciality', f.speciality.trim());
        if (f.location.trim()) params.set('location', f.location.trim());
        if (f.consultationType) params.set('consultationType', f.consultationType);
        if (f.maxPrice) params.set('maxPrice', f.maxPrice);
        if (f.availability) params.set('available', f.availability);

        const res = await fetch(`/api/marketplace/providers?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Marketplace request failed');
        const data = await res.json();
        if (!Array.isArray(data.providers)) throw new Error('Invalid marketplace response');
        if (!controller.signal.aborted) setNurses(data.providers);
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(true);
          setNurses([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get('q') || '';
    const initialFilters: MarketplaceFilters = {
      providerType: 'nurse',
      speciality: sp.get('speciality') || '',
      location: sp.get('location') || '',
      consultationType: sp.get('consultationType') || '',
      maxPrice: sp.get('maxPrice') || '',
      availability: sp.get('available') === 'next14' ? 'next14' : '',
    };
    setQ(initialQ);
    setAppliedFilters(initialFilters);
    setDraftFilters(initialFilters);
    fetchNurses(initialQ, initialFilters);
  }, [fetchNurses]);

  const openDrawer = () => {
    setDraftFilters(appliedFilters);
    setIsDrawerOpen(true);
  };

  const applyDrawerFilters = () => {
    setAppliedFilters(draftFilters);
    setIsDrawerOpen(false);
    fetchNurses(q, draftFilters);
  };

  const resetAllFilters = () => {
    setQ('');
    setAppliedFilters(EMPTY_FILTERS);
    setDraftFilters(EMPTY_FILTERS);
    setIsDrawerOpen(false);
    fetchNurses('', EMPTY_FILTERS);
  };

  const handleQuickService = (label: string) => {
    const value = label === 'All Nursing Care' ? '' : label;
    setQ(value);
    fetchNurses(value, appliedFilters);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchNurses(q, appliedFilters);
  };

  const removeFilter = (key: keyof MarketplaceFilters | 'q') => {
    if (key === 'q') {
      setQ('');
      fetchNurses('', appliedFilters);
      return;
    }
    const next = { ...appliedFilters, [key]: '' };
    setAppliedFilters(next);
    setDraftFilters(next);
    fetchNurses(q, next);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (appliedFilters.speciality) count += 1;
    if (appliedFilters.location) count += 1;
    if (appliedFilters.consultationType) count += 1;
    if (appliedFilters.maxPrice) count += 1;
    if (appliedFilters.availability) count += 1;
    return count;
  }, [appliedFilters]);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: keyof MarketplaceFilters | 'q'; label: string }> = [];
    if (appliedFilters.availability) chips.push({ key: 'availability', label: 'Available in 14 days' });
    if (q.trim()) chips.push({ key: 'q', label: `"${q.trim()}"` });
    if (appliedFilters.speciality) chips.push({ key: 'speciality', label: appliedFilters.speciality });
    if (appliedFilters.location) chips.push({ key: 'location', label: appliedFilters.location });
    if (appliedFilters.consultationType) {
      chips.push({ key: 'consultationType', label: appliedFilters.consultationType.replace('_', ' ') });
    }
    if (appliedFilters.maxPrice) {
      chips.push({ key: 'maxPrice', label: `Max ₦${Number(appliedFilters.maxPrice).toLocaleString()}` });
    }
    return chips;
  }, [q, appliedFilters]);

  const sortedNurses = useMemo(() => {
    const list = [...nurses];
    if (sortBy === 'price_asc') {
      list.sort((a, b) => (a.min_price_ngn ?? Number.MAX_SAFE_INTEGER) - (b.min_price_ngn ?? Number.MAX_SAFE_INTEGER));
    } else if (sortBy === 'rating_desc') {
      list.sort((a, b) => (b.avg_rating ?? 0) - (a.avg_rating ?? 0));
    } else if (sortBy === 'experience_desc') {
      list.sort((a, b) => (b.years_of_experience ?? 0) - (a.years_of_experience ?? 0));
    }
    return list;
  }, [nurses, sortBy]);

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      {/* Hero Header */}
      <section className="relative pt-24 pb-10 sm:pt-28 sm:pb-12 px-4 sm:px-6 lg:px-8 border-b border-border/70 bg-gradient-to-b from-amber-50/70 via-white to-white overflow-hidden">
        <div className="pointer-events-none absolute -top-24 right-0 w-96 h-96 rounded-full bg-accent/15 blur-3xl -z-0" />
        <div className="relative z-10 max-w-7xl mx-auto">
          <div className="max-w-2xl mb-7">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-amber-200 text-amber-800 shadow-sm mb-3">
              <ShieldCheck size={14} className="text-primary" /> NMCN Verified Nurses &amp; Midwives
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-text-primary tracking-tight leading-tight">
              Find a Nurse on Medlud
            </h1>
            <p className="text-sm sm:text-base text-text-secondary mt-2.5 leading-relaxed">
              Book verified nurses for approved services including maternal health education, breastfeeding support, postnatal guidance, and telenursing.
            </p>
          </div>

          {/* Search Bar + Drawer Trigger */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row gap-2.5 bg-white p-2 rounded-2xl border border-border shadow-lg shadow-slate-900/5"
          >
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search nurse name or approved nursing service..."
                className="w-full pl-11 pr-10 py-3 rounded-xl text-sm text-text-primary placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => removeFilter('q')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-text-primary hover:bg-gray-100"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={openDrawer}
                className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-sm font-semibold transition-all ${
                  activeFilterCount > 0
                    ? 'border-primary bg-primary/5 text-primary'
                    : 'border-border bg-gray-50/70 text-text-primary hover:bg-gray-100'
                }`}
              >
                <SlidersHorizontal size={16} />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <Button type="submit" variant="primary" className="rounded-xl px-6 py-3 text-sm font-semibold shadow-sm shadow-primary/20">
                Search
              </Button>
            </div>
          </form>

          {/* Quick Service Pills */}
          <div className="flex items-center gap-2 mt-4 overflow-x-auto no-scrollbar pb-1">
            {QUICK_SERVICES.map((svc) => {
              const isAll = svc === 'All Nursing Care';
              const active = isAll ? !q.trim() : q.toLowerCase() === svc.toLowerCase();
              return (
                <button
                  key={svc}
                  type="button"
                  onClick={() => handleQuickService(svc)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-all ${
                    active
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white text-text-secondary border-border hover:border-primary/40 hover:text-primary'
                  }`}
                >
                  {svc}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <main className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <span className="text-xs font-semibold text-text-secondary mr-1">Active:</span>
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => removeFilter(chip.key)}
                className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors capitalize"
              >
                {chip.label}
                <X size={13} />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-semibold text-text-secondary hover:text-primary underline underline-offset-2 ml-1"
            >
              Clear all
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <p className="text-sm font-medium text-text-secondary">
            Showing <span className="font-bold text-text-primary">{sortedNurses.length}</span> verified{' '}
            {sortedNurses.length === 1 ? 'nurse' : 'nurses'}
          </p>
          <div className="flex items-center gap-2">
            <ArrowUpDown size={14} className="text-text-secondary shrink-0" />
            <label htmlFor="sort-nurses" className="text-xs font-medium text-text-secondary whitespace-nowrap">
              Sort by
            </label>
            <select
              id="sort-nurses"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3 py-1.5 rounded-xl border border-border bg-white text-xs sm:text-sm font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            >
              <option value="recommended">Recommended</option>
              <option value="price_asc">Lowest Fee</option>
              <option value="rating_desc">Highest Rated</option>
              <option value="experience_desc">Most Experienced</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <ProviderCardSkeleton key={i} />
            ))}
          </div>
        ) : loadError ? (
          <div role="alert" className="bg-white rounded-2xl border border-border p-8 text-center space-y-3">
            <h3 className="font-bold text-text-primary">Unable to load nurses</h3>
            <p className="text-sm text-text-secondary">Check your connection and try again.</p>
            <Button variant="outline" onClick={() => fetchNurses(q, appliedFilters)}>Try again</Button>
          </div>
        ) : sortedNurses.length === 0 ? (
          <div className="bg-white rounded-3xl border border-border p-10 sm:p-14 text-center max-w-2xl mx-auto shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
              <HeartHandshake size={30} />
            </div>
            <h3 className="text-xl font-bold text-text-primary mb-2">
              No Verified Nurses Available Yet
            </h3>
            <p className="text-sm text-text-secondary mb-6 leading-relaxed">
              Only NMCN-verified nurses with admin-approved services appear here. Try resetting filters or check back soon.
            </p>
            <Button variant="outline" onClick={resetAllFilters} className="rounded-xl">
              Reset Filters
            </Button>
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sortedNurses.slice(0, visibleCount).map((nurse) => (
              <ProviderCard key={nurse.id} provider={nurse} accentVariant="warm" />
            ))}
          </div>
          {visibleCount < sortedNurses.length && (
            <div className="mt-6 text-center">
              <Button variant="outline" onClick={() => setVisibleCount((n) => n + 12)}>Show more</Button>
            </div>
          )}
          </>
        )}
      </main>

      <FilterDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        filters={draftFilters}
        onChange={setDraftFilters}
        onApply={applyDrawerFilters}
        onReset={resetAllFilters}
        showProviderType={false}
        accentVariant="warm"
        availableSpecialities={[
          'Maternal & Child Health',
          'Obstetrics Nursing',
          'Pediatric Nursing',
          'Public Health Nursing',
          'Mental Health Nursing',
          'General Nursing',
        ]}
      />
    </div>
  );
}
