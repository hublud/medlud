'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, Calendar, Clock, ArrowLeft, Stethoscope } from 'lucide-react';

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
      const { data: { session } } = await supabase.auth.getSession();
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

      // Initialize Flutterwave payment (server calculates authoritative price & duration)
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
    return <div className="p-8 text-center text-text-secondary">Loading booking details...</div>;
  }

  if (!providerId || !practice) {
    return (
      <div className="max-w-xl mx-auto p-6 mt-10 bg-white rounded-2xl border border-border text-center space-y-4 shadow-sm">
        <Stethoscope size={40} className="mx-auto text-primary" />
        <h1 className="text-xl font-bold text-text-primary">Select a Healthcare Provider First</h1>
        <p className="text-sm text-text-secondary">
          Medlud consultations are booked directly with verified doctors, nurses, and midwives from their digital practice.
        </p>
        <Link href="/find-doctor">
          <Button variant="primary">Browse Verified Providers</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
      <Link href={`/doctors/${practice.slug}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary">
        <ArrowLeft size={14} /> Back to Provider Profile
      </Link>

      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-4 pb-4 border-b border-border">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl shrink-0">
            {practice.full_name?.charAt(0) || 'D'}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-xl font-bold text-text-primary">{practice.full_name}</h1>
              <ShieldCheck size={16} className="text-primary" />
            </div>
            <p className="text-sm text-primary font-medium">{practice.speciality}</p>
          </div>
        </div>

        {service ? (
          <div className="bg-gray-50 rounded-xl p-4 border border-border space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-text-secondary">Service</span>
              <span className="font-semibold text-text-primary">{service.service_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Duration</span>
              <span className="font-medium text-text-primary flex items-center gap-1">
                <Clock size={14} /> {service.duration_minutes} mins
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-border text-base font-bold">
              <span>Consultation Fee</span>
              <span className="text-primary">₦{Number(service.price_ngn).toLocaleString()}</span>
            </div>
          </div>
        ) : (
          <div className="text-sm text-red-600">No published service selected.</div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleConfirmBooking} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">
              <Calendar size={14} className="inline mr-1" /> Select Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">
              Reason for Consultation *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly describe your symptoms or reason for this consultation..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm"
            />
          </div>

          <Button type="submit" variant="primary" disabled={submitting || !service} className="w-full py-3">
            {submitting
              ? 'Confirming Booking...'
              : user
              ? `Confirm & Pay ₦${service ? Number(service.price_ngn).toLocaleString() : '0'}`
              : 'Log In to Complete Booking'}
          </Button>
        </form>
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
