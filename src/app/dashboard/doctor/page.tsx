'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import {
  Calendar,
  Wallet,
  Users,
  CheckCircle2,
  Clock,
  Video,
  Phone,
  MessageSquare,
  Building2,
  Link2,
  CreditCard,
  ChevronRight,
  Stethoscope,
} from 'lucide-react';

export default function DoctorDashboardOverviewPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/practice?providerId=${user.id}`);
        if (res.ok) {
          const pracData = await res.json();
          const practice = pracData.practice;
          const services = pracData.services || [];
          const rawChecklist = practice?.checklist_progress || {};

          const isComplete =
            Boolean(practice?.speciality && practice?.qualifications && practice?.biography) &&
            Boolean(practice?.profile_photo_url) &&
            Boolean(practice?.is_verified) &&
            services.length > 0 &&
            services.some((s: any) => s.is_published) &&
            Boolean(rawChecklist.availability_set) &&
            Boolean(rawChecklist.page_reviewed) &&
            Boolean(practice?.is_published);

          if (!isComplete) {
            router.replace('/dashboard/doctor/my-practice');
            return;
          }
        }

        const { data } = await (supabase as any)
          .from('appointments')
          .select('*')
          .eq('doctor_id', user.id)
          .order('date', { ascending: true });
        setAppointments(data || []);
      } catch (err) {
        console.error('Error loading doctor dashboard:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user, router]);

  const queue = appointments.filter((a) =>
    ['pending', 'confirmed', 'scheduled', 'in_progress', 'active', 'awaiting_payment'].includes((a.status || '').toLowerCase())
  );
  const completed = appointments.filter((a) => (a.status || '').toLowerCase() === 'completed');
  const uniquePatients = new Set(appointments.map((a) => a.user_id).filter(Boolean)).size;
  const netEarnings = appointments
    .filter((a) => a.payment_status === 'paid' || (a.status || '').toLowerCase() === 'completed')
    .reduce((sum, a) => sum + (Number(a.provider_earnings_ngn) || 0), 0);

  const doctorName = profile?.full_name || 'Doctor';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 pb-20 overflow-x-hidden">
      {/* Dark Practice Header Banner */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-xl">
        <div className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="min-w-0 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-semibold border border-white/15">
              <Stethoscope size={13} /> Digital Practice Hub
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight break-words pt-1">
              Welcome back, Dr. {doctorName.replace(/^Dr\.?\s*/i, '')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Manage your consultation queue, patients, schedule, and practice earnings.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 w-full sm:w-auto shrink-0">
            <Link href="/dashboard/doctor/my-practice" className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                className="w-full rounded-xl min-h-[42px] bg-white/10 text-white border-white/25 hover:bg-white/20 flex items-center justify-center gap-1.5"
              >
                <Building2 size={15} /> My Practice
              </Button>
            </Link>
            <Link href="/dashboard/doctor/consultation-links" className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                className="w-full rounded-xl min-h-[42px] bg-white text-slate-900 border-white hover:bg-emerald-50 font-semibold flex items-center justify-center gap-1.5"
              >
                <Link2 size={15} /> Consult Link
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-border shadow-sm hover:border-primary/40 transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-secondary truncate">Active Queue</span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-primary flex items-center justify-center shrink-0">
              <Calendar size={17} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">{queue.length}</div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-border shadow-sm hover:border-primary/40 transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-secondary truncate">Completed</span>
            <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <CheckCircle2 size={17} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">{completed.length}</div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-border shadow-sm hover:border-primary/40 transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-secondary truncate">Patients</span>
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Users size={17} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">{uniquePatients}</div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-border shadow-sm hover:border-primary/40 transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-secondary truncate">Net Earnings</span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Wallet size={17} />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-primary mt-2 truncate">
            ₦{netEarnings.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Consultation Queue */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-text-primary">Consultation Queue</h2>
            <Link
              href="/dashboard/staff/appointments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              View All <ChevronRight size={14} />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : queue.length === 0 ? (
            <div className="text-sm text-text-secondary py-10 px-4 text-center bg-gray-50 rounded-2xl border border-dashed border-border">
              No upcoming consultations in your queue yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {queue.slice(0, 5).map((apt) => {
                const isUnpaid =
                  (apt.status || '').toLowerCase() === 'awaiting_payment' ||
                  (apt.payment_status || '').toLowerCase() === 'unpaid';
                const mode = (apt.type || '').toLowerCase();
                return (
                  <div
                    key={apt.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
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
                          <Video size={17} />
                        ) : mode === 'audio' ? (
                          <Phone size={17} />
                        ) : (
                          <MessageSquare size={17} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-text-primary text-sm truncate">
                            {apt.title || 'Patient Consultation'}
                          </span>
                          {isUnpaid ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70">
                              Awaiting Payment
                            </span>
                          ) : ['active', 'in_progress'].includes((apt.status || '').toLowerCase()) ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/70">
                              Live
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                              Confirmed
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-text-secondary flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} /> {apt.date ? formatAppointmentDateTime(apt.date) : 'TBD'}
                          </span>
                          <span className="capitalize font-medium">• {apt.type || 'Consultation'}</span>
                          {apt.duration_minutes ? <span>• {apt.duration_minutes} mins</span> : null}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex gap-2 shrink-0 w-full sm:w-auto">
                      <Link href={`/dashboard/staff/appointments/${apt.id}`} className="w-full sm:w-auto">
                        <Button variant="outline" size="sm" className="w-full rounded-xl min-h-[38px]">
                          Workspace
                        </Button>
                      </Link>
                      {isUnpaid ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled
                          className="w-full sm:w-auto rounded-xl min-h-[38px] opacity-60"
                        >
                          Unpaid
                        </Button>
                      ) : (
                        <Link href={`/dashboard/telemedicine/session/${apt.id}`} className="w-full sm:w-auto">
                          <Button variant="primary" size="sm" className="w-full rounded-xl min-h-[38px]">
                            {['active', 'in_progress'].includes((apt.status || '').toLowerCase())
                              ? 'Join Session'
                              : 'Start Session'}
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Practice & Quick Actions */}
        <div className="bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-text-primary">Practice &amp; Financials</h2>
          <div className="space-y-2.5">
            <Link
              href="/dashboard/doctor/earnings"
              className="group flex items-center justify-between p-3.5 min-h-[52px] rounded-2xl bg-gray-50 hover:bg-primary/5 border border-border hover:border-primary/30 transition-all"
            >
              <span className="text-sm font-semibold flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-emerald-100/70 text-primary flex items-center justify-center shrink-0">
                  <Wallet size={16} />
                </span>
                My Earnings
              </span>
              <span className="text-xs font-bold text-primary flex items-center gap-1">
                ₦{netEarnings.toLocaleString()} <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
            <Link
              href="/dashboard/doctor/rate-card"
              className="group flex items-center justify-between p-3.5 min-h-[52px] rounded-2xl bg-gray-50 hover:bg-primary/5 border border-border hover:border-primary/30 transition-all"
            >
              <span className="text-sm font-semibold flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-sky-100/70 text-sky-700 flex items-center justify-center shrink-0">
                  <CreditCard size={16} />
                </span>
                Manage Rate Card
              </span>
              <ChevronRight size={15} className="text-text-secondary group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
            </Link>
            <Link
              href="/dashboard/doctor/availability"
              className="group flex items-center justify-between p-3.5 min-h-[52px] rounded-2xl bg-gray-50 hover:bg-primary/5 border border-border hover:border-primary/30 transition-all"
            >
              <span className="text-sm font-semibold flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-amber-100/70 text-amber-700 flex items-center justify-center shrink-0">
                  <Calendar size={16} />
                </span>
                Availability
              </span>
              <ChevronRight size={15} className="text-text-secondary group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
            </Link>
            <Link
              href="/dashboard/staff/appointments"
              className="group flex items-center justify-between p-3.5 min-h-[52px] rounded-2xl bg-gray-50 hover:bg-primary/5 border border-border hover:border-primary/30 transition-all"
            >
              <span className="text-sm font-semibold flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-teal-100/70 text-teal-700 flex items-center justify-center shrink-0">
                  <Users size={16} />
                </span>
                Consultation History
              </span>
              <span className="text-xs font-semibold text-text-secondary flex items-center gap-1">
                {completed.length} completed <ChevronRight size={14} className="group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
