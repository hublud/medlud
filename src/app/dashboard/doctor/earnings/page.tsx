'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Wallet, TrendingUp, Link2, Globe, ArrowDownToLine, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function DoctorEarningsPage() {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const { data } = await (supabase as any)
        .from('appointments')
        .select('id, agreed_price_ngn, platform_commission_ngn, provider_earnings_ngn, booking_source, payment_status, status, created_at, type')
        .eq('doctor_id', user.id)
        .order('created_at', { ascending: false });

      setAppointments(data || []);
      setLoading(false);
    };
    load();
  }, []);

  const paid = appointments.filter((a) => a.payment_status === 'paid' || a.status === 'completed');
  const totalRevenue = paid.reduce((sum, a) => sum + (Number(a.agreed_price_ngn) || 0), 0);
  const totalCommission = paid.reduce((sum, a) => sum + (Number(a.platform_commission_ngn) || 0), 0);
  const netEarnings = paid.reduce((sum, a) => sum + (Number(a.provider_earnings_ngn) || 0), 0);

  const linkBookings = paid.filter((a) => a.booking_source === 'provider_link');
  const marketplaceBookings = paid.filter((a) => a.booking_source !== 'provider_link');

  const linkRevenue = linkBookings.reduce((sum, a) => sum + (Number(a.agreed_price_ngn) || 0), 0);
  const marketplaceRevenue = marketplaceBookings.reduce((sum, a) => sum + (Number(a.agreed_price_ngn) || 0), 0);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link href="/dashboard/doctor" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full mb-2 ml-2">
            <Wallet size={14} /> MY EARNINGS
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">Earnings & Payouts</h1>
          <p className="text-sm text-text-secondary mt-1">
            Track your consultation revenue, Medlud platform commission, net earnings, and booking sources.
          </p>
        </div>
        <Button variant="primary" size="sm" className="flex items-center gap-1.5 self-start">
          <ArrowDownToLine size={15} /> Request Payout
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Total Consultation Revenue</div>
          <div className="text-2xl font-bold text-text-primary mt-1">₦{totalRevenue.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Medlud Platform Commission</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">₦{totalCommission.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Net Doctor Earnings</div>
          <div className="text-2xl font-bold text-primary mt-1">₦{netEarnings.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Completed Consultations</div>
          <div className="text-2xl font-bold text-text-primary mt-1">{paid.length}</div>
        </div>
      </div>

      {/* Booking Source Analytics */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm">
        <h2 className="text-lg font-bold text-text-primary flex items-center gap-2 mb-4">
          <TrendingUp size={18} className="text-primary" /> Booking Source Analytics
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-gray-50 border border-border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Link2 size={20} />
              </div>
              <div>
                <div className="text-sm font-bold text-text-primary">Doctor-Generated Links</div>
                <div className="text-xs text-text-secondary">{linkBookings.length} consultations</div>
              </div>
            </div>
            <div className="text-lg font-bold text-text-primary">₦{linkRevenue.toLocaleString()}</div>
          </div>

          <div className="p-4 rounded-xl bg-gray-50 border border-border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center">
                <Globe size={20} />
              </div>
              <div>
                <div className="text-sm font-bold text-text-primary">Public Medlud Marketplace</div>
                <div className="text-xs text-text-secondary">{marketplaceBookings.length} consultations</div>
              </div>
            </div>
            <div className="text-lg font-bold text-text-primary">₦{marketplaceRevenue.toLocaleString()}</div>
          </div>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm">
        <h2 className="text-lg font-bold text-text-primary mb-4">Transaction History</h2>
        {loading ? (
          <div className="text-sm text-text-secondary">Loading transactions...</div>
        ) : paid.length === 0 ? (
          <div className="text-sm text-text-secondary">No completed consultation transactions yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border text-text-secondary text-xs">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Source</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Commission</th>
                  <th className="py-2.5">Net Earnings</th>
                </tr>
              </thead>
              <tbody>
                {paid.map((tx) => (
                  <tr key={tx.id} className="border-b border-border/50">
                    <td className="py-3 pr-4">{new Date(tx.created_at).toLocaleDateString()}</td>
                    <td className="py-3 pr-4 uppercase text-xs font-medium">{tx.type || 'Consultation'}</td>
                    <td className="py-3 pr-4 text-xs">{tx.booking_source === 'provider_link' ? 'Personal Link' : 'Marketplace'}</td>
                    <td className="py-3 pr-4 font-medium">₦{Number(tx.agreed_price_ngn || 0).toLocaleString()}</td>
                    <td className="py-3 pr-4 text-amber-600">-₦{Number(tx.platform_commission_ngn || 0).toLocaleString()}</td>
                    <td className="py-3 font-bold text-primary">₦{Number(tx.provider_earnings_ngn || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
