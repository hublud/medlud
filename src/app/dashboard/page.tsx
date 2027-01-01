'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import {
  Stethoscope,
  Calendar,
  Clock,
  Video,
  Phone,
  MessageSquare,
  Bell,
  User,
  FileText,
  Pill,
  FlaskConical,
  Scan,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Link2,
  Download,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { formatAppointmentDateTime } from '@/utils/dateUtils';

export default function PatientDashboardPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [inviteInput, setInviteInput] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const paymentVerifyRef = React.useRef(false);

  // Fallback: if Paystack redirects back to /dashboard with reference/trxref, verify and send client straight to the paid session
  useEffect(() => {
    if (typeof window === 'undefined' || paymentVerifyRef.current) return;
    const urlParams = new URLSearchParams(window.location.search);
    const txRef = urlParams.get('trxref') || urlParams.get('reference') || urlParams.get('tx_ref');
    if (!txRef) return;

    paymentVerifyRef.current = true;
    setVerifyingPayment(true);
    (async () => {
      try {
        const res = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: txRef }),
        });
        const data = await res.json();
        const targetId = data?.appointment_id || data?.consultation_id;
        if (res.ok && targetId) {
          router.replace(`/dashboard/telemedicine/session/${targetId}`);
          return;
        }
        window.history.replaceState({}, '', '/dashboard');
      } catch (err) {
        console.error('Dashboard fallback payment verify error:', err);
      } finally {
        setVerifyingPayment(false);
      }
    })();
  }, [router]);

  const handleOpenInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inviteInput.trim();
    if (!raw) return;
    const match = raw.match(/\/c\/([a-zA-Z0-9_-]+)/);
    const token = match ? match[1] : raw;
    router.push(`/c/${token}`);
  };

  useEffect(() => {
    const loadConsultations = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError(false);
      try {
        const { data, error } = await (supabase as any)
          .from('appointments')
          .select('*')
          .eq('user_id', user.id)
          .order('date', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false });
        if (error) throw error;
        const all = data || [];
        const upcomingStatuses = ['pending', 'confirmed', 'scheduled', 'awaiting_payment', 'in_progress', 'active'];
        const completed = all.filter((a: any) => (a.status || '').toLowerCase() === 'completed');
        setUpcoming(all.filter((a: any) => upcomingStatuses.includes((a.status || '').toLowerCase()))
          .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime()));
        setCompletedCount(completed.length);
        setRecent(completed.slice(0, 5));
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };

    loadConsultations();
  }, [user, reloadCount]);

  const patientName = profile?.first_name || profile?.full_name?.split(' ')[0] || 'Patient';
  const medId = (profile as any)?.med_id || 'PENDING';

  return (
    <div className="min-h-screen bg-background pb-20 overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-7">
        {verifyingPayment && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 text-sm font-medium flex items-center gap-2.5">
            <span className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin shrink-0" />
            Confirming your payment and opening your consultation session...
          </div>
        )}
        {/* HERO WELCOME BANNER */}
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-primary to-teal-600 text-white p-6 sm:p-8 shadow-lg shadow-primary/15">
          <div className="pointer-events-none absolute -top-16 -right-16 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/4 w-64 h-64 rounded-full bg-emerald-300/15 blur-3xl" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-emerald-50 text-[11px] font-mono font-semibold border border-white/20">
                <ShieldCheck size={13} /> MED ID: {medId}
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight pt-1">
                Hello, {patientName}
              </h1>
              <p className="text-sm text-emerald-50/90 max-w-lg">
                Find healthcare professionals and manage your online consultations.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/dashboard/appointments"
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/20 text-white transition-colors"
                title="Appointments & Notifications"
              >
                <Bell size={18} />
              </Link>
              <Link
                href="/dashboard/profile"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-primary text-sm font-bold shadow-sm hover:bg-emerald-50 transition-colors"
              >
                <User size={16} />
                <span>Profile</span>
              </Link>
            </div>
          </div>

          {/* Mini KPI Strip */}
          <div className="relative z-10 grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-white/20">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80 font-semibold">Upcoming</p>
              <p className="text-xl sm:text-2xl font-extrabold mt-0.5">{upcoming.length}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80 font-semibold">Completed</p>
              <p className="text-xl sm:text-2xl font-extrabold mt-0.5">{completedCount}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80 font-semibold">History</p>
              <Link href="/dashboard/patient/consultations" className="text-sm sm:text-base font-bold mt-1 inline-flex items-center gap-1">
                View consultations <ChevronRight size={15} />
              </Link>
            </div>
          </div>
        </header>

        {/* PRIMARY ACTIONS */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-primary/40 hover:shadow-md transition-all">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Stethoscope size={24} />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-primary mb-0.5">
                  <Sparkles size={11} /> Instant Booking
                </span>
                <h2 className="text-base sm:text-lg font-bold text-text-primary">
                  Find a Doctor, Nurse, or Midwife
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary mt-1">
                  Compare verified providers by speciality, fee, and consultation mode.
                </p>
              </div>
            </div>
            <Link href="/find-doctor" className="shrink-0 w-full sm:w-auto">
              <Button
                variant="primary"
                className="w-full sm:w-auto rounded-xl min-h-[44px] px-5 flex items-center justify-center gap-2 shadow-sm shadow-primary/20"
              >
                Find a Doctor <ArrowRight size={16} />
              </Button>
            </Link>
          </div>

          <form
            onSubmit={handleOpenInvite}
            className="lg:col-span-5 bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary">
              <Link2 size={15} className="text-primary shrink-0" />
              Have a Consultation Link?
            </div>
            <div className="flex gap-2">
              <input
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste link or code..."
                className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border border-border bg-gray-50/70 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
              />
              <Button type="submit" variant="outline" size="sm" className="shrink-0 rounded-xl min-h-[42px] px-4">
                Open
              </Button>
            </div>
          </form>
        </section>

        {loadError && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Consultations could not be loaded.{' '}
            <button className="font-semibold underline" onClick={() => setReloadCount((n) => n + 1)}>Try again</button>
          </div>
        )}
        {/* UPCOMING CONSULTATIONS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary tracking-tight">Upcoming Consultations</h2>
            <Link
              href="/dashboard/patient/consultations"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              View All <ChevronRight size={15} />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <div key={i} className="bg-white rounded-2xl border border-border p-6 h-40 animate-pulse" />
              ))}
            </div>
          ) : upcoming.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-border p-10 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <Calendar size={26} />
              </div>
              <h3 className="text-base font-bold text-text-primary">
                No upcoming consultations yet
              </h3>
              <p className="text-sm text-text-secondary max-w-md mx-auto">
                Find a verified healthcare professional and book your first video, audio, or chat consultation.
              </p>
              <div className="pt-2">
                <Link href="/find-doctor">
                  <Button variant="primary" size="sm" className="rounded-xl px-5">
                    Find a Doctor
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcoming.map((apt) => {
                const isUnpaid =
                  (apt.status || '').toLowerCase() === 'awaiting_payment' ||
                  (apt.payment_status || '').toLowerCase() === 'unpaid';
                const mode = (apt.type || '').toLowerCase();
                return (
                  <div
                    key={apt.id}
                    className="bg-white rounded-2xl border border-border hover:border-primary/40 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            mode === 'video'
                              ? 'bg-sky-50 text-sky-700'
                              : mode === 'audio'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {mode === 'video' ? (
                            <Video size={18} />
                          ) : mode === 'audio' ? (
                            <Phone size={18} />
                          ) : (
                            <MessageSquare size={18} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-text-primary text-sm sm:text-base break-words">
                            {apt.title || 'Medical Consultation'}
                          </h3>
                          <p className="text-xs text-text-secondary capitalize mt-0.5">
                            {apt.type || 'Consultation'}
                            {apt.duration_minutes ? ` • ${apt.duration_minutes} mins` : ''}
                          </p>
                          {apt.date && (
                            <p className="text-xs text-text-secondary flex items-center gap-1 mt-1.5">
                              <Clock size={12} className="shrink-0" /> {formatAppointmentDateTime(apt.date)}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                          isUnpaid
                            ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                        }`}
                      >
                        {isUnpaid ? 'Awaiting Payment' : apt.status || 'Confirmed'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border">
                      <Link href={`/dashboard/appointments/${apt.id}`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full rounded-xl min-h-[40px]">
                          View Details
                        </Button>
                      </Link>
                      {isUnpaid ? (
                        <Link href={`/dashboard/appointments/${apt.id}`} className="w-full">
                          <Button variant="primary" size="sm" className="w-full rounded-xl min-h-[40px]">
                            Pay Now
                          </Button>
                        </Link>
                      ) : (
                        <Link href={`/dashboard/telemedicine/session/${apt.id}`} className="w-full">
                          <Button variant="primary" size="sm" className="w-full rounded-xl min-h-[40px]">
                            Join Session
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RECENT CONSULTATIONS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary tracking-tight">Recent Consultations</h2>
            <Link
              href="/dashboard/patient/consultations"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              View All <ChevronRight size={15} />
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="bg-white rounded-2xl border border-border p-6 text-sm text-text-secondary text-center">
              Your completed consultations and visit summaries will appear here.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm overflow-hidden">
              {recent.map((apt) => (
                <div
                  key={apt.id}
                  className="p-4 flex items-center justify-between gap-4 hover:bg-gray-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-primary flex items-center justify-center shrink-0">
                      <CheckCircle2 size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-text-primary truncate">
                        {apt.title || 'Completed Consultation'}
                      </div>
                      <div className="text-xs text-text-secondary">
                        {apt.date ? formatAppointmentDateTime(apt.date) : 'Completed'} •{' '}
                        <span className="capitalize">{apt.type || 'Consultation'}</span>
                      </div>
                    </div>
                  </div>
                  <Link href={`/dashboard/appointments/${apt.id}`} className="shrink-0">
                    <Button variant="outline" size="sm" className="rounded-xl">
                      View Summary
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
