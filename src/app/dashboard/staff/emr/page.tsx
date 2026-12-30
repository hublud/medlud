'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import {
  Users,
  Search,
  FileText,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Mail,
  Phone,
} from 'lucide-react';

export default function StaffEmrDirectoryPage() {
  const { user, profile } = useAuth();
  const [patients, setPatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const role = (profile?.role || '').toLowerCase();
  const backHref = role === 'nurse' || role === 'midwife' ? '/dashboard/nurse' : '/dashboard/doctor';

  useEffect(() => {
    const loadPatients = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      const { data: appts } = await (supabase as any)
        .from('appointments')
        .select('user_id, created_at')
        .eq('doctor_id', user.id)
        .order('created_at', { ascending: false });

      const patientIds = Array.from(new Set((appts || []).map((a: any) => a.user_id).filter(Boolean)));
      if (patientIds.length === 0) {
        setPatients([]);
        setLoading(false);
        return;
      }

      const { data: profiles } = await (supabase as any)
        .from('profiles')
        .select('id, full_name, email, phone, med_id')
        .in('id', patientIds);

      setPatients(profiles || []);
      setLoading(false);
    };
    loadPatients();
  }, [user]);

  const filtered = patients.filter((p) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (p.full_name || '').toLowerCase().includes(q) ||
      (p.med_id || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6 pb-20">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary transition-colors group"
      >
        <ArrowLeft size={15} className="group-hover:-translate-x-0.5 transition-transform" /> Back to My Practice
      </Link>

      {/* Header Banner */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative z-10 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-semibold border border-white/15">
            <ShieldCheck size={13} /> Clinical Records • EMR
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5 pt-1">
            My Patients &amp; EMR
          </h1>
          <p className="text-sm text-slate-300 max-w-xl">
            Access longitudinal records, prescriptions, lab requests, and AI clinical summaries for your patients.
          </p>
        </div>

        <div className="relative z-10 w-full md:w-72 shrink-0">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, MED ID, or email..."
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/95 text-text-primary placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 shadow-sm"
          />
        </div>
      </header>

      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-text-secondary">
          Showing <span className="font-bold text-text-primary">{filtered.length}</span>{' '}
          {filtered.length === 1 ? 'patient' : 'patients'}
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-border p-5 h-20 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-border p-12 text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2">
            <Users size={26} />
          </div>
          <h3 className="text-base font-bold text-text-primary">No patients found</h3>
          <p className="text-sm text-text-secondary max-w-sm mx-auto">
            Patients who book consultations with you will automatically appear here.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-border divide-y divide-border shadow-sm overflow-hidden">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/70 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary font-extrabold text-lg flex items-center justify-center shrink-0">
                  {(p.full_name || p.email || 'P').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-text-primary text-sm sm:text-base truncate">
                      {p.full_name || 'Medlud Patient'}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-primary font-mono text-[11px] font-bold border border-primary/15">
                      MED ID: {p.med_id || 'PENDING'}
                    </span>
                  </div>
                  <div className="text-xs text-text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                    {p.email && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <Mail size={12} className="text-slate-400" /> {p.email}
                      </span>
                    )}
                    {p.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={12} className="text-slate-400" /> {p.phone}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <Link href={`/dashboard/staff/emr/${p.id}`} className="shrink-0">
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full sm:w-auto rounded-xl px-4 py-2.5 flex items-center justify-center gap-1.5 shadow-sm shadow-primary/15"
                >
                  <FileText size={14} /> Open EMR <ChevronRight size={14} />
                </Button>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
