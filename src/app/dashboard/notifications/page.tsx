'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Bell,
  ArrowLeft,
  Calendar,
  Video,
  Stethoscope,
  CreditCard,
  FlaskConical,
  Info,
  CheckCheck,
  Volume2,
  VolumeX,
  BellRing,
  Loader2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  getUserNotifications,
  markUserNotificationAsRead,
  UserNotification,
} from '@/utils/notifications';
import {
  isSoundMuted,
  setSoundMuted,
  playNotificationSound,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '@/lib/notification-alerts';
import { Button } from '@/components/ui/Button';

export default function NotificationsPage() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'APPOINTMENT' | 'PAYMENT' | 'CLINICAL'>('ALL');
  const [muted, setMuted] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>('default');

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const data = await getUserNotifications(user.id);
      setNotifications(data);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    setMuted(isSoundMuted());
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserPerm(Notification.permission);
    } else {
      setBrowserPerm('unsupported');
    }
    load();
  }, [load]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await markUserNotificationAsRead(id).catch(() => {});
  };

  const handleMarkAllRead = async () => {
    if (!user?.id || unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await (supabase as any)
      .from('user_notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('is_read', false);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) playNotificationSound();
  };

  const handleEnableBrowserAlerts = async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      playNotificationSound();
      showBrowserNotification({
        title: 'Medlud Push Alerts Active',
        body: 'You will receive alerts even when your browser is minimized or locked.',
        url: '/dashboard/notifications',
      });
    }
  };

  const filtered = notifications.filter((n) => {
    const t = String(n.type || '').toUpperCase();
    if (filter === 'UNREAD') return !n.is_read;
    if (filter === 'APPOINTMENT') return t === 'APPOINTMENT' || t === 'TELEMEDICINE';
    if (filter === 'PAYMENT') return t === 'PAYMENT';
    if (filter === 'CLINICAL') return t === 'PRESCRIPTION' || t === 'REFERRAL';
    return true;
  });

  const getIcon = (type: string) => {
    switch ((type || '').toUpperCase()) {
      case 'APPOINTMENT':
        return <Calendar size={18} className="text-blue-600" />;
      case 'TELEMEDICINE':
        return <Video size={18} className="text-purple-600" />;
      case 'PRESCRIPTION':
        return <Stethoscope size={18} className="text-emerald-600" />;
      case 'PAYMENT':
        return <CreditCard size={18} className="text-emerald-600" />;
      case 'REFERRAL':
        return <FlaskConical size={18} className="text-amber-600" />;
      default:
        return <Info size={18} className="text-gray-600" />;
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="w-10 h-10 rounded-full bg-white border border-border flex items-center justify-center hover:bg-gray-50"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
                Notifications
                {unreadCount > 0 && (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700">
                    {unreadCount} unread
                  </span>
                )}
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary">
                Consultation updates, payments, care requests, and prescriptions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleToggleMute} className="gap-1.5">
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} className="text-primary" />}
              {muted ? 'Sound Muted' : 'Sound On'}
            </Button>
            {browserPerm !== 'granted' && browserPerm !== 'unsupported' && (
              <Button size="sm" variant="primary" onClick={handleEnableBrowserAlerts} className="gap-1.5">
                <BellRing size={14} /> Enable Lockscreen Alerts
              </Button>
            )}
            {unreadCount > 0 && (
              <Button size="sm" variant="outline" onClick={handleMarkAllRead} className="gap-1.5">
                <CheckCheck size={14} /> Mark All Read
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', 'All'],
              ['UNREAD', `Unread (${unreadCount})`],
              ['APPOINTMENT', 'Consultations'],
              ['PAYMENT', 'Payments'],
              ['CLINICAL', 'Prescriptions & Requests'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === key
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white text-text-secondary border-border hover:bg-gray-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden divide-y divide-border">
          {loading ? (
            <div className="p-12 text-center text-text-secondary">
              <Loader2 size={28} className="mx-auto mb-2 animate-spin text-primary" />
              <p className="text-sm">Loading notifications...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-text-secondary">
              <Bell size={36} className="mx-auto mb-3 text-gray-300" />
              <p className="text-sm font-medium">No notifications in this view.</p>
            </div>
          ) : (
            filtered.map((n) => (
              <Link
                key={n.id}
                href={n.action_url || '/dashboard'}
                onClick={() => {
                  if (!n.is_read) handleMarkAsRead(n.id);
                }}
                className={`block p-4 sm:p-5 hover:bg-gray-50 transition-colors ${
                  !n.is_read ? 'bg-emerald-50/40' : ''
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-xl bg-gray-100 shrink-0 mt-0.5">{getIcon(n.type)}</div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${!n.is_read ? 'text-text-primary' : 'text-text-secondary'}`}>
                        {n.title}
                      </h3>
                      {!n.is_read && <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />}
                    </div>
                    <p className="text-xs sm:text-sm text-text-secondary">{n.message}</p>
                    <p className="text-[11px] text-text-secondary pt-1">
                      <span className="uppercase font-bold mr-2">{n.type}</span>
                      • {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
