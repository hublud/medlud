'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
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
    if (tab === 'Upcoming') return ['pending', 'confirmed', 'scheduled', 'in_progress'].includes(st);
    if (tab === 'Completed') return st === 'completed';
    if (tab === 'Cancelled') return ['cancelled', 'refunded'].includes(st);
    return true;
  });

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <Link href="/dashboard/doctor" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Calendar className="text-primary" /> My Appointments
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Manage your scheduled and immediate patient consultations.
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
          {filtered.map((apt) => (
            <div key={apt.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="font-bold text-text-primary">{apt.title || 'Patient Consultation'}</div>
                <div className="text-xs text-text-secondary flex items-center gap-3 mt-1">
                  <span className="flex items-center gap-1">
                    <Clock size={13} /> {apt.date ? new Date(apt.date).toLocaleString() : 'TBD'}
                  </span>
                  <span className="uppercase font-medium flex items-center gap-1">
                    {apt.type === 'video' && <Video size={13} className="text-secondary" />}
                    {apt.type === 'audio' && <Phone size={13} className="text-primary" />}
                    {apt.type === 'chat' && <MessageSquare size={13} className="text-amber-600" />}
                    {apt.type || 'Consultation'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold capitalize">
                    {apt.status || 'Confirmed'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link href={`/dashboard/staff/appointments/${apt.id}`}>
                  <Button variant="outline" size="sm">Open Workspace</Button>
                </Link>
                <Link href={`/dashboard/telemedicine/session/${apt.id}`}>
                  <Button variant="primary" size="sm">Join Session</Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
