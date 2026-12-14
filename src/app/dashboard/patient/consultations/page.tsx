'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Search, Calendar, ArrowLeft } from 'lucide-react';

const STATUS_TABS = ['All', 'Upcoming', 'Completed', 'Pending', 'Cancelled'];

export default function PatientConsultationsPage() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('All');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const load = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      const { data } = await (supabase as any)
        .from('appointments')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      setAppointments(data || []);
      setLoading(false);
    };
    load();
  }, [user]);

  const filtered = appointments.filter((a) => {
    const st = (a.status || '').toLowerCase();
    if (tab === 'Upcoming' && !['confirmed', 'scheduled', 'in_progress'].includes(st)) return false;
    if (tab === 'Completed' && st !== 'completed') return false;
    if (tab === 'Pending' && !['pending', 'awaiting_payment'].includes(st)) return false;
    if (tab === 'Cancelled' && !['cancelled', 'refunded'].includes(st)) return false;

    if (search) {
      const q = search.toLowerCase();
      return (
        (a.title || '').toLowerCase().includes(q) ||
        (a.type || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/dashboard/patient" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-text-primary">My Consultations</h1>
        </div>
        <Link href="/find-doctor">
          <Button variant="primary" size="sm">Book New Consultation</Button>
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => (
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
        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute left-3 top-2.5 text-text-secondary" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search consultations..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-white text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading consultations...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-border p-10 text-center space-y-3">
          <Calendar size={32} className="mx-auto text-text-secondary/50" />
          <p className="text-sm text-text-secondary">No consultations match this filter.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm">
          {filtered.map((apt) => (
            <div key={apt.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-text-primary">{apt.title || 'Medical Consultation'}</div>
                <div className="text-xs text-text-secondary mt-0.5">
                  {apt.date ? new Date(apt.date).toLocaleString() : 'Date TBD'} • {apt.type || 'Consultation'} •{' '}
                  <span className="capitalize font-semibold text-primary">{apt.status || 'Pending'}</span>
                </div>
              </div>
              <Link href={`/dashboard/appointments/${apt.id}`}>
                <Button variant="outline" size="sm">View Details</Button>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
