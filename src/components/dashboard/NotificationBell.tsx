'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Bell,
  Calendar,
  Video,
  Stethoscope,
  Info,
  CreditCard,
  FlaskConical,
  Volume2,
  VolumeX,
  CheckCheck,
  Loader2,
  BellRing,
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
  registerNotificationServiceWorker,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '@/lib/notification-alerts';

interface NotificationBellProps {
  variant?: 'hero' | 'light';
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ variant = 'light' }) => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>('default');
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    setMuted(isSoundMuted());
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserPerm(Notification.permission);
      registerNotificationServiceWorker();
    } else {
      setBrowserPerm('unsupported');
    }
  }, []);

  const triggerAlertsForNew = useCallback((items: UserNotification[]) => {
    if (!initializedRef.current) {
      items.forEach((n) => seenIdsRef.current.add(n.id));
      initializedRef.current = true;
      return;
    }

    const newlyArrived = items.filter((n) => !seenIdsRef.current.has(n.id) && !n.is_read);
    items.forEach((n) => seenIdsRef.current.add(n.id));

    if (newlyArrived.length > 0) {
      playNotificationSound();
      const latest = newlyArrived[0];
      showBrowserNotification({
        title: latest.title,
        body: latest.message,
        url: latest.action_url || '/dashboard/notifications',
        tag: latest.id,
      });
    }
  }, []);

  const fetchNotifications = useCallback(
    async (silent = false) => {
      if (!user?.id) return;
      if (!silent) setLoading(true);
      try {
        const data = await getUserNotifications(user.id);
        setNotifications(data);
        triggerAlertsForNew(data);
      } catch (err) {
        console.error('Error loading notifications:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user?.id, triggerAlertsForNew]
  );

  useEffect(() => {
    if (!user?.id) return;
    initializedRef.current = false;
    seenIdsRef.current = new Set();
    fetchNotifications(false);

    const channel = supabase
      .channel(`user_notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const incoming = payload.new as UserNotification;
          if (!incoming?.id) return;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });
          if (!seenIdsRef.current.has(incoming.id)) {
            seenIdsRef.current.add(incoming.id);
            playNotificationSound();
            showBrowserNotification({
              title: incoming.title,
              body: incoming.message,
              url: incoming.action_url || '/dashboard/notifications',
              tag: incoming.id,
            });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const updated = payload.new as UserNotification;
          if (!updated?.id) return;
          setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        }
      )
      .subscribe();

    const poll = setInterval(() => {
      fetchNotifications(true);
    }, 15000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [user?.id, fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    try {
      await markUserNotificationAsRead(id);
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    if (!user?.id || unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await (supabase as any)
        .from('user_notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('is_read', false);
    } catch {
      // ignore
    }
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) {
      playNotificationSound();
    }
  };

  const handleEnableBrowserAlerts = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      playNotificationSound();
      showBrowserNotification({
        title: 'Medlud Alerts Enabled',
        body: 'You will receive sound and lockscreen alerts for consultations, payments, and doctor updates.',
        url: '/dashboard/notifications',
      });
    }
  };

  const getIcon = (type: string) => {
    switch ((type || '').toUpperCase()) {
      case 'APPOINTMENT':
        return <Calendar size={15} className="text-blue-600" />;
      case 'TELEMEDICINE':
        return <Video size={15} className="text-purple-600" />;
      case 'PRESCRIPTION':
        return <Stethoscope size={15} className="text-emerald-600" />;
      case 'PAYMENT':
        return <CreditCard size={15} className="text-emerald-600" />;
      case 'REFERRAL':
        return <FlaskConical size={15} className="text-amber-600" />;
      default:
        return <Info size={15} className="text-gray-600" />;
    }
  };

  const getBg = (type: string) => {
    switch ((type || '').toUpperCase()) {
      case 'APPOINTMENT':
        return 'bg-blue-100';
      case 'TELEMEDICINE':
        return 'bg-purple-100';
      case 'PRESCRIPTION':
      case 'PAYMENT':
        return 'bg-emerald-100';
      case 'REFERRAL':
        return 'bg-amber-100';
      default:
        return 'bg-gray-100';
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) fetchNotifications(true);
        }}
        className={
          variant === 'hero'
            ? 'relative p-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/20 text-white transition-colors'
            : 'relative bg-white p-2 rounded-full border border-border hover:bg-gray-50 transition-colors text-text-secondary hover:text-primary'
        }
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell size={18} className={variant === 'light' ? 'sm:w-6 sm:h-6' : ''} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-white shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-50 bg-black/20 sm:bg-transparent" onClick={() => setIsOpen(false)} />
          <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-border z-[60] overflow-hidden text-left text-text-primary max-h-[calc(100dvh-5.5rem)] flex flex-col">
            <div className="p-3.5 border-b border-border bg-gray-50/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-text-primary">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="p-1.5 rounded-lg hover:bg-gray-200/70 text-text-secondary"
                  title={muted ? 'Unmute notification sound' : 'Mute notification sound'}
                >
                  {muted ? <VolumeX size={15} /> : <Volume2 size={15} className="text-primary" />}
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1 px-1.5 py-1"
                  >
                    <CheckCheck size={13} /> Mark read
                  </button>
                )}
              </div>
            </div>

            {browserPerm === 'default' && (
              <div className="px-3.5 py-2.5 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between gap-2">
                <span className="text-[11px] text-emerald-900 font-medium flex items-center gap-1.5">
                  <BellRing size={13} className="text-emerald-700 shrink-0" />
                  Enable device &amp; lockscreen alerts
                </span>
                <button
                  type="button"
                  onClick={handleEnableBrowserAlerts}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-primary text-white hover:bg-primary/90 shrink-0"
                >
                  Enable
                </button>
              </div>
            )}

            <div className="flex-1 max-h-[60dvh] sm:max-h-[360px] overflow-y-auto divide-y divide-border">
              {loading ? (
                <div className="p-8 text-center text-text-secondary">
                  <Loader2 size={22} className="mx-auto mb-2 animate-spin text-primary" />
                  <p className="text-xs">Loading notifications...</p>
                </div>
              ) : notifications.length > 0 ? (
                notifications.slice(0, 12).map((n) => (
                  <Link
                    key={n.id}
                    href={n.action_url || '/dashboard/notifications'}
                    onClick={() => {
                      if (!n.is_read) handleMarkAsRead(n.id);
                      setIsOpen(false);
                    }}
                    className={`block p-3.5 hover:bg-gray-50 transition-colors ${!n.is_read ? 'bg-emerald-50/40' : ''}`}
                  >
                    <div className="flex gap-3">
                      <div className={`mt-0.5 p-2 rounded-full h-fit shrink-0 ${getBg(n.type)}`}>
                        {getIcon(n.type)}
                      </div>
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-xs sm:text-sm font-semibold truncate ${!n.is_read ? 'text-text-primary' : 'text-text-secondary'}`}>
                            {n.title}
                          </p>
                          {!n.is_read && <span className="w-2 h-2 bg-primary rounded-full shrink-0 mt-1.5" />}
                        </div>
                        <p className="text-xs text-text-secondary line-clamp-2">{n.message}</p>
                        <div className="flex items-center gap-2 pt-0.5 text-[10px] text-text-secondary">
                          <span className="uppercase font-bold tracking-wider border border-border px-1.5 py-0.5 rounded">
                            {n.type}
                          </span>
                          <span>• {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="p-8 text-center text-text-secondary">
                  <Bell size={28} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-xs">No notifications yet.</p>
                </div>
              )}
            </div>

            <div className="p-2.5 border-t border-border bg-gray-50/80 text-center">
              <Link
                href="/dashboard/notifications"
                onClick={() => setIsOpen(false)}
                className="text-xs font-bold text-primary hover:underline"
              >
                View All Notifications
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
