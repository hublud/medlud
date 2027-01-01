'use client';

import React from 'react';
import Link from 'next/link';
import {
  MapPin,
  ShieldCheck,
  Video,
  Phone,
  MessageSquare,
  Star,
  Briefcase,
  ArrowUpRight,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatAppointmentDateTime } from '@/utils/dateUtils';

export interface MarketplaceProvider {
  id: string;
  provider_id?: string;
  slug: string;
  full_name: string;
  provider_type?: string;
  speciality?: string;
  qualifications?: string;
  years_of_experience?: number;
  practice_location?: string;
  biography?: string;
  profile_photo_url?: string;
  min_price_ngn: number | null;
  next_available_at?: string | null;
  avg_rating?: number | null;
  rating_count?: number;
  services?: Array<{
    id: string;
    service_name: string;
    consultation_type: string;
    price_ngn: number;
    promo_price_ngn?: number | null;
  }>;
}

interface ProviderCardProps {
  provider: MarketplaceProvider;
  accentVariant?: 'primary' | 'warm';
}

export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  accentVariant = 'primary',
}) => {
  const isWarm = accentVariant === 'warm' || provider.provider_type === 'nurse' || provider.provider_type === 'midwife';
  const avatarColors = isWarm
    ? 'bg-gradient-to-br from-amber-50 to-amber-100 text-amber-800 border-amber-200/70'
    : 'bg-gradient-to-br from-primary/10 to-emerald-100/70 text-primary border-primary/20';

  const roleLabel =
    provider.provider_type === 'nurse'
      ? 'Nurse'
      : provider.provider_type === 'midwife'
      ? 'Midwife'
      : 'Doctor';

  const uniqueModes = Array.from(
    new Set((provider.services || []).map((s) => s.consultation_type?.toLowerCase()).filter(Boolean))
  );

  return (
    <article className="group bg-white rounded-2xl border border-border hover:border-primary/40 shadow-sm hover:shadow-lg hover:shadow-slate-900/5 transition-all duration-200 flex flex-col justify-between overflow-hidden">
      {/* Top Content */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col">
        {/* Header Row */}
        <div className="flex items-start gap-4 mb-4">
          <div className="relative shrink-0">
            <div
              className={`w-16 h-16 rounded-2xl border flex items-center justify-center font-bold text-xl overflow-hidden ${avatarColors}`}
            >
              {provider.profile_photo_url ? (
                <img
                  src={provider.profile_photo_url}
                  alt={provider.full_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                provider.full_name?.charAt(0) || 'P'
              )}
            </div>
            <span
              title={`Verified ${roleLabel}`}
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white shadow-sm border border-border flex items-center justify-center"
            >
              <ShieldCheck size={14} className="text-primary" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-text-primary leading-snug truncate group-hover:text-primary transition-colors">
                {provider.full_name}
              </h2>
              {provider.avg_rating ? (
                <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-full shrink-0">
                  <Star size={11} className="fill-amber-500 text-amber-500" />
                  {provider.avg_rating}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full shrink-0">
                  New
                </span>
              )}
            </div>

            <p className="text-sm font-semibold text-primary mt-0.5 truncate">
              {provider.speciality || roleLabel}
            </p>
            {provider.qualifications && (
              <p className="text-xs text-text-secondary mt-0.5 truncate">
                {provider.qualifications}
              </p>
            )}
          </div>
        </div>

        {/* Meta Pills */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-text-secondary mb-3.5">
          {provider.practice_location && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={13} className="text-slate-400" />
              {provider.practice_location}
            </span>
          )}
          {typeof provider.years_of_experience === 'number' && provider.years_of_experience > 0 && (
            <span className="inline-flex items-center gap-1">
              <Briefcase size={13} className="text-slate-400" />
              {provider.years_of_experience} yrs exp
            </span>
          )}
          {provider.rating_count ? (
            <span className="text-text-secondary/80">
              {provider.rating_count} {provider.rating_count === 1 ? 'review' : 'reviews'}
            </span>
          ) : null}
        </div>
        <p className="text-xs font-semibold text-primary mb-3">
          {provider.next_available_at
            ? `Next available: ${formatAppointmentDateTime(provider.next_available_at)}`
            : 'No available slots in the next 14 days'}
        </p>

        {/* Bio */}
        <p className="text-sm text-text-secondary line-clamp-2 leading-relaxed mb-4">
          {provider.biography || `Verified Medlud ${roleLabel.toLowerCase()} offering transparent online consultations.`}
        </p>

        {/* Consultation Modes & Services */}
        <div className="mt-auto space-y-2.5">
          {uniqueModes.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {uniqueModes.includes('video') && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[11px] font-semibold">
                  <Video size={11} /> Video
                </span>
              )}
              {uniqueModes.includes('audio') && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                  <Phone size={11} /> Audio
                </span>
              )}
              {uniqueModes.includes('chat') && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[11px] font-semibold">
                  <MessageSquare size={11} /> Chat
                </span>
              )}
            </div>
          )}

          {provider.services && provider.services.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {provider.services.slice(0, 2).map((s) => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-50 border border-border text-xs font-medium text-text-primary max-w-full"
                >
                  <span className="truncate max-w-[140px]">{s.service_name}</span>
                  <span className="text-primary font-semibold shrink-0">
                    ₦{(Number(s.promo_price_ngn) > 0 ? Number(s.promo_price_ngn) : Number(s.price_ngn)).toLocaleString()}
                  </span>
                </span>
              ))}
              {provider.services.length > 2 && (
                <span className="inline-flex items-center px-2 py-1 rounded-lg bg-gray-50 text-xs font-medium text-text-secondary">
                  +{provider.services.length - 2} more
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer Action Bar */}
      <div className="px-5 sm:px-6 py-4 bg-gray-50/70 border-t border-border flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wide text-text-secondary block">
            Starting from
          </span>
          <span className="text-lg font-extrabold text-text-primary">
            {provider.min_price_ngn !== null
              ? `₦${Number(provider.min_price_ngn).toLocaleString()}`
              : 'Contact'}
          </span>
        </div>
        <Link href={`/doctors/${provider.slug}`}>
          <Button
            variant="primary"
            size="sm"
            className="rounded-xl px-4 py-2 shadow-sm shadow-primary/15 flex items-center gap-1.5"
          >
            View &amp; Book <ArrowUpRight size={15} />
          </Button>
        </Link>
      </div>
    </article>
  );
};

export const ProviderCardSkeleton: React.FC = () => (
  <div className="bg-white rounded-2xl border border-border overflow-hidden animate-pulse">
    <div className="p-6 space-y-4">
      <div className="flex items-start gap-4">
        <div className="w-16 h-16 rounded-2xl bg-slate-200 shrink-0" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-4 bg-slate-200 rounded w-3/4" />
          <div className="h-3.5 bg-slate-100 rounded w-1/2" />
          <div className="h-3 bg-slate-100 rounded w-1/3" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-5/6" />
      </div>
      <div className="flex gap-2">
        <div className="h-6 bg-slate-100 rounded-lg w-24" />
        <div className="h-6 bg-slate-100 rounded-lg w-28" />
      </div>
    </div>
    <div className="px-6 py-4 bg-gray-50 border-t border-border flex items-center justify-between">
      <div className="space-y-1.5">
        <div className="h-2.5 bg-slate-200 rounded w-16" />
        <div className="h-5 bg-slate-200 rounded w-20" />
      </div>
      <div className="h-9 bg-slate-200 rounded-xl w-28" />
    </div>
  </div>
);
