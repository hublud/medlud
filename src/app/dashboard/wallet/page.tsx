'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft,
    Wallet,
    ArrowUpCircle,
    ArrowDownCircle,
    ShieldCheck,
    Receipt,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { WalletTopUp } from '@/components/wallet/WalletTopUp';

export default function PatientWalletPage() {
    const { profile, user } = useAuth();
    const [transactions, setTransactions] = useState<any[]>([]);
    const [balance, setBalance] = useState<number>(0);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user) {
            fetchWalletData();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const fetchWalletData = async () => {
        const { data: profileData } = await supabase
            .from('profiles')
            .select('wallet_balance')
            .eq('id', user!.id)
            .single();

        if (profileData) setBalance(profileData.wallet_balance || 0);

        const { data: txData } = await supabase
            .from('wallet_transactions')
            .select('*')
            .eq('user_id', user!.id)
            .order('created_at', { ascending: false })
            .limit(20);

        const { data: consultData } = await supabase
            .from('consultations')
            .select('id, created_at, price, status, specialty_type, selected_type')
            .eq('user_id', user!.id)
            .in('status', ['active', 'completed'])
            .order('created_at', { ascending: false })
            .limit(20);

        const walletTxRefs = new Set((txData || []).map((t: any) => t.reference_id));

        const consultTx = (consultData || [])
            .filter((c: any) => !walletTxRefs.has(`consult_${c.id}`))
            .map((c: any) => ({
                id: `consult_${c.id}`,
                type: c.specialty_type
                    ? `specialist_${c.selected_type || 'consultation'}`
                    : `telemedicine_${c.selected_type || 'consultation'}`,
                amount: -(c.price || 0),
                status: 'success',
                created_at: c.created_at,
                reference_id: `consult_${c.id}`,
            }));

        const allTx = [...(txData || []), ...consultTx].sort(
            (a: any, b: any) =>
                new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

        setTransactions(allTx);
        setLoading(false);
    };

    return (
        <div className="min-h-screen bg-background pb-24">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
                {/* Back & Header */}
                <div className="space-y-2">
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary transition-colors group"
                    >
                        <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
                        Back to Dashboard
                    </Link>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
                        My Wallet
                    </h1>
                    <p className="text-sm text-text-secondary">
                        Manage your Medlud balance, top up securely, and review payments.
                    </p>
                </div>

                {/* Balance Card */}
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-900 to-primary p-6 sm:p-8 text-white shadow-xl shadow-primary/15">
                    <div className="pointer-events-none absolute -top-16 -right-12 w-64 h-64 rounded-full bg-emerald-300/20 blur-3xl" />
                    <div className="pointer-events-none absolute bottom-0 left-1/3 w-48 h-48 rounded-full bg-white/10 blur-2xl" />

                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-xs font-semibold border border-white/20 mb-4">
                                <Wallet size={14} /> Available Balance
                            </div>
                            <p className="text-4xl sm:text-5xl font-black tracking-tight">
                                ₦{balance.toLocaleString()}
                            </p>
                            <p className="text-xs sm:text-sm text-emerald-100/90 mt-2">
                                Ready for instant consultations &amp; bookings
                            </p>
                        </div>

                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100 bg-white/10 px-3 py-1.5 rounded-xl border border-white/15 w-fit">
                            <ShieldCheck size={14} className="text-emerald-300" /> Secured Wallet
                        </div>
                    </div>
                </div>

                {/* Top-up */}
                {user && profile && (
                    <div className="bg-white rounded-3xl border border-border p-1 shadow-sm">
                        <WalletTopUp
                            userEmail={profile.email || user.email || ''}
                            userId={user.id}
                            currentBalance={balance}
                            onSuccess={(newBalance) => setBalance(newBalance)}
                        />
                    </div>
                )}

                {/* Transaction History */}
                <div className="bg-white rounded-3xl border border-border overflow-hidden shadow-sm">
                    <div className="px-6 py-5 border-b border-border flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                                <Receipt size={18} />
                            </span>
                            <div>
                                <h3 className="font-bold text-text-primary text-base">Transaction History</h3>
                                <p className="text-xs text-text-secondary">
                                    {transactions.length} {transactions.length === 1 ? 'record' : 'records'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {loading ? (
                        <div className="p-6 space-y-3">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
                            ))}
                        </div>
                    ) : transactions.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <div className="w-12 h-12 rounded-2xl bg-gray-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                                <Receipt size={22} />
                            </div>
                            <p className="text-sm font-semibold text-text-primary">No transactions yet</p>
                            <p className="text-xs text-text-secondary">
                                Your wallet top-ups and consultation payments will appear here.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-border">
                            {transactions.map((tx) => {
                                const isCredit = tx.amount > 0;
                                return (
                                    <div
                                        key={tx.id}
                                        className="flex items-center justify-between px-5 sm:px-6 py-4 hover:bg-gray-50/70 transition-colors gap-3"
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div
                                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                                    isCredit
                                                        ? 'bg-emerald-50 text-emerald-600'
                                                        : 'bg-red-50 text-red-500'
                                                }`}
                                            >
                                                {isCredit ? (
                                                    <ArrowUpCircle size={18} />
                                                ) : (
                                                    <ArrowDownCircle size={18} />
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-semibold text-text-primary text-sm capitalize truncate">
                                                    {tx.type?.replace(/_/g, ' ') || 'Transaction'}
                                                </p>
                                                <p className="text-xs text-text-secondary mt-0.5">
                                                    {tx.created_at
                                                        ? new Date(tx.created_at).toLocaleString()
                                                        : '—'}
                                                </p>
                                            </div>
                                        </div>
                                        <span
                                            className={`font-extrabold text-base sm:text-lg shrink-0 ${
                                                isCredit ? 'text-emerald-600' : 'text-text-primary'
                                            }`}
                                        >
                                            {isCredit ? '+' : '-'}₦{Math.abs(tx.amount).toLocaleString()}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
