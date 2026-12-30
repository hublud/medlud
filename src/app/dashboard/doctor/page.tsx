'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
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
    ['pending', 'confirmed', 'scheduled', 'in_progress', 'awaiting_payment'].includes((a.status || '').toLowerCase())
  );
  const completed = appointments.filter((a) => (a.status || '').toLowerCase() === 'completed');
  const uniquePatients = new Set(appointments.map((a) => a.user_id).filter(Boolean)).size;
  const netEarnings = appointments
    .filter((a) => a.payment_status === 'paid' || (a.status || '').toLowerCase() === 'completed')
    .reduce((sum, a) => sum + (Number(a.provider_earnings_ngn) || 0), 0);

  const doctorName = profile?.full_name || 'Doctor';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-20 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-bold text-text-primary break-words">
            Welcome back, Dr. {doctorName.replace(/^Dr\.?\s*/i, '')}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Manage your consultation queue, patients, and digital practice financials.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
          <Link href="/dashboard/doctor/my-practice" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full min-h-[42px] flex items-center justify-center gap-1.5">
              <Building2 size={15} /> My Practice
            </Button>
          </Link>
          <Link href="/dashboard/doctor/consultation-links" className="w-full sm:w-auto">
            <Button variant="primary" size="sm" className="w-full min-h-[42px] flex items-center justify-center gap-1.5">
              <Link2 size={15} /> Consult Link
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-border shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-text-secondary">
            <span className="truncate">Queue</span>
            <Calendar size={15} className="text-primary shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-text-primary mt-1.5">{queue.length}</div>
        </div>
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-border shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-text-secondary">
            <span className="truncate">Completed</span>
            <CheckCircle2 size={15} className="text-primary shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-text-primary mt-1.5">{completed.length}</div>
        </div>
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-border shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-text-secondary">
            <span className="truncate">Patients</span>
            <Users size={15} className="text-secondary shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-text-primary mt-1.5">{uniquePatients}</div>
        </div>
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-border shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-text-secondary">
            <span className="truncate">Net Earnings</span>
            <Wallet size={15} className="text-primary shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-bold text-primary mt-1.5 truncate">₦{netEarnings.toLocaleString()}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Consultation Queue */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-border p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-text-primary">Consultation Queue</h2>
            <Link href="/dashboard/staff/appointments" className="text-xs font-semibold text-primary hover:underline">
              View All
            </Link>
          </div>

          {loading ? (
            <div className="text-sm text-text-secondary py-6">Loading queue...</div>
          ) : queue.length === 0 ? (
            <div className="text-sm text-text-secondary py-8 px-4 text-center bg-gray-50 rounded-xl border border-dashed border-border">
              No upcoming consultations in your queue yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {queue.slice(0, 5).map((apt) => {
                const isUnpaid =
                  (apt.status || '').toLowerCase() === 'awaiting_payment' ||
                  (apt.payment_status || '').toLowerCase() === 'unpaid';
                return (
                  <div key={apt.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-text-primary text-sm truncate">
                          {apt.title || 'Patient Consultation'}
                        </span>
                        {isUnpaid && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                            Awaiting Payment
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-text-secondary flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} /> {apt.date ? new Date(apt.date).toLocaleString() : 'TBD'}
                        </span>
                        <span className="uppercase font-medium inline-flex items-center gap-1">
                          {apt.type === 'video' && <Video size={12} className="text-secondary" />}
                          {apt.type === 'audio' && <Phone size={12} className="text-primary" />}
                          {apt.type === 'chat' && <MessageSquare size={12} className="text-amber-600" />}
                          {apt.type || 'Consultation'}
                        </span>
                        {apt.duration_minutes ? (
                          <span className="text-text-secondary">• {apt.duration_minutes} mins</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex gap-2 shrink-0 w-full sm:w-auto">
                      <Link href={`/dashboard/staff/appointments/${apt.id}`} className="w-full sm:w-auto">
                        <Button variant="outline" size="sm" className="w-full min-h-[40px]">Workspace</Button>
                      </Link>
                      {isUnpaid ? (
                        <Button variant="outline" size="sm" disabled className="w-full sm:w-auto min-h-[40px] opacity-60">
                          Unpaid
                        </Button>
                      ) : (
                        <Link href={`/dashboard/telemedicine/session/${apt.id}`} className="w-full sm:w-auto">
                          <Button variant="primary" size="sm" className="w-full min-h-[40px]">Join</Button>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Financial & Quick Actions */}
        <div className="bg-white rounded-2xl border border-border p-4 sm:p-6 shadow-sm space-y-4">
          <h2 className="text-base sm:text-lg font-bold text-text-primary">Practice &amp; Financials</h2>
          <div className="space-y-2.5">
            <Link href="/dashboard/doctor/earnings" className="flex items-center justify-between p-3.5 min-h-[48px] rounded-xl bg-gray-50 hover:bg-primary/5 border border-border transition-colors">
              <span className="text-sm font-medium flex items-center gap-2"><Wallet size={16} className="text-primary shrink-0" /> My Earnings</span>
              <span className="text-xs font-bold text-primary">₦{netEarnings.toLocaleString()}</span>
            </Link>
            <Link href="/dashboard/doctor/rate-card" className="flex items-center justify-between p-3.5 min-h-[48px] rounded-xl bg-gray-50 hover:bg-primary/5 border border-border transition-colors">
              <span className="text-sm font-medium flex items-center gap-2"><CreditCard size={16} className="text-primary shrink-0" /> Manage Rate Card</span>
              <span className="text-xs text-text-secondary">Edit</span>
            </Link>
            <Link href="/dashboard/doctor/availability" className="flex items-center justify-between p-3.5 min-h-[48px] rounded-xl bg-gray-50 hover:bg-primary/5 border border-border transition-colors">
              <span className="text-sm font-medium flex items-center gap-2"><Calendar size={16} className="text-primary shrink-0" /> Availability</span>
              <span className="text-xs text-text-secondary">Schedule</span>
            </Link>
            <Link href="/dashboard/staff/emr" className="flex items-center justify-between p-3.5 min-h-[48px] rounded-xl bg-gray-50 hover:bg-primary/5 border border-border transition-colors">
              <span className="text-sm font-medium flex items-center gap-2"><Users size={16} className="text-primary shrink-0" /> Patient EMR</span>
              <span className="text-xs text-text-secondary">{uniquePatients}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
