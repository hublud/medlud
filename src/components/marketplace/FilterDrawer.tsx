'use client';

import React, { useEffect } from 'react';
import {
  X,
  SlidersHorizontal,
  Video,
  Phone,
  MessageSquare,
  RotateCcw,
  MapPin,
  Stethoscope,
  Wallet,
  UserCheck,
  CalendarClock,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

export interface MarketplaceFilters {
  providerType: string;
  speciality: string;
  location: string;
  consultationType: string;
  maxPrice: string;
  availability?: string;
}

interface FilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  filters: MarketplaceFilters;
  onChange: (next: MarketplaceFilters) => void;
  onApply: () => void;
  onReset: () => void;
  showProviderType?: boolean;
  availableSpecialities?: string[];
  availableLocations?: string[];
  accentVariant?: 'primary' | 'warm';
  resultCount?: number;
}

const DEFAULT_SPECIALITIES = [
  'General Practice',
  'Pediatrics',
  'Obstetrics & Gynecology',
  'Internal Medicine',
  'Cardiology',
  'Dermatology',
  'Mental Health',
  'Maternal & Child Health',
];

const DEFAULT_LOCATIONS = ['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Kano', 'Enugu'];

const CONSULTATION_OPTIONS = [
  { value: '', label: 'Any Mode', icon: SlidersHorizontal, color: 'text-slate-600 bg-slate-100' },
  { value: 'video', label: 'Video Call', icon: Video, color: 'text-secondary bg-secondary/10' },
  { value: 'audio', label: 'Audio Call', icon: Phone, color: 'text-primary bg-primary/10' },
  { value: 'chat', label: 'Chat', icon: MessageSquare, color: 'text-amber-600 bg-amber-50' },
  { value: 'follow_up', label: 'Follow-up', icon: CalendarClock, color: 'text-emerald-700 bg-emerald-50' },
];

const PRICE_PRESETS = [
  { label: 'Any', value: '' },
  { label: '≤ ₦5,000', value: '5000' },
  { label: '≤ ₦10,000', value: '10000' },
  { label: '≤ ₦20,000', value: '20000' },
  { label: '≤ ₦50,000', value: '50000' },
];

const ROLE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'doctor', label: 'Doctors' },
  { value: 'nurse', label: 'Nurses' },
  { value: 'midwife', label: 'Midwives' },
];

export const FilterDrawer: React.FC<FilterDrawerProps> = ({
  isOpen,
  onClose,
  filters,
  onChange,
  onApply,
  onReset,
  showProviderType = true,
  availableSpecialities,
  availableLocations,
  resultCount,
}) => {
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const specialities =
    availableSpecialities && availableSpecialities.length > 0
      ? availableSpecialities
      : DEFAULT_SPECIALITIES;

  const locations =
    availableLocations && availableLocations.length > 0
      ? availableLocations
      : DEFAULT_LOCATIONS;

  const update = (patch: Partial<MarketplaceFilters>) => {
    onChange({ ...filters, ...patch });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Filter professionals">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] animate-backdrop-in"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-drawer-in">
        {/* Header */}
        <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-primary leading-tight">Filters</h2>
              <p className="text-xs text-text-secondary">Refine your search results</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-gray-100 transition-colors"
            aria-label="Close filters"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
          {/* Provider Type */}
          {showProviderType && (
            <section>
              <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">
                <UserCheck size={14} className="text-primary" /> Professional Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ROLE_OPTIONS.map((opt) => {
                  const active = filters.providerType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update({ providerType: opt.value })}
                      className={`px-3 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                        active
                          ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
                          : 'bg-white text-text-secondary border-border hover:border-primary/40 hover:text-text-primary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Speciality */}
          <section>
            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">
              <Stethoscope size={14} className="text-primary" /> Speciality
            </label>
            <input
              value={filters.speciality}
              onChange={(e) => update({ speciality: e.target.value })}
              placeholder="e.g. Pediatrics, Cardiology..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all mb-3"
            />
            <div className="flex flex-wrap gap-1.5">
              {specialities.slice(0, 8).map((spec) => {
                const active = filters.speciality.toLowerCase() === spec.toLowerCase();
                return (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => update({ speciality: active ? '' : spec })}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-primary/10 text-primary border-primary/40 font-semibold'
                        : 'bg-white text-text-secondary border-border hover:border-primary/30 hover:text-text-primary'
                    }`}
                  >
                    {spec}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Location */}
          <section>
            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">
              <MapPin size={14} className="text-primary" /> Location
            </label>
            <input
              value={filters.location}
              onChange={(e) => update({ location: e.target.value })}
              placeholder="City or state (e.g. Lagos, Abuja)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all mb-3"
            />
            <div className="flex flex-wrap gap-1.5">
              {locations.slice(0, 6).map((loc) => {
                const active = filters.location.toLowerCase() === loc.toLowerCase();
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => update({ location: active ? '' : loc })}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-primary/10 text-primary border-primary/40 font-semibold'
                        : 'bg-white text-text-secondary border-border hover:border-primary/30 hover:text-text-primary'
                    }`}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <label className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <input type="checkbox" checked={filters.availability === 'next14'}
                onChange={(e) => update({ availability: e.target.checked ? 'next14' : '' })} />
              Available in the next 14 days
            </label>
          </section>

          {/* Consultation Mode */}
          <section>
            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">
              <Video size={14} className="text-primary" /> Consultation Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {CONSULTATION_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = filters.consultationType === opt.value;
                return (
                  <button
                    key={opt.value || 'any'}
                    type="button"
                    onClick={() => update({ consultationType: opt.value })}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                        : 'border-border bg-white hover:border-primary/30'
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${opt.color}`}>
                      <Icon size={15} />
                    </span>
                    <span className={`text-sm font-medium ${active ? 'text-primary font-semibold' : 'text-text-primary'}`}>
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Maximum Budget */}
          <section>
            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">
              <Wallet size={14} className="text-primary" /> Maximum Fee (₦)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {PRICE_PRESETS.map((preset) => {
                const active = filters.maxPrice === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => update({ maxPrice: preset.value })}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-primary text-white border-primary'
                        : 'bg-white text-text-secondary border-border hover:border-primary/30 hover:text-text-primary'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-semibold text-text-secondary">₦</span>
              <input
                type="number"
                min="0"
                step="500"
                value={filters.maxPrice}
                onChange={(e) => update({ maxPrice: e.target.value })}
                placeholder="Enter custom max amount"
                className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-border text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all"
              />
            </div>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="px-6 py-4 border-t border-border bg-gray-50/80 backdrop-blur-sm flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onReset}
            className="flex items-center justify-center gap-1.5 bg-white shrink-0"
          >
            <RotateCcw size={14} /> Reset
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={onApply}
            className="flex-1 shadow-md shadow-primary/20"
          >
            {typeof resultCount === 'number' ? `Apply Filters (${resultCount} shown)` : 'Apply Filters'}
          </Button>
        </div>
      </aside>
    </div>
  );
};
