'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { DEFAULT_AVAILABILITY_SCHEDULE, AvailabilityDay } from '@/utils/dateUtils';
import { Calendar, ArrowLeft, Save, Clock, AlertCircle, CheckCircle2, Plus, Trash2 } from 'lucide-react';

export default function DoctorAvailabilityPage() {
  const pathname = usePathname();
  const practiceHref = pathname.startsWith('/dashboard/nurse') ? '/dashboard/nurse/my-practice' : '/dashboard/doctor/my-practice';
  const [userId, setUserId] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<AvailabilityDay[]>(DEFAULT_AVAILABILITY_SCHEDULE);
  const [blockedDates, setBlockedDates] = useState<string[]>([]);
  const [newBlockedDate, setNewBlockedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
        const res = await fetch(`/api/practice/availability?providerId=${user.id}`);
        const data = await res.json();
        if (Array.isArray(data.blocked_dates)) setBlockedDates(data.blocked_dates);
        if (Array.isArray(data.availability) && data.availability.length > 0) {
          setSchedule(data.availability);
        }
      }
      setLoading(false);
    });
  }, []);

  const updateDay = (index: number, field: keyof AvailabilityDay, value: any) => {
    setSchedule((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/practice/availability', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ provider_id: userId, availability: schedule, blocked_dates: blockedDates }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not save availability.' });
        return;
      }
      setFeedback({
        type: 'success',
        text: 'Availability saved! Patients will pick from these slots when booking.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not save availability.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6 pb-20">
      <div>
        <Link href={practiceHref} className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary flex items-center gap-2">
          <Calendar className="text-primary" /> My Availability
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Set the days of the week and hours (WAT / GMT+1) patients can book consultations with you.
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading availability...</div>
      ) : (
        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
          {feedback && (
            <div
              className={`p-3 rounded-xl text-sm font-medium flex items-center gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle size={16} className="shrink-0 text-red-500" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="divide-y divide-border">
            {schedule.map((item, idx) => (
              <div key={`${item.day}-${idx}`} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-center gap-3 cursor-pointer min-w-[140px]">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) => updateDay(idx, 'enabled', e.target.checked)}
                    className="rounded border-border text-primary w-4 h-4"
                  />
                  <span className={`font-semibold text-sm ${item.enabled ? 'text-text-primary' : 'text-text-secondary'}`}>
                    {item.day}
                  </span>
                </label>

                <div className="flex items-center gap-2 text-sm">
                  <Clock size={14} className="text-text-secondary" />
                  <input
                    type="time"
                    aria-label={`${item.day} start time`}
                    disabled={!item.enabled}
                    value={item.start}
                    onChange={(e) => updateDay(idx, 'start', e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-border text-sm disabled:opacity-40"
                  />
                  <span className="text-text-secondary">to</span>
                  <input
                    type="time"
                    aria-label={`${item.day} end time`}
                    disabled={!item.enabled}
                    value={item.end}
                    onChange={(e) => updateDay(idx, 'end', e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-border text-sm disabled:opacity-40"
                  />
                  <button type="button" className="p-1 text-primary" aria-label={`Add period on ${item.day}`}
                    title="Add another period"
                    onClick={() => setSchedule((prev) => [
                      ...prev.slice(0, idx + 1),
                      { day: item.day, enabled: true, start: '17:00', end: '18:00' },
                      ...prev.slice(idx + 1),
                    ])}>
                    <Plus size={16} />
                  </button>
                  {schedule.filter((d) => d.day === item.day).length > 1 && (
                    <button type="button" className="p-1 text-red-600" aria-label={`Remove period on ${item.day}`}
                      onClick={() => setSchedule((prev) => prev.filter((_, i) => i !== idx))}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-3">
            <h2 className="font-semibold text-text-primary">Blocked dates</h2>
            <p className="text-xs text-text-secondary">Patients cannot book on these dates (WAT).</p>
            <div className="flex items-center gap-2">
              <input type="date" aria-label="Date to block" value={newBlockedDate}
                onChange={(e) => setNewBlockedDate(e.target.value)}
                className="border border-border rounded-lg p-2 text-sm" />
              <button type="button" disabled={!newBlockedDate} className="text-primary text-sm font-semibold"
                onClick={() => {
                  if (newBlockedDate) setBlockedDates((prev) => [...new Set([...prev, newBlockedDate])].sort());
                  setNewBlockedDate('');
                }}>Add date</button>
            </div>
            {blockedDates.map((date) => (
              <div key={date} className="flex items-center gap-3 text-sm">
                <span>{date}</span>
                <button type="button" className="text-red-600" onClick={() => setBlockedDates((prev) => prev.filter((d) => d !== date))}>Remove</button>
              </div>
            ))}
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <Link href={pathname.startsWith('/dashboard/nurse') ? practiceHref : '/dashboard/doctor/rate-card'} className="text-xs font-semibold text-primary hover:underline">
              Also manage consultation services &amp; prices →
            </Link>
            <Button type="submit" variant="primary" disabled={saving || !userId} className="flex items-center gap-2">
              <Save size={16} /> {saving ? 'Saving...' : 'Save Availability'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
