'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Landmark, CheckCircle2, Clock } from 'lucide-react';

export default function AdminFinancialsPage() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [payoutFilter, setPayoutFilter] = useState<'all' | 'unpaid' | 'paid'>('all');

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/finance');
    const data = await res.json();
    setTransactions(data.transactions || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const toggleSettled = async (tx: any) => {
    setUpdatingId(tx.id);
    try {
      const nextSettled = tx.payment_status !== 'settled';
      const res = await fetch('/api/admin/finance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: tx.id, settled: nextSettled }),
      });
      if (res.ok) await load();
    } finally {
      setUpdatingId(null);
    }
  };

  const grossRevenue = transactions.reduce((s, t) => s + (Number(t.agreed_price_ngn) || 0), 0);
  const medludCommission = transactions.reduce((s, t) => s + (Number(t.platform_commission_ngn) || 0), 0);
  const doctorEarnings = transactions.reduce((s, t) => s + (Number(t.provider_earnings_ngn) || 0), 0);
  const pendingPayouts = transactions
    .filter((t) => t.payment_status !== 'settled')
    .reduce((s, t) => s + (Number(t.provider_earnings_ngn) || 0), 0);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Landmark className="text-primary" /> Financials &amp; Payouts
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Live consultation revenue, Medlud commission splits, doctor earnings, and payout settlement tracking.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Gross Consultation Revenue</div>
          <div className="text-2xl font-bold text-text-primary mt-1">₦{grossRevenue.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Medlud Commission</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">₦{medludCommission.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Doctor Net Earnings</div>
          <div className="text-2xl font-bold text-primary mt-1">₦{doctorEarnings.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <div className="text-xs text-text-secondary">Pending Payouts</div>
          <div className="text-2xl font-bold text-secondary mt-1">₦{pendingPayouts.toLocaleString()}</div>
        </div>
      </div>

      {/* Transactions & Payouts Table */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold text-text-primary">Paid Consultations &amp; Commission Split</h2>
          <div className="flex gap-2">
            {(['all', 'unpaid', 'paid'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setPayoutFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  payoutFilter === f
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-text-secondary border-border hover:border-primary/40'
                }`}
              >
                {f === 'all' ? 'All' : f === 'unpaid' ? 'Unpaid (Pending)' : 'Paid Out'}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="text-sm text-text-secondary py-6">Loading financial records...</div>
        ) : transactions.length === 0 ? (
          <div className="text-sm text-text-secondary py-8 text-center">No paid consultations recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border text-xs text-text-secondary">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Doctor</th>
                  <th className="py-2.5 pr-4">Settlement Account</th>
                  <th className="py-2.5 pr-4">Gross</th>
                  <th className="py-2.5 pr-4">Medlud</th>
                  <th className="py-2.5 pr-4">Doctor</th>
                  <th className="py-2.5">Payout Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {transactions
                  .filter((tx) => {
                    if (payoutFilter === 'unpaid') return tx.payment_status !== 'settled';
                    if (payoutFilter === 'paid') return tx.payment_status === 'settled';
                    return true;
                  })
                  .map((tx) => {
                  const isSettled = tx.payment_status === 'settled';
                  return (
                    <tr key={tx.id}>
                      <td className="py-3 pr-4 text-xs">{new Date(tx.created_at).toLocaleDateString()}</td>
                      <td className="py-3 pr-4 font-semibold text-text-primary">{tx.doctor_name}</td>
                      <td className="py-3 pr-4 text-xs text-text-secondary">
                        {tx.settlement_account?.bank_name
                          ? `${tx.settlement_account.bank_name} • ${tx.settlement_account.account_number}`
                          : 'Not set'}
                      </td>
                      <td className="py-3 pr-4 font-medium">₦{Number(tx.agreed_price_ngn || 0).toLocaleString()}</td>
                      <td className="py-3 pr-4 text-amber-600">₦{Number(tx.platform_commission_ngn || 0).toLocaleString()}</td>
                      <td className="py-3 pr-4 font-bold text-primary">₦{Number(tx.provider_earnings_ngn || 0).toLocaleString()}</td>
                      <td className="py-3">
                        <Button
                          size="sm"
                          variant={isSettled ? 'outline' : 'primary'}
                          disabled={updatingId === tx.id}
                          onClick={() => toggleSettled(tx)}
                        >
                          {isSettled ? (
                            <span className="flex items-center gap-1 text-primary"><CheckCircle2 size={14} /> Paid Out</span>
                          ) : (
                            <span className="flex items-center gap-1"><Clock size={14} /> Mark Paid Out</span>
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
