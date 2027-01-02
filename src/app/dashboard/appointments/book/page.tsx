'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { getWatDateString, formatTime12h } from '@/utils/dateUtils';
import {
  ShieldCheck,
  Calendar,
  Clock,
  ArrowLeft,
  Stethoscope,
  Video,
  Phone,
  MessageSquare,
  Lock,
  Loader2,
  AlertCircle,
  Zap,
} from 'lucide-react';

interface TimeSlot {
  time: string;
  label: string;
  iso: string;
  available: boolean;
  reason: 'past' | 'booked' | null;
}

interface NextDateItem {
  date: string;
  day_name: string;
  short_label: string;
  enabled: boolean;
}

function BookConsultationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const providerId = searchParams.get('providerId');
  const serviceId = searchParams.get('serviceId');
  const linkToken = searchParams.get('linkToken');
  const immediateParam = searchParams.get('immediate') === '1';

  const [practice, setPractice] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [service, setService] = useState<any>(null);
  const [linkDetails, setLinkDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const isImmediateLink = Boolean(linkDetails?.is_immediate || (linkToken && immediateParam));

  const [selectedDate, setSelectedDate] = useState<string>(() => getWatDateString());
  const [nextDates, setNextDates] = useState<NextDateItem[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotWindow, setSlotWindow] = useState<{ start: string; end: string } | null>(null);
  const [dayEnabled, setDayEnabled] = useState<boolean>(true);
  const [dayName, setDayName] = useState<string>('');
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [selectedSlotIso, setSelectedSlotIso] = useState<string>('');
  const [selectedSlotLabel, setSelectedSlotLabel] = useState<string>('');
  const [autoPickedInitialDate, setAutoPickedInitialDate] = useState<boolean>(false);

  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!providerId) {
        setLoading(false);
        return;
      }
      const [res, linkRes] = await Promise.all([
        fetch(`/api/practice?providerId=${providerId}`),
        linkToken
          ? fetch(`/api/consultation-links?token=${encodeURIComponent(linkToken)}`, { cache: 'no-store' })
          : Promise.resolve(null),
      ]);
      const data = await res.json();
      setPractice(data.practice || null);
      const publishedServices = (data.services || []).filter(
        (s: any) => s.is_published && s.is_enabled
      );
      setServices(publishedServices);
      if (serviceId && data.services) {
        const found = data.services.find((s: any) => s.id === serviceId);
        setService(found || publishedServices[0] || null);
      } else if (publishedServices.length > 0) {
        setService(publishedServices[0]);
      }
      if (linkRes && linkRes.ok) {
        const lnkData = await linkRes.json();
        if (lnkData?.link) {
          setLinkDetails(lnkData.link);
          // If this link was already paid, take the patient straight to their live session
          if (lnkData.link.payment_status === 'paid' && lnkData.link.appointment_id) {
            router.replace(`/dashboard/telemedicine/session/${lnkData.link.appointment_id}`);
            return;
          }
        }
      }
      setLoading(false);
    };
    load();
  }, [providerId, serviceId, linkToken, router]);

  useEffect(() => {
    if (!providerId || !selectedDate || !service || isImmediateLink) return;
    let cancelled = false;

    const loadSlots = async () => {
      setLoadingSlots(true);
      setSelectedSlotIso('');
      setSelectedSlotLabel('');
      try {
        const res = await fetch(
          `/api/practice/slots?providerId=${encodeURIComponent(providerId)}&date=${encodeURIComponent(
            selectedDate
          )}&serviceId=${encodeURIComponent(service.id)}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok) {
          setSlots([]);
          setDayEnabled(false);
          return;
        }

        const fetchedNextDates: NextDateItem[] = Array.isArray(data.next_dates)
          ? data.next_dates
          : [];
        setNextDates(fetchedNextDates);
        setDayName(data.day_name || '');
        setDayEnabled(Boolean(data.day_enabled));
        setSlotWindow(data.window || null);
        const fetchedSlots: TimeSlot[] = Array.isArray(data.slots) ? data.slots : [];
        setSlots(fetchedSlots);

        // On first load, if today is closed or has no remaining open slots, auto-jump to the next open day
        if (!autoPickedInitialDate) {
          setAutoPickedInitialDate(true);
          const hasOpenToday = fetchedSlots.some((s) => s.available);
          if (!hasOpenToday) {
            const firstOpen = fetchedNextDates.find(
              (d) => d.enabled && d.date > selectedDate
            );
            if (firstOpen) {
              setSelectedDate(firstOpen.date);
            }
          }
        }
      } catch {
        if (!cancelled) {
          setSlots([]);
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    };

    loadSlots();
    return () => {
      cancelled = true;
    };
  }, [providerId, selectedDate, service?.id, service?.duration_minutes, autoPickedInitialDate, isImmediateLink]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      const nextUrl = `/dashboard/appointments/book?${searchParams.toString()}`;
      router.push(`/login?redirectTo=${encodeURIComponent(nextUrl)}`);
      return;
    }
    if (!practice || !service) return;
    if (!isImmediateLink && !selectedSlotIso) {
      setError('Please select an available time slot before continuing.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      };

      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider_id: practice.provider_id,
          service_id: service.id,
          date: isImmediateLink ? new Date().toISOString() : selectedSlotIso,
          reason,
          link_token: linkToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Booking failed');

      const appointmentId = data.appointment.id;

      // Redirect straight back to the paid session room so the client immediately sees confirmation + countdown/Join Session
      const payRes = await fetch('/api/payments/initialize', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          email: user.email,
          purpose: 'appointment_payment',
          redirect_path: `/dashboard/telemedicine/session/${appointmentId}?payment=verify`,
          metadata: {
            user_id: user.id,
            appointment_id: appointmentId,
            provider_id: practice.provider_id,
            service_id: service.id,
            duration_minutes: data.duration_minutes || Number(service.duration_minutes) || 20,
          },
        }),
      });
      const payData = await payRes.json();
      const checkoutUrl = payData?.authorization_url || payData?.link || payData?.data?.link;
      if (!payRes.ok || !checkoutUrl) {
        throw new Error(
          payData?.error ||
            'Your booking was saved as awaiting payment, but we could not start checkout. Please try again from your appointment page.'
        );
      }

      window.location.href = checkoutUrl;
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="max-w-4xl mx-auto p-6 mt-6">
        <div className="h-80 bg-white rounded-3xl border border-border animate-pulse" />
      </div>
    );
  }

  if (!providerId || !practice) {
    return (
      <div className="max-w-xl mx-auto p-8 mt-12 bg-white rounded-3xl border border-border text-center space-y-4 shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
          <Stethoscope size={32} />
        </div>
        <h1 className="text-xl font-bold text-text-primary">Select a Healthcare Provider First</h1>
        <p className="text-sm text-text-secondary">
          Medlud consultations are booked directly with verified doctors, nurses, and midwives from their digital practice.
        </p>
        <Link href="/find-doctor">
          <Button variant="primary" className="rounded-xl px-6">
            Browse Verified Providers
          </Button>
        </Link>
      </div>
    );
  }

  const mode = service?.consultation_type?.toLowerCase();
  const effectivePrice =
    service?.promo_price_ngn && Number(service.promo_price_ngn) > 0
      ? Number(service.promo_price_ngn)
      : Number(service?.price_ngn || 0);
  const availableSlotsCount = slots.filter((s) => s.available).length;
  const formattedSelectedDate = selectedDate
    ? new Date(`${selectedDate}T12:00:00+01:00`).toLocaleDateString('en-NG', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Lagos',
      })
    : '';

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-20">
      <Link
        href={`/doctors/${practice.slug}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary transition-colors"
      >
        <ArrowLeft size={15} /> Back to Provider Profile
      </Link>

      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
          Book Consultation
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Pick one of {practice.full_name}&apos;s available dates and time slots (WAT / GMT+1).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form */}
        <form
          onSubmit={handleConfirmBooking}
          className="lg:col-span-7 bg-white rounded-3xl border border-border p-6 sm:p-7 shadow-sm space-y-6"
        >
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Optional service switcher when provider has multiple published services */}
          {services.length > 1 && (
            <div>
              <label className="block text-sm font-bold text-text-primary mb-2">
                Consultation Service
              </label>
              <select
                value={service?.id || ''}
                onChange={(e) => {
                  const found = services.find((s) => s.id === e.target.value);
                  if (found) setService(found);
                }}
                className="w-full px-4 py-3 rounded-xl border border-border bg-gray-50/60 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.service_name} ({s.consultation_type}, {s.duration_minutes} mins) — ₦
                    {Number(s.price_ngn).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isImmediateLink ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Zap size={18} />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-emerald-950">
                  Immediate Consultation
                </h2>
                <p className="text-xs sm:text-sm text-emerald-800 leading-relaxed">
                  {practice.full_name} has invited you to start right away. No slot selection needed — as soon as your payment is confirmed, you&apos;ll be redirected straight into the live session room.
                </p>
              </div>
            </div>
          ) : (
            <>
          {/* Date Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
                <Calendar size={15} className="text-primary" /> 1. Choose Date *
              </label>
              <input
                type="date"
                required
                min={getWatDateString()}
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setAutoPickedInitialDate(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-border bg-gray-50 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>

            {nextDates.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                {nextDates.map((d) => {
                  const active = d.date === selectedDate;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      disabled={!d.enabled}
                      onClick={() => {
                        setSelectedDate(d.date);
                        setAutoPickedInitialDate(true);
                      }}
                      className={`shrink-0 px-3 py-2 rounded-xl border text-center transition-all min-w-[82px] ${
                        active
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : d.enabled
                          ? 'bg-white border-border text-text-primary hover:border-primary/50 hover:bg-emerald-50/40'
                          : 'bg-gray-50 border-border text-gray-400 cursor-not-allowed line-through'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase opacity-80">
                        {d.day_name.slice(0, 3)}
                      </div>
                      <div className="text-xs font-bold mt-0.5">
                        {d.short_label.split(',').slice(1).join('').trim() || d.date.slice(5)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Time Slot Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
                <Clock size={15} className="text-primary" /> 2. Choose Time Slot (WAT) *
              </label>
              {slotWindow && dayEnabled && (
                <span className="text-[11px] font-medium text-text-secondary">
                  {formatTime12h(slotWindow.start)} – {formatTime12h(slotWindow.end)}
                </span>
              )}
            </div>

            {loadingSlots ? (
              <div className="py-8 flex items-center justify-center gap-2 text-sm text-text-secondary bg-gray-50 rounded-2xl border border-border">
                <Loader2 size={16} className="animate-spin text-primary" /> Loading available slots...
              </div>
            ) : !dayEnabled ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
                {practice.full_name} is not available on <strong>{dayName || 'this day'}s</strong>. Please pick one of the open dates above.
              </div>
            ) : slots.length === 0 || availableSlotsCount === 0 ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
                No open time slots remain for <strong>{formattedSelectedDate}</strong>. Please choose another date.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {slots.map((slot) => {
                  const isSelected = selectedSlotIso === slot.iso;
                  return (
                    <button
                      key={slot.iso}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => {
                        setSelectedSlotIso(slot.iso);
                        setSelectedSlotLabel(slot.label);
                        setError(null);
                      }}
                      className={`px-2.5 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                        isSelected
                          ? 'bg-primary text-white border-primary shadow-sm ring-2 ring-primary/20'
                          : slot.available
                          ? 'bg-white text-text-primary border-border hover:border-primary hover:bg-emerald-50/50'
                          : 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed line-through'
                      }`}
                    >
                      <div>{slot.label}</div>
                      {slot.reason === 'booked' && (
                        <div className="text-[9px] font-semibold no-underline mt-0.5 text-red-400">
                          Booked
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
            </>
          )}

          <div>
            <label className="block text-sm font-bold text-text-primary mb-2">
              Reason for Consultation *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly describe your symptoms, questions, or reason for this visit..."
              className="w-full px-4 py-3 rounded-xl border border-border bg-gray-50/60 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={submitting || !service || (Boolean(user) && !isImmediateLink && !selectedSlotIso)}
            className="w-full rounded-xl py-3.5 text-sm sm:text-base font-bold shadow-md shadow-primary/20"
          >
            {submitting
              ? 'Preparing Secure Checkout...'
              : user
              ? isImmediateLink
                ? `Pay ₦${effectivePrice.toLocaleString()} & Join Now`
                : `Confirm & Pay ₦${effectivePrice.toLocaleString()}`
              : 'Log In to Complete Booking'}
          </Button>

          <p className="text-xs text-text-secondary flex items-center justify-center gap-1.5 pt-1">
            <Lock size={13} className="text-primary" /> Secure payment powered by Paystack
          </p>
        </form>

        {/* Right: Sticky Summary Card */}
        <aside className="lg:col-span-5 bg-white rounded-3xl border border-border p-6 shadow-sm space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center gap-3.5 pb-4 border-b border-border">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl shrink-0 overflow-hidden border border-primary/20">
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
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-bold text-text-primary truncate">{practice.full_name}</h2>
                <ShieldCheck size={16} className="text-primary shrink-0" />
              </div>
              <p className="text-sm text-primary font-medium truncate">{practice.speciality}</p>
            </div>
          </div>

          {service ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary">Service</span>
                <span className="font-semibold text-text-primary text-right">{service.service_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Mode</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary text-xs font-bold uppercase">
                  {mode === 'video' && <Video size={12} />}
                  {(mode === 'audio' || mode === 'voice') && <Phone size={12} />}
                  {mode === 'chat' && <MessageSquare size={12} />}
                  {service.consultation_type || 'Online'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Duration</span>
                <span className="font-medium text-text-primary flex items-center gap-1">
                  <Clock size={14} className="text-slate-400" /> {service.duration_minutes} mins
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary">Selected Slot</span>
                <span className="font-semibold text-text-primary text-right">
                  {isImmediateLink
                    ? 'Immediate (joins right after payment)'
                    : selectedSlotLabel
                    ? `${formattedSelectedDate}, ${selectedSlotLabel} (WAT)`
                    : 'Not selected yet'}
                </span>
              </div>

              <div className="pt-4 mt-4 border-t border-border flex items-baseline justify-between">
                <span className="text-sm font-bold text-text-primary">Total Fee</span>
                <span className="text-2xl font-extrabold text-primary">
                  ₦{effectivePrice.toLocaleString()}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-sm text-red-600">No published service selected.</div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function BookConsultationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-text-secondary">Loading...</div>}>
      <BookConsultationContent />
    </Suspense>
  );
}
