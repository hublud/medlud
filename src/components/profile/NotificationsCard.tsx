'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { Button } from '@/components/ui/Button';
import { BellRing } from 'lucide-react';
import {
    isSoundMuted,
    setSoundMuted,
    playNotificationSound,
    requestBrowserNotificationPermission,
    showBrowserNotification,
} from '@/lib/notification-alerts';

import { useAuth } from '@/context/AuthContext';

export const NotificationsCard = () => {
    const { profile, updateProfile } = useAuth();
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>('default');

    useEffect(() => {
        setSoundEnabled(!isSoundMuted());
        if (typeof window !== 'undefined' && 'Notification' in window) {
            setBrowserPerm(Notification.permission);
        } else {
            setBrowserPerm('unsupported');
        }
    }, []);

    const settings = {
        appointments: profile?.notify_appointments ?? true,
        healthTips: profile?.notify_health_tips ?? true,
        emergency: profile?.notify_emergency ?? true,
        telemedicine: profile?.notify_telemedicine ?? false
    };

    const handleToggle = async (field: string, value: boolean) => {
        await updateProfile({ [field]: value });
    };

    const handleSoundToggle = (checked: boolean) => {
        setSoundEnabled(checked);
        setSoundMuted(!checked);
        if (checked) {
            playNotificationSound();
        }
    };

    const handleEnableBrowserAlerts = async () => {
        const perm = await requestBrowserNotificationPermission();
        setBrowserPerm(perm);
        if (perm === 'granted') {
            playNotificationSound();
            showBrowserNotification({
                title: 'Medlud Alerts Enabled',
                body: 'You will receive lockscreen and sound alerts for consultations, payments, and doctor updates.',
                url: '/dashboard/notifications',
            });
        }
    };

    return (
        <Card>
            <h2 className="text-lg font-bold text-text-primary mb-4">Notifications</h2>
            <div className="space-y-2 divide-y divide-border">
                <div className="pb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-text-primary">Device &amp; Lockscreen Alerts</p>
                        <p className="text-xs text-text-secondary">
                            {browserPerm === 'granted'
                                ? 'Enabled — alerts appear even when your browser is minimized.'
                                : browserPerm === 'denied'
                                ? 'Blocked in browser settings — allow notifications in your browser site settings.'
                                : browserPerm === 'unsupported'
                                ? 'Browser notifications are not supported on this device.'
                                : 'Get instant alerts for consultations, payments, and care requests.'}
                        </p>
                    </div>
                    {browserPerm === 'granted' ? (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                            Enabled
                        </span>
                    ) : browserPerm === 'default' ? (
                        <Button size="sm" variant="primary" onClick={handleEnableBrowserAlerts} className="gap-1.5">
                            <BellRing size={14} /> Enable Alerts
                        </Button>
                    ) : null}
                </div>
                <Toggle
                    label="Notification Sound Chime"
                    description="Play a chime when new updates arrive"
                    checked={soundEnabled}
                    onChange={handleSoundToggle}
                />
                <Toggle
                    label="Appointment Reminders"
                    checked={settings.appointments}
                    onChange={(checked) => handleToggle('notify_appointments', checked)}
                />
                <Toggle
                    label="Health Tips & Insights"
                    checked={settings.healthTips}
                    onChange={(checked) => handleToggle('notify_health_tips', checked)}
                />
                <Toggle
                    label="Emergency Alerts"
                    description="Critical updates for your area"
                    checked={settings.emergency}
                    onChange={(checked) => handleToggle('notify_emergency', checked)}
                />
                <Toggle
                    label="Telemedicine Updates"
                    checked={settings.telemedicine}
                    onChange={(checked) => handleToggle('notify_telemedicine', checked)}
                />
            </div>
        </Card>
    );
};
