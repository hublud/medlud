'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, User, Calendar, CreditCard, Activity, ShieldCheck } from 'lucide-react';

export default function AdminPatientDetailsPage() {
  const params = useParams();
  const userId = params.id as string;

  const [patient, setPatient] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [{ data: p }, { data: appts }, { data: acts }] = await Promise.all([
        (supabase as any).from('profiles').select('*').eq('id', userId).maybeSingle(),
        (supabase as any).from('appointments').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        (supabase as any).from('user_activity').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
      ]);
      setPatient(p || null);
      setAppointments(appts || []);
      setActivities(acts || []);
      setLoading(false);
    };
    if (userId) load();
  }, [userId]);

  if (loading) {
    return <div className="p-8 text-center text-text-secondary">Loading patient details...</div>;
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to Patients
        </Link>
        <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <User className="text-primary" /> {patient?.full_name || 'Patient Details'}
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          <span className="font-mono font-semibold text-primary">MED ID: {patient?.med_id || 'PENDING'}</span> •{' '}
          {patient?.email} {patient?.phone ? `• ${patient.phone}` : ''}
        </p>
      </div>

      {/* Account Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Account Created</div>
          <div className="text-sm font-bold text-text-primary mt-1">
            {patient?.created_at ? new Date(patient.created_at).toLocaleString() : 'N/A'}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Total Consultations</div>
          <div className="text-xl font-bold text-text-primary mt-1">{appointments.length}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Total Paid</div>
          <div className="text-xl font-bold text-primary mt-1">
            ₦{appointments.reduce((s, a) => s + (Number(a.agreed_price_ngn) || 0), 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Consultations & Payments */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <CreditCard size={18} className="text-primary" /> Consultations &amp; Payment Records
        </h2>
        {appointments.length === 0 ? (
          <p className="text-sm text-text-secondary">No consultations or payments recorded yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {appointments.map((apt) => (
              <div key={apt.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-semibold text-text-primary">{apt.title || 'Consultation'}</div>
                  <div className="text-xs text-text-secondary">
                    <Calendar size={12} className="inline mr-1" />
                    {new Date(apt.created_at).toLocaleString()} • {(apt.type || 'N/A').toUpperCase()} •{' '}
                    <span className="capitalize font-medium text-primary">{apt.status || 'Confirmed'}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-text-primary">₦{Number(apt.agreed_price_ngn || 0).toLocaleString()}</div>
                  <div className="text-xs text-text-secondary uppercase">{apt.payment_status || 'paid'}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* System Activity Logs */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Activity size={18} className="text-primary" /> Activity &amp; Audit Logs
        </h2>
        {activities.length === 0 ? (
          <p className="text-sm text-text-secondary">No system activity logs recorded for this patient yet.</p>
        ) : (
          <div className="divide-y divide-border text-sm">
            {activities.map((act) => (
              <div key={act.id} className="py-2.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={14} className="text-primary shrink-0" />
                  <span className="font-medium text-text-primary">{act.action || act.activity_type || 'System Activity'}</span>
                </div>
                <span className="text-xs text-text-secondary">{new Date(act.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
