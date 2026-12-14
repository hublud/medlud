'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Calendar, ArrowLeft, Save, Clock } from 'lucide-react';

const DEFAULT_DAYS = [
  { day: 'Monday', enabled: true, start: '09:00', end: '17:00' },
  { day: 'Tuesday', enabled: true, start: '09:00', end: '17:00' },
  { day: 'Wednesday', enabled: true, start: '09:00', end: '17:00' },
  { day: 'Thursday', enabled: true, start: '09:00', end: '17:00' },
  { day: 'Friday', enabled: true, start: '09:00', end: '17:00' },
  { day: 'Saturday', enabled: false, start: '10:00', end: '14:00' },
  { day: 'Sunday', enabled: false, start: '10:00', end: '14:00' },
];

export default function DoctorAvailabilityPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [schedule, setSchedule] = useState(DEFAULT_DAYS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
        const res = await fetch(`/api/practice/availability?providerId=${user.id}`);
        const data = await res.json();
        if (Array.isArray(data.availability) && data.availability.length > 0) {
          setSchedule(data.availability);
        }
      }
      setLoading(false);
    });
  }, []);

  const updateDay = (index: number, field: string, value: any) => {
    setSchedule((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/practice/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider_id: userId, availability: schedule }),
      });
      if (res.ok) {
        setSavedMsg('Availability saved and synced with Practice Setup.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <Link href="/dashboard/doctor/my-practice" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary flex items-center gap-2">
          <Calendar className="text-primary" /> My Availability
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Set the days of the week and hours patients can book consultations with you.
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading availability...</div>
      ) : (
        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
          {savedMsg && (
            <div className="p-3 rounded-xl bg-primary/10 text-primary text-sm font-medium">
              {savedMsg}
            </div>
          )}

          <div className="divide-y divide-border">
            {schedule.map((item, idx) => (
              <div key={item.day} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                    disabled={!item.enabled}
                    value={item.start}
                    onChange={(e) => updateDay(idx, 'start', e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-border text-sm disabled:opacity-40"
                  />
                  <span className="text-text-secondary">to</span>
                  <input
                    type="time"
                    disabled={!item.enabled}
                    value={item.end}
                    onChange={(e) => updateDay(idx, 'end', e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-border text-sm disabled:opacity-40"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <Button type="submit" variant="primary" disabled={saving || !userId} className="flex items-center gap-2">
              <Save size={16} /> {saving ? 'Saving...' : 'Save Availability'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
