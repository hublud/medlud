'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ShieldCheck,
  Stethoscope,
  SlidersHorizontal,
  X,
  ArrowUpDown,
  Sparkles,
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
  providerType: 'all',
  speciality: '',
  location: '',
  consultationType: '',
  maxPrice: '',
  availability: '',
};

const QUICK_SPECIALITIES = [
  'All Specialities',
  'General Practice',
  'Pediatrics',
  'Obstetrics & Gynecology',
  'Internal Medicine',
  'Cardiology',
  'Dermatology',
  'Mental Health',
];

const ROLE_TABS = [
  { value: 'all', label: 'All Professionals' },
  { value: 'doctor', label: 'Doctors' },
  { value: 'nurse', label: 'Nurses' },
  { value: 'midwife', label: 'Midwives' },
];

type SortOption = 'recommended' | 'price_asc' | 'rating_desc' | 'experience_desc';

export default function FindDoctorPage() {
  const [providers, setProviders] = useState<MarketplaceProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<MarketplaceFilters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<MarketplaceFilters>(EMPTY_FILTERS);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [initialized, setInitialized] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const requestRef = useRef<AbortController | null>(null);

  const fetchProviders = useCallback(
    async (queryText: string, f: MarketplaceFilters) => {
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      setLoading(true);
      setVisibleCount(12);
      setLoadError(false);
      try {
        const params = new URLSearchParams({ type: f.providerType || 'all' });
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
        if (!controller.signal.aborted) setProviders(data.providers);
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(true);
          setProviders([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => () => requestRef.current?.abort(), []);

  // Read URL params once on mount so PublicNavbar search links work seamlessly
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get('q') || '';
    const initialFilters: MarketplaceFilters = {
      providerType: sp.get('type') || 'all',
      speciality: sp.get('speciality') || '',
      location: sp.get('location') || '',
      consultationType: sp.get('consultationType') || '',
      maxPrice: sp.get('maxPrice') || '',
      availability: sp.get('available') === 'next14' ? 'next14' : '',
    };
    setQ(initialQ);
    setAppliedFilters(initialFilters);
    setDraftFilters(initialFilters);
    setInitialized(true);
    fetchProviders(initialQ, initialFilters);
  }, [fetchProviders]);

  const openDrawer = () => {
    setDraftFilters(appliedFilters);
    setIsDrawerOpen(true);
  };

  const applyDrawerFilters = () => {
    setAppliedFilters(draftFilters);
    setIsDrawerOpen(false);
    fetchProviders(q, draftFilters);
  };

  const resetAllFilters = () => {
    setQ('');
    setAppliedFilters(EMPTY_FILTERS);
    setDraftFilters(EMPTY_FILTERS);
    setIsDrawerOpen(false);
    fetchProviders('', EMPTY_FILTERS);
  };

  const handleRoleTab = (role: string) => {
    const next = { ...appliedFilters, providerType: role };
    setAppliedFilters(next);
    setDraftFilters(next);
    fetchProviders(q, next);
  };

  const handleQuickSpeciality = (spec: string) => {
    const value = spec === 'All Specialities' ? '' : spec;
    const next = { ...appliedFilters, speciality: value };
    setAppliedFilters(next);
    setDraftFilters(next);
    fetchProviders(q, next);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchProviders(q, appliedFilters);
  };

  const removeFilter = (key: keyof MarketplaceFilters | 'q') => {
    if (key === 'q') {
      setQ('');
      fetchProviders('', appliedFilters);
      return;
    }
    const next = {
      ...appliedFilters,
      [key]: key === 'providerType' ? 'all' : '',
    };
    setAppliedFilters(next);
    setDraftFilters(next);
    fetchProviders(q, next);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (appliedFilters.providerType && appliedFilters.providerType !== 'all') count += 1;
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
    if (appliedFilters.providerType && appliedFilters.providerType !== 'all') {
      chips.push({
        key: 'providerType',
        label:
          appliedFilters.providerType.charAt(0).toUpperCase() +
          appliedFilters.providerType.slice(1),
      });
    }
    if (appliedFilters.speciality) chips.push({ key: 'speciality', label: appliedFilters.speciality });
    if (appliedFilters.location) chips.push({ key: 'location', label: appliedFilters.location });
    if (appliedFilters.consultationType) {
      chips.push({
        key: 'consultationType',
        label: appliedFilters.consultationType.replace('_', ' '),
      });
    }
    if (appliedFilters.maxPrice) {
      chips.push({
        key: 'maxPrice',
        label: `Max ₦${Number(appliedFilters.maxPrice).toLocaleString()}`,
      });
    }
    return chips;
  }, [q, appliedFilters]);

  const availableSpecialities = useMemo(() => {
    const fromData = providers.map((p) => p.speciality).filter(Boolean) as string[];
    return Array.from(new Set([...fromData, ...QUICK_SPECIALITIES.slice(1)]));
  }, [providers]);

  const availableLocations = useMemo(() => {
    const fromData = providers.map((p) => p.practice_location).filter(Boolean) as string[];
    return Array.from(
      new Set([...fromData, 'Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Kano', 'Enugu'])
    );
  }, [providers]);

  const sortedProviders = useMemo(() => {
    const list = [...providers];
    if (sortBy === 'price_asc') {
      list.sort((a, b) => (a.min_price_ngn ?? Number.MAX_SAFE_INTEGER) - (b.min_price_ngn ?? Number.MAX_SAFE_INTEGER));
    } else if (sortBy === 'rating_desc') {
      list.sort((a, b) => (b.avg_rating ?? 0) - (a.avg_rating ?? 0));
    } else if (sortBy === 'experience_desc') {
      list.sort((a, b) => (b.years_of_experience ?? 0) - (a.years_of_experience ?? 0));
    }
    return list;
  }, [providers, sortBy]);

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      {/* Hero Discovery Header */}
      <section className="relative pt-24 pb-10 sm:pt-28 sm:pb-12 px-4 sm:px-6 lg:px-8 border-b border-border/70 bg-gradient-to-b from-emerald-50/70 via-white to-white overflow-hidden">
        <div className="pointer-events-none absolute -top-24 right-0 w-96 h-96 rounded-full bg-primary/10 blur-3xl -z-0" />
        <div className="pointer-events-none absolute top-10 -left-20 w-72 h-72 rounded-full bg-secondary/10 blur-3xl -z-0" />

        <div className="relative z-10 max-w-7xl mx-auto">
          <div className="max-w-2xl mb-7">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-primary/20 text-primary shadow-sm mb-3">
              <ShieldCheck size={14} /> MDCN &amp; NMCN Verified Network
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-text-primary tracking-tight leading-tight">
              Find a Healthcare Professional
            </h1>
            <p className="text-sm sm:text-base text-text-secondary mt-2.5 leading-relaxed">
              Browse verified doctors, nurses, and midwives with transparent rate cards, real-time availability, and instant online booking.
            </p>
          </div>

          {/* Role Segmented Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 border border-border/60 rounded-2xl w-fit max-w-full overflow-x-auto no-scrollbar mb-4">
            {ROLE_TABS.map((tab) => {
              const active = appliedFilters.providerType === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => handleRoleTab(tab.value)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-white text-primary shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Clean Search Bar + Filter Drawer Trigger */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row gap-2.5 bg-white p-2 rounded-2xl border border-border shadow-lg shadow-slate-900/5"
          >
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by doctor name, speciality, condition, or service..."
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

          {/* Quick Speciality Pills */}
          <div className="flex items-center gap-2 mt-4 overflow-x-auto no-scrollbar pb-1">
            {QUICK_SPECIALITIES.map((spec) => {
              const isAll = spec === 'All Specialities';
              const active = isAll
                ? !appliedFilters.speciality
                : appliedFilters.speciality.toLowerCase() === spec.toLowerCase();
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => handleQuickSpeciality(spec)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-all ${
                    active
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white text-text-secondary border-border hover:border-primary/40 hover:text-primary'
                  }`}
                >
                  {spec}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {/* Active Filter Chips */}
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

        {/* Results Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-text-secondary">
              {loading && !initialized ? (
                'Finding verified professionals...'
              ) : (
                <>
                  Showing{' '}
                  <span className="font-bold text-text-primary">{sortedProviders.length}</span>{' '}
                  verified {sortedProviders.length === 1 ? 'professional' : 'professionals'}
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown size={14} className="text-text-secondary shrink-0" />
            <label htmlFor="sort-providers" className="text-xs font-medium text-text-secondary whitespace-nowrap">
              Sort by
            </label>
            <select
              id="sort-providers"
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

        {/* Results Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <ProviderCardSkeleton key={i} />
            ))}
          </div>
        ) : loadError ? (
          <div role="alert" className="bg-white rounded-2xl border border-border p-8 text-center space-y-3">
            <h3 className="font-bold text-text-primary">Unable to load professionals</h3>
            <p className="text-sm text-text-secondary">Check your connection and try again.</p>
            <Button variant="outline" onClick={() => fetchProviders(q, appliedFilters)}>Try again</Button>
          </div>
        ) : sortedProviders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-border p-10 sm:p-14 text-center max-w-2xl mx-auto shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
              <Stethoscope size={30} />
            </div>
            <h3 className="text-xl font-bold text-text-primary mb-2">
              No professionals match these filters
            </h3>
            <p className="text-sm text-text-secondary mb-6 leading-relaxed">
              Try broadening your search, removing a filter, or checking back soon as more verified providers publish their digital practices.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="primary" onClick={resetAllFilters} className="rounded-xl">
                Reset All Filters
              </Button>
              <Button variant="outline" onClick={openDrawer} className="rounded-xl">
                Adjust Filters
              </Button>
            </div>
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sortedProviders.slice(0, visibleCount).map((doc) => (
              <ProviderCard key={doc.id} provider={doc} />
            ))}
          </div>
          {visibleCount < sortedProviders.length && (
            <div className="mt-6 text-center">
              <Button variant="outline" onClick={() => setVisibleCount((n) => n + 12)}>Show more</Button>
            </div>
          )}
          </>
        )}

        {/* Helpful CTA Strip */}
        <div className="mt-12 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <Sparkles size={13} /> Are you a licensed doctor or nurse?
            </span>
            <h3 className="text-lg sm:text-xl font-bold">Launch your digital practice on Medlud</h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Set your own consultation rate card, manage your calendar, and reach patients nationwide.
            </p>
          </div>
          <a href="/join" className="shrink-0">
            <Button
              variant="outline"
              className="bg-white text-slate-900 border-white hover:bg-emerald-50 font-semibold rounded-xl whitespace-nowrap"
            >
              Join as Provider
            </Button>
          </a>
        </div>
      </main>

      {/* Slide-Over Filter Drawer */}
      <FilterDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        filters={draftFilters}
        onChange={setDraftFilters}
        onApply={applyDrawerFilters}
        onReset={resetAllFilters}
        showProviderType={true}
        availableSpecialities={availableSpecialities}
        availableLocations={availableLocations}
      />
    </div>
  );
}
