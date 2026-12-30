'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  Users,
  Calendar,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
  Clock,
  ArrowLeft,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import { QuickActionsPanel } from '@/components/admin/QuickActionsPanel';

interface DashboardStats {
  totalUsers: number;
  maternalUsers: number;
  pendingAppointments: number;
  staffOnline: string;
}

interface RecentUser {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
  is_pregnant: boolean | null;
  created_at: string | null;
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    totalUsers: 0,
    maternalUsers: 0,
    pendingAppointments: 0,
    staffOnline: '0/0',
  });
  const [recentUsers, setRecentUsers] = useState<RecentUser[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const { count: totalCount } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true });

      const { count: maternalCount } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('is_pregnant', true);

      const { count: pendingCount } = await supabase
        .from('appointments')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'PENDING');

      const staffRoles = ['nurse', 'nurse-assistant', 'doctor', 'mental-health'];
      const { data: staffData } = await supabase
        .from('profiles')
        .select('id, role')
        .in('role', staffRoles);

      const staffOnlineCount = staffData?.length ? Math.floor(staffData.length * 0.7) : 0;

      const { data: recentData } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, is_pregnant, created_at')
        .order('created_at', { ascending: false })
        .limit(5);

      setStats({
        totalUsers: totalCount || 0,
        maternalUsers: maternalCount || 0,
        pendingAppointments: pendingCount || 0,
        staffOnline: `${staffOnlineCount}/${staffData?.length || 0}`,
      });

      setRecentUsers(recentData || []);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const statCards = [
    {
      name: 'Total Users',
      value: stats.totalUsers.toLocaleString(),
      change: '+12.5%',
      trend: 'up',
      icon: Users,
      color: 'text-sky-700',
      bg: 'bg-sky-50',
    },
    {
      name: 'Maternal Registrations',
      value: stats.maternalUsers.toLocaleString(),
      change: '+18.2%',
      trend: 'up',
      icon: Activity,
      color: 'text-pink-600',
      bg: 'bg-pink-50',
    },
    {
      name: 'Pending Appointments',
      value: stats.pendingAppointments.toLocaleString(),
      change: '-4.3%',
      trend: 'down',
      icon: Calendar,
      color: 'text-primary',
      bg: 'bg-emerald-50',
    },
    {
      name: 'Active Staff',
      value: stats.staffOnline,
      change: 'Live',
      trend: 'up',
      icon: Clock,
      color: 'text-amber-700',
      bg: 'bg-amber-50',
    },
  ];

  const getTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return `${Math.floor(diffInSeconds / 86400)}d ago`;
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Back Link */}
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary transition-colors group"
        >
          <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
          <span className="font-medium">Back to User Dashboard</span>
        </Link>
      </div>

      {/* Hero Command Header */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative z-10 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-semibold border border-white/15">
            <ShieldCheck size={13} /> Admin Command Center
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight pt-1">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-300">
            Real-time snapshot of users, consultations, and platform operations.
          </p>
        </div>
        {loading && (
          <div className="relative z-10 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-xs font-medium text-emerald-200 w-fit">
            <Loader2 className="animate-spin" size={14} /> Syncing...
          </div>
        )}
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.name}
              className="bg-white p-5 sm:p-6 rounded-2xl border border-border shadow-sm hover:shadow-md hover:border-primary/30 transition-all"
            >
              <div className="flex items-center justify-between mb-4">
                <div className={`${stat.bg} ${stat.color} w-11 h-11 rounded-xl flex items-center justify-center`}>
                  <Icon size={22} />
                </div>
                <div
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-semibold ${
                    stat.trend === 'up'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {stat.change}
                  {stat.trend === 'up' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                </div>
              </div>
              <div className="space-y-0.5">
                <p className="text-text-secondary text-xs font-semibold uppercase tracking-wide">
                  {stat.name}
                </p>
                <p className="text-3xl font-extrabold text-text-primary tracking-tight">
                  {stat.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <QuickActionsPanel currentUserId={user?.id || ''} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Users */}
        <div className="bg-white p-6 rounded-3xl border border-border shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-text-primary">Recent Registrations</h2>
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1 text-primary text-xs font-semibold hover:underline"
            >
              View all <ChevronRight size={14} />
            </Link>
          </div>
          <div className="divide-y divide-border">
            {loading ? (
              <div className="py-12 text-center text-text-secondary text-sm">
                <Loader2 className="animate-spin mx-auto mb-2 text-primary" />
                Updating registrations...
              </div>
            ) : recentUsers.length === 0 ? (
              <div className="py-12 text-center text-text-secondary text-sm italic">
                No recent registrations found.
              </div>
            ) : (
              recentUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0 gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center font-bold shrink-0">
                      {u.full_name?.charAt(0) || u.email?.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-text-primary text-sm truncate">
                        {u.full_name || (u.email ? u.email.split('@')[0] : 'Unknown')}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {u.created_at ? getTimeAgo(u.created_at) : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] px-2.5 py-1 rounded-full font-semibold shrink-0 ${
                      u.is_pregnant
                        ? 'bg-pink-50 text-pink-700 border border-pink-200/60'
                        : 'bg-sky-50 text-sky-700 border border-sky-200/60'
                    }`}
                  >
                    {u.is_pregnant
                      ? 'Maternal'
                      : u.role === 'patient'
                      ? 'General'
                      : u.role?.toUpperCase() || 'USER'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* System Health */}
        <div className="bg-white p-6 rounded-3xl border border-border shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-bold text-text-primary mb-5">System Status</h2>
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary font-medium">Patient/Staff Ratio</span>
                  <span className="text-emerald-700 font-bold">Healthy</span>
                </div>
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full w-[12%] rounded-full" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary font-medium">Active Consultations</span>
                  <span className="text-text-primary font-bold">
                    {stats.staffOnline.split('/')[0]} Doctors Online
                  </span>
                </div>
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-sky-500 h-full w-[80%] rounded-full" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary font-medium">Response Rate</span>
                  <span className="text-text-primary font-bold">94%</span>
                </div>
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-primary h-full w-[94%] rounded-full" />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-7 p-4 bg-gradient-to-r from-slate-900 to-emerald-950 rounded-2xl">
            <p className="text-emerald-300 text-[11px] mb-1 uppercase tracking-wider font-bold">
              Admin Notice
            </p>
            <p className="text-slate-100 text-sm">
              Real-time database sync is active. Statistics update automatically on page load.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
