'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { HeartHandshake, ShieldCheck, Globe, ExternalLink, CreditCard, Calendar, Users, Wallet } from 'lucide-react';

export default function NurseMyPracticePage() {
  const [practice, setPractice] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/practice?providerId=${user.id}`);
      const data = await res.json();
      setPractice(data.practice || null);
      setServices(data.services || []);
      setLoading(false);
    };
    load();
  }, []);

  if (loading) {
    return <div className="p-8 text-text-secondary">Loading your nursing practice...</div>;
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full mb-2">
            <HeartHandshake size={14} /> MY NURSING PRACTICE
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">
            {practice ? practice.full_name : 'Nursing Practice Workspace'}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Manage your NMCN-verified nursing profile, approved nursing services, availability, and patient consultations.
          </p>
        </div>

        {practice && (
          <Link href={`/doctors/${practice.slug}`} target="_blank">
            <Button variant="outline" size="sm" className="flex items-center gap-1.5">
              <Globe size={15} /> Preview Public Page <ExternalLink size={13} />
            </Button>
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/dashboard/staff/appointments" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Calendar size={20} className="text-secondary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Appointments</div>
          <div className="text-xs text-text-secondary">Scheduled sessions</div>
        </Link>
        <Link href="/dashboard/staff/emr" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Users size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Patients</div>
          <div className="text-xs text-text-secondary">Consultation history</div>
        </Link>
        <Link href="/dashboard/doctor/earnings" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Wallet size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Earnings</div>
          <div className="text-xs text-text-secondary">Payouts & revenue</div>
        </Link>
        <div className="bg-white p-4 rounded-2xl border border-border">
          <ShieldCheck size={20} className={practice?.is_verified ? 'text-primary mb-2' : 'text-amber-500 mb-2'} />
          <div className="text-sm font-semibold text-text-primary">
            {practice?.is_verified ? 'NMCN Verified' : 'Pending Verification'}
          </div>
          <div className="text-xs text-text-secondary">Credential status</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
              <CreditCard size={18} className="text-primary" /> Approved Nursing Services Rate Card
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Only services approved by Medlud administrators within your nursing scope can be published.
            </p>
          </div>
        </div>

        {services.length === 0 ? (
          <div className="text-sm text-text-secondary py-6 text-center bg-gray-50 rounded-xl border border-dashed border-border">
            No approved nursing services assigned yet. Once Medlud administrators approve your permitted nursing services, you can set your prices here.
          </div>
        ) : (
          <div className="space-y-3">
            {services.map((svc) => (
              <div key={svc.id} className="flex items-center justify-between p-4 rounded-xl border border-border">
                <div>
                  <div className="font-semibold text-text-primary">{svc.service_name}</div>
                  <div className="text-xs text-text-secondary">{svc.duration_minutes} mins • {svc.is_admin_approved ? 'Admin Approved' : 'Pending Admin Approval'}</div>
                </div>
                <div className="font-bold text-primary">₦{Number(svc.price_ngn).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
