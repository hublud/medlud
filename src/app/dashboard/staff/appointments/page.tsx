'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import { Calendar, Clock, Video, Phone, MessageSquare, ArrowLeft } from 'lucide-react';

const TABS = ['All', 'Upcoming', 'Completed', 'Cancelled'];

export default function StaffAppointmentsPage() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('All');

  useEffect(() => {
    const load = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      const { data } = await (supabase as any)
        .from('appointments')
        .select('*')
        .eq('doctor_id', user.id)
        .order('date', { ascending: false });
      setAppointments(data || []);
      setLoading(false);
    };
    load();
  }, [user]);

  const filtered = appointments.filter((a) => {
    const st = (a.status || '').toLowerCase();
    const pay = (a.payment_status || '').toLowerCase();
    const isUnpaid = st === 'awaiting_payment' || pay === 'unpaid';
    if (isUnpaid) return false;
    if (tab === 'Upcoming')
      return ['paid', 'settled'].includes(pay) && ['confirmed', 'scheduled', 'in_progress', 'active'].includes(st);
    if (tab === 'Completed') return st === 'completed';
    if (tab === 'Cancelled') return ['cancelled', 'refunded'].includes(st);
    return true;
  });

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6 pb-20">
      <div>
        <Link href="/dashboard/doctor" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Calendar className="text-primary" /> My Appointments
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Manage your scheduled consultations and start live sessions at the booked time.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              tab === t
                ? 'bg-primary text-white border-primary'
                : 'bg-white text-text-secondary border-border hover:border-primary/40'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading appointments...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-border p-10 text-center text-text-secondary text-sm">
          No appointments found in this view.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm">
          {filtered.map((apt) => {
            const st = (apt.status || '').toLowerCase();
            const isUnpaid = st === 'awaiting_payment' || (apt.payment_status || '').toLowerCase() === 'unpaid';
            const isCompleted = ['completed', 'cancelled', 'refunded'].includes(st);
            const isLive = ['active', 'in_progress'].includes(st);
            const mode = (apt.type || '').toLowerCase();
            return (
              <div key={apt.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-bold text-text-primary">{apt.title || 'Patient Consultation'}</div>
                  <div className="text-xs text-text-secondary flex flex-wrap items-center gap-3 mt-1">
                    <span className="flex items-center gap-1">
                      <Clock size={13} /> {apt.date ? formatAppointmentDateTime(apt.date) : 'TBD'}
                    </span>
                    <span className="uppercase font-medium flex items-center gap-1">
                      {mode === 'video' && <Video size={13} className="text-secondary" />}
                      {(mode === 'audio' || mode === 'voice') && <Phone size={13} className="text-primary" />}
                      {mode === 'chat' && <MessageSquare size={13} className="text-amber-600" />}
                      {apt.type || 'Consultation'}
                    </span>
                    {apt.duration_minutes ? <span>{apt.duration_minutes} mins</span> : null}
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold capitalize ${
                        isUnpaid
                          ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                          : isLive
                          ? 'bg-sky-50 text-sky-700 border border-sky-200/70'
                          : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {isUnpaid ? 'Awaiting Payment' : isLive ? 'Live' : (apt.status || 'Confirmed').replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link href={`/dashboard/staff/appointments/${apt.id}`}>
                    <Button variant="outline" size="sm">Open Workspace</Button>
                  </Link>
                  {!isCompleted && (
                    isUnpaid ? (
                      <Button variant="outline" size="sm" disabled className="opacity-60">
                        Unpaid
                      </Button>
                    ) : (
                      <Link href={`/dashboard/telemedicine/session/${apt.id}`}>
                        <Button variant="primary" size="sm">
                          {isLive ? 'Join Session' : 'Start Session'}
                        </Button>
                      </Link>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
