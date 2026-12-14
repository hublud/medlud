'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, ShieldCheck, Clock, Activity } from 'lucide-react';

export default function AdminStaffAuditPage() {
  const params = useParams();
  const staffId = params.id as string;

  const [staff, setStaff] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [{ data: profile }, { data: appts }] = await Promise.all([
        (supabase as any).from('profiles').select('*').eq('id', staffId).maybeSingle(),
        (supabase as any)
          .from('appointments')
          .select('*')
          .eq('doctor_id', staffId)
          .order('created_at', { ascending: false }),
      ]);
      setStaff(profile || null);
      const rawAppts = appts || [];
      const patientIds = Array.from(new Set(rawAppts.map((a: any) => a.user_id).filter(Boolean)));
      let patientMap: Record<string, any> = {};
      if (patientIds.length > 0) {
        const { data: patients } = await (supabase as any)
          .from('profiles')
          .select('id, full_name, med_id')
          .in('id', patientIds);
        (patients || []).forEach((p: any) => {
          patientMap[p.id] = p;
        });
      }
      setAppointments(
        rawAppts.map((a: any) => ({
          ...a,
          patient_name: patientMap[a.user_id]?.full_name || 'Patient',
          patient_med_id: patientMap[a.user_id]?.med_id || 'N/A',
        }))
      );
      setLoading(false);
    };
    if (staffId) load();
  }, [staffId]);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <Link href="/admin/staff" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to Doctors &amp; Nurses
        </Link>
        <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <ShieldCheck className="text-primary" /> Provider Audit Trail &amp; Activity Logs
        </h1>
        {staff && (
          <p className="text-sm text-text-secondary mt-1">
            {staff.full_name} ({staff.email}) • <span className="uppercase font-semibold">{staff.role}</span>
          </p>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading audit logs...</div>
      ) : appointments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-border p-10 text-center text-text-secondary text-sm">
          No consultation or patient activity logs recorded for this provider yet.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm">
          {appointments.map((apt) => (
            <div key={apt.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Activity size={15} className="text-primary" />
                  <span className="font-bold text-sm text-text-primary">{apt.title || 'Consultation'}</span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary capitalize">
                    {apt.status || 'Confirmed'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-gray-100 text-text-primary">
                    Patient: {apt.patient_name} (MED ID: {apt.patient_med_id})
                  </span>
                  {apt.type && (
                    <span className="px-2 py-0.5 rounded-md text-xs uppercase font-medium bg-blue-50 text-blue-700">
                      {apt.type}
                    </span>
                  )}
                </div>
                <div className="text-xs text-text-secondary flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Clock size={12} /> Created: {new Date(apt.created_at).toLocaleString()}
                  </span>
                  {apt.date && <span>Scheduled: {new Date(apt.date).toLocaleString()}</span>}
                  <span>Source: {apt.booking_source === 'provider_link' ? 'Doctor Link' : 'Marketplace'}</span>
                  {apt.agreed_price_ngn && <span className="font-semibold text-text-primary">₦{Number(apt.agreed_price_ngn).toLocaleString()}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
