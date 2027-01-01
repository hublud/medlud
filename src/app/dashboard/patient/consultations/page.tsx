'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import {
  Search,
  Calendar,
  ArrowLeft,
  Video,
  Phone,
  MessageSquare,
  Clock,
  ChevronRight,
  Plus,
} from 'lucide-react';

const STATUS_TABS = ['All', 'Upcoming', 'Completed', 'Pending', 'Cancelled'];

export default function PatientConsultationsPage() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [tab, setTab] = useState('All');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const load = async () => {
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
          .order('date', { ascending: false, nullsFirst: false });
        if (error) throw error;
        setAppointments(data || []);
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user, reloadCount]);

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {
      All: appointments.length,
      Upcoming: 0,
      Completed: 0,
      Pending: 0,
      Cancelled: 0,
    };
    appointments.forEach((a) => {
      const st = (a.status || '').toLowerCase();
      if (['confirmed', 'scheduled', 'in_progress', 'active'].includes(st)) counts.Upcoming += 1;
      if (st === 'completed') counts.Completed += 1;
      if (['pending', 'awaiting_payment'].includes(st)) counts.Pending += 1;
      if (['cancelled', 'refunded'].includes(st)) counts.Cancelled += 1;
    });
    return counts;
  }, [appointments]);

  const filtered = appointments.filter((a) => {
    const st = (a.status || '').toLowerCase();
    if (tab === 'Upcoming' && !['confirmed', 'scheduled', 'in_progress', 'active'].includes(st)) return false;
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

  const getStatusBadge = (status: string) => {
    const st = (status || '').toLowerCase();
    if (st === 'completed') return 'bg-emerald-50 text-emerald-700 border-emerald-200/70';
    if (st === 'awaiting_payment' || st === 'pending') return 'bg-amber-50 text-amber-800 border-amber-200/70';
    if (st === 'cancelled' || st === 'refunded') return 'bg-red-50 text-red-700 border-red-200/70';
    return 'bg-sky-50 text-sky-700 border-sky-200/70';
  };

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 max-w-5xl mx-auto space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link
            href="/dashboard/patient"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-primary mb-2 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            My Consultations
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Track your upcoming, pending, and completed healthcare sessions.
          </p>
        </div>
        <Link href="/find-doctor" className="shrink-0">
          <Button
            variant="primary"
            size="sm"
            className="rounded-xl px-4 py-2.5 flex items-center gap-1.5 shadow-sm shadow-primary/20"
          >
            <Plus size={15} /> Book New Consultation
          </Button>
        </Link>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white rounded-2xl border border-border p-3 shadow-sm flex flex-col md:flex-row gap-3 justify-between md:items-center">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          {STATUS_TABS.map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-text-secondary hover:bg-gray-100 hover:text-text-primary'
                }`}
              >
                <span>{t}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-gray-100 text-text-secondary'
                  }`}
                >
                  {tabCounts[t] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search consultations..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-gray-50/70 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-border p-5 h-20 animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div role="alert" className="bg-red-50 rounded-2xl border border-red-200 p-5 text-sm text-red-800">
          Consultations could not be loaded.{' '}
          <button className="font-semibold underline" onClick={() => setReloadCount((n) => n + 1)}>Try again</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-border p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Calendar size={26} />
          </div>
          <h3 className="text-base font-bold text-text-primary">No consultations found</h3>
          <p className="text-sm text-text-secondary max-w-sm mx-auto">
            No consultations match the selected status or search term.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-border divide-y divide-border shadow-sm overflow-hidden">
          {filtered.map((apt) => {
            const mode = (apt.type || '').toLowerCase();
            return (
              <div
                key={apt.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/70 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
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
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-text-primary text-sm sm:text-base truncate">
                        {apt.title || 'Medical Consultation'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${getStatusBadge(
                          apt.status
                        )}`}
                      >
                        {(apt.status || 'Pending').replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-text-secondary flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> {apt.date ? formatAppointmentDateTime(apt.date) : 'Date TBD'}
                      </span>
                      <span className="capitalize font-medium">• {apt.type || 'Consultation'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  {['confirmed', 'scheduled', 'in_progress', 'active'].includes((apt.status || '').toLowerCase()) &&
                    (apt.payment_status || '').toLowerCase() !== 'unpaid' && (
                      <Link href={`/dashboard/telemedicine/session/${apt.id}`} className="shrink-0">
                        <Button
                          variant="primary"
                          size="sm"
                          className="w-full sm:w-auto rounded-xl flex items-center justify-center gap-1"
                        >
                          Join Session
                        </Button>
                      </Link>
                    )}
                  <Link href={`/dashboard/appointments/${apt.id}`} className="shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full sm:w-auto rounded-xl flex items-center justify-center gap-1"
                    >
                      View Details <ChevronRight size={14} />
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
