import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { formatTime12h } from '@/utils/dateUtils';
import {
  ShieldCheck,
  MapPin,
  Clock,
  Video,
  Phone,
  MessageSquare,
  Calendar,
  ArrowLeft,
  Star,
  Briefcase,
  Award,
  CheckCircle2,
} from 'lucide-react';

export default async function PublicPracticePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const { data: practice } = await (supabase as any)
    .from('provider_practices')
    .select('*')
    .eq('slug', slug)
    .eq('is_verified', true)
    .eq('is_published', true)
    .maybeSingle();

  if (!practice) {
    notFound();
  }

  const [{ data: services }, { data: ratings }] = await Promise.all([
    (supabase as any)
      .from('provider_services')
      .select('*')
      .eq('provider_id', practice.provider_id)
      .eq('is_published', true)
      .eq('is_enabled', true)
      .eq('is_admin_approved', true)
      .order('price_ngn', { ascending: true }),
    (supabase as any)
      .from('staff_ratings')
      .select('rating')
      .eq('staff_id', practice.provider_id),
  ]);

  const ratingCount = ratings?.length || 0;
  const avgRating =
    ratingCount > 0
      ? Math.round(
          (ratings.reduce((s: number, r: any) => s + Number(r.rating), 0) / ratingCount) * 10
        ) / 10
      : null;

  const roleLabel =
    practice.provider_type === 'doctor'
      ? 'Doctor'
      : practice.provider_type === 'midwife'
      ? 'Midwife'
      : 'Nurse';

  const regulatoryLabel = practice.provider_type === 'doctor' ? 'MDCN Verified' : 'NMCN Verified';
  const minPrice =
    services && services.length > 0
      ? Math.min(...services.map((s: any) => Number(s.price_ngn)))
      : null;

  const backHref = practice.provider_type === 'nurse' ? '/find-nurse' : '/find-doctor';

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-6">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary transition-colors"
        >
          <ArrowLeft size={16} /> Back to {practice.provider_type === 'nurse' ? 'Nurses' : 'Marketplace'}
        </Link>

        {/* Hero Profile Card */}
        <div className="bg-white rounded-3xl border border-border overflow-hidden shadow-sm">
          {/* Decorative Cover Banner */}
          <div className="h-28 sm:h-36 bg-gradient-to-r from-emerald-800 via-primary to-teal-600 relative overflow-hidden">
            <div className="pointer-events-none absolute -top-12 -right-12 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute bottom-0 left-1/3 w-40 h-40 rounded-full bg-emerald-300/15 blur-2xl" />
            <div className="absolute top-4 right-4 sm:top-5 sm:right-6 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 backdrop-blur-sm text-primary text-xs font-bold shadow-sm">
              <ShieldCheck size={14} /> {regulatoryLabel}
            </div>
          </div>

          <div className="px-6 sm:px-8 pb-7">
            {/* Overlapping Avatar & Identity */}
            <div className="flex flex-col sm:flex-row gap-5 items-start -mt-12 sm:-mt-14 mb-6 relative z-10">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white p-1.5 shadow-lg border border-border shrink-0">
                <div className="w-full h-full rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-3xl overflow-hidden">
                  {practice.profile_photo_url ? (
                    <img
                      src={practice.profile_photo_url}
                      alt={practice.full_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    practice.full_name?.charAt(0) || 'D'
                  )}
                </div>
              </div>

              <div className="flex-1 pt-1 sm:pt-14">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
                    {practice.full_name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary">
                    <CheckCircle2 size={13} /> Verified {roleLabel}
                  </span>
                </div>
                <p className="text-base font-semibold text-primary mt-1">{practice.speciality}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-text-secondary mt-2">
                  {practice.qualifications && (
                    <span className="inline-flex items-center gap-1.5">
                      <Award size={14} className="text-slate-400" /> {practice.qualifications}
                    </span>
                  )}
                  {practice.practice_location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={14} className="text-slate-400" /> {practice.practice_location}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-border">
              <div className="p-3.5 rounded-2xl bg-gray-50 border border-border/70">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                  <Briefcase size={12} /> Experience
                </span>
                <p className="text-lg font-extrabold text-text-primary mt-1">
                  {practice.years_of_experience || 0} yrs
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-gray-50 border border-border/70">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                  <Star size={12} /> Rating
                </span>
                <p className="text-lg font-extrabold text-text-primary mt-1">
                  {avgRating ? `${avgRating} (${ratingCount})` : 'New'}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-gray-50 border border-border/70">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                  <Calendar size={12} /> Services
                </span>
                <p className="text-lg font-extrabold text-text-primary mt-1">
                  {services?.length || 0}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-primary/20">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Starting Fee
                </span>
                <p className="text-lg font-extrabold text-primary mt-1">
                  {minPrice !== null ? `₦${minPrice.toLocaleString()}` : 'Contact'}
                </p>
              </div>
            </div>

            {practice.biography && (
              <div className="mt-6 pt-6 border-t border-border">
                <h2 className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2">
                  About {practice.full_name}
                </h2>
                <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed">
                  {practice.biography}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Available Hours Preview */}
        {Array.isArray(practice.checklist_progress?.availability) &&
          practice.checklist_progress.availability.some((d: any) => d.enabled) && (
            <div className="bg-white rounded-3xl border border-border p-6 sm:p-8 shadow-sm">
              <h2 className="text-lg sm:text-xl font-bold text-text-primary flex items-center gap-2 mb-4">
                <Calendar size={18} className="text-primary" /> Available Consultation Hours (WAT)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {practice.checklist_progress.availability
                  .filter((d: any) => d.enabled)
                  .map((d: any) => (
                    <div
                      key={d.day}
                      className="rounded-2xl border border-border bg-emerald-50/40 px-3.5 py-3 text-sm"
                    >
                      <div className="font-bold text-text-primary">{d.day}</div>
                      <div className="text-xs text-primary font-medium mt-0.5">
                        {formatTime12h(d.start)} – {formatTime12h(d.end)}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

        {/* Rate Card & Booking */}
        <div className="bg-white rounded-3xl border border-border p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight">
                Consultation Rate Card
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Transparent upfront pricing. Select a consultation option to book your slot.
              </p>
            </div>
          </div>

          {!services || services.length === 0 ? (
            <div className="p-8 rounded-2xl bg-gray-50 border border-dashed border-border text-center">
              <p className="text-sm text-text-secondary">
                No published consultation services available at the moment.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {services.map((svc: any) => {
                const mode = svc.consultation_type?.toLowerCase();
                const modeStyle =
                  mode === 'video'
                    ? 'bg-sky-50 text-sky-700 border-sky-200/70'
                    : mode === 'audio'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                    : 'bg-amber-50 text-amber-700 border-amber-200/70';

                return (
                  <div
                    key={svc.id}
                    className="group p-5 rounded-2xl border border-border bg-white hover:border-primary/40 hover:shadow-md transition-all flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase px-2.5 py-1 rounded-lg border ${modeStyle}`}
                        >
                          {mode === 'video' && <Video size={13} />}
                          {mode === 'audio' && <Phone size={13} />}
                          {mode === 'chat' && <MessageSquare size={13} />}
                          {svc.consultation_type}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary bg-gray-100 px-2.5 py-1 rounded-lg">
                          <Clock size={12} /> {svc.duration_minutes} mins
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-text-primary mt-3.5 group-hover:text-primary transition-colors">
                        {svc.service_name}
                      </h3>
                      {svc.description && (
                        <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                          {svc.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-border gap-3">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-text-secondary font-semibold block">
                          Fee
                        </span>
                        <span className="text-xl font-extrabold text-text-primary">
                          ₦{Number(svc.price_ngn).toLocaleString()}
                        </span>
                      </div>
                      <Link
                        href={`/dashboard/appointments/book?providerId=${practice.provider_id}&serviceId=${svc.id}`}
                      >
                        <Button
                          variant="primary"
                          size="sm"
                          className="rounded-xl px-4 py-2.5 flex items-center gap-1.5 shadow-sm shadow-primary/20"
                        >
                          <Calendar size={14} /> Book Now
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
