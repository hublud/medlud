'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Users, Search, FileText, ArrowLeft } from 'lucide-react';

export default function StaffEmrDirectoryPage() {
  const { user } = useAuth();
  const [patients, setPatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const loadPatients = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      // Fetch appointments for this doctor to get authorised patient IDs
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
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link href="/dashboard/doctor" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
            <ArrowLeft size={14} /> Back to My Practice
          </Link>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
            <Users className="text-primary" /> My Patients &amp; EMR
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Access longitudinal medical records for patients who have booked consultations with you.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute left-3 top-2.5 text-text-secondary" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or MED ID..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-white text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading patients...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-border p-10 text-center text-text-secondary text-sm">
          No patients found yet. Patients who book consultations with you will appear here.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm">
          {filtered.map((p) => (
            <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="font-bold text-text-primary">{p.full_name || 'Medlud Patient'}</div>
                <div className="text-xs text-text-secondary mt-0.5">
                  <span className="font-mono font-semibold text-primary">MED ID: {p.med_id || 'PENDING'}</span>
                  {p.email ? ` • ${p.email}` : ''}
                  {p.phone ? ` • ${p.phone}` : ''}
                </div>
              </div>
              <Link href={`/dashboard/staff/emr/${p.id}`}>
                <Button variant="primary" size="sm" className="flex items-center gap-1.5">
                  <FileText size={14} /> Open EMR
                </Button>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
