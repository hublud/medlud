'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { toDateTimeLocalMin } from '@/utils/dateUtils';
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
} from 'lucide-react';

function BookConsultationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const providerId = searchParams.get('providerId');
  const serviceId = searchParams.get('serviceId');
  const linkToken = searchParams.get('linkToken');

  const [practice, setPractice] = useState<any>(null);
  const [service, setService] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!providerId) {
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/practice?providerId=${providerId}`);
      const data = await res.json();
      setPractice(data.practice || null);
      if (serviceId && data.services) {
        const found = data.services.find((s: any) => s.id === serviceId);
        setService(found || null);
      } else if (data.services?.length > 0) {
        setService(data.services[0]);
      }
      setLoading(false);
    };
    load();
  }, [providerId, serviceId]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      const nextUrl = `/dashboard/appointments/book?${searchParams.toString()}`;
      router.push(`/login?redirectTo=${encodeURIComponent(nextUrl)}`);
      return;
    }
    if (!practice || !service || !date) return;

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
          date: new Date(date).toISOString(),
          reason,
          link_token: linkToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Booking failed');

      const appointmentId = data.appointment.id;

      const payRes = await fetch('/api/payments/initialize', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          email: user.email,
          purpose: 'appointment_payment',
          redirect_path: `/dashboard/appointments/${appointmentId}?payment=verify`,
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
          Choose your preferred time and tell your provider briefly how they can help.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form */}
        <form
          onSubmit={handleConfirmBooking}
          className="lg:col-span-7 bg-white rounded-3xl border border-border p-6 sm:p-7 shadow-sm space-y-5"
        >
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="flex items-center gap-1.5 text-sm font-bold text-text-primary mb-2">
              <Calendar size={15} className="text-primary" /> Preferred Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              required
              min={toDateTimeLocalMin()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-border bg-gray-50/60 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
            />
            <p className="text-xs text-text-secondary mt-1.5">
              Times are displayed in West Africa Time (WAT / GMT+1).
            </p>
          </div>

          <div>
            <label className="block text-sm font-bold text-text-primary mb-2">
              Reason for Consultation *
            </label>
            <textarea
              rows={4}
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
            disabled={submitting || !service}
            className="w-full rounded-xl py-3.5 text-sm sm:text-base font-bold shadow-md shadow-primary/20"
          >
            {submitting
              ? 'Preparing Secure Checkout...'
              : user
              ? `Confirm & Pay ₦${service ? Number(service.price_ngn).toLocaleString() : '0'}`
              : 'Log In to Complete Booking'}
          </Button>

          <p className="text-xs text-text-secondary flex items-center justify-center gap-1.5 pt-1">
            <Lock size={13} className="text-primary" /> Secure payment powered by Flutterwave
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
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Service</span>
                <span className="font-semibold text-text-primary text-right">{service.service_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Mode</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary text-xs font-bold uppercase">
                  {mode === 'video' && <Video size={12} />}
                  {mode === 'audio' && <Phone size={12} />}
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

              <div className="pt-4 mt-4 border-t border-border flex items-baseline justify-between">
                <span className="text-sm font-bold text-text-primary">Total Fee</span>
                <span className="text-2xl font-extrabold text-primary">
                  ₦{Number(service.price_ngn).toLocaleString()}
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
