'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { DEFAULT_AVAILABILITY_SCHEDULE, AvailabilityDay } from '@/utils/dateUtils';
import {
  CreditCard,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Eye,
  ArrowLeft,
  Calendar,
  Clock,
  Save,
} from 'lucide-react';

const PLATFORM_COMMISSION_RATE = 0.20; // 20% default Medlud commission (admin-controlled)

export default function DoctorRateCardPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [services, setServices] = useState<any[]>([]);
  const [editingService, setEditingService] = useState<{ id: string; price: string; duration: string; enabled: boolean } | null>(null);
  const [schedule, setSchedule] = useState<AvailabilityDay[]>(DEFAULT_AVAILABILITY_SCHEDULE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingAvail, setSavingAvail] = useState(false);
  const [serviceMsg, setServiceMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [availMsg, setAvailMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [newService, setNewService] = useState({
    service_name: '',
    description: '',
    consultation_type: 'video',
    price_ngn: '8000',
    duration_minutes: '30',
  });

  const loadAll = async (uid: string) => {
    setLoading(true);
    try {
      const [svcRes, availRes] = await Promise.all([
        fetch(`/api/practice/services?providerId=${uid}`),
        fetch(`/api/practice/availability?providerId=${uid}`),
      ]);
      const svcData = await svcRes.json();
      const availData = await availRes.json();
      setServices(svcData.services || []);
      if (Array.isArray(availData.availability) && availData.availability.length > 0) {
        setSchedule(availData.availability);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
        loadAll(user.id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
    setServiceMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/practice/services', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          provider_id: userId,
          provider_type: 'doctor',
          ...newService,
          price_ngn: Number(newService.price_ngn),
          duration_minutes: Number(newService.duration_minutes),
          is_published: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setServiceMsg({ type: 'error', text: data.error || 'Could not add service.' });
        return;
      }
      setNewService({
        service_name: '',
        description: '',
        consultation_type: 'video',
        price_ngn: '8000',
        duration_minutes: '30',
      });
      setServiceMsg({ type: 'success', text: 'Service added to your rate card.' });
      await loadAll(userId);
    } catch (err: any) {
      setServiceMsg({ type: 'error', text: err.message || 'Could not add service.' });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (svc: any) => {
    if (!userId) return;
    const { data: { session } } = await supabase.auth.getSession();
    await fetch('/api/practice/services', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify({ id: svc.id, is_published: !svc.is_published }),
    });
    await loadAll(userId);
  };

  const saveService = async () => {
    if (!editingService || !userId) return;
    const price = Number(editingService.price);
    const duration = Number(editingService.duration);
    if (!editingService.price || !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(duration) || duration < 5 || duration > 240) {
      setServiceMsg({ type: 'error', text: 'Enter a valid price and a duration between 5 and 240 minutes.' });
      return;
    }
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/practice/services', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ id: editingService.id, price_ngn: price, duration_minutes: duration, is_enabled: editingService.enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update service.');
      setEditingService(null);
      setServiceMsg({ type: 'success', text: 'Service updated.' });
      await loadAll(userId);
    } catch (err: any) {
      setServiceMsg({ type: 'error', text: err.message || 'Could not update service.' });
    } finally {
      setSaving(false);
    }
  };

  const deleteService = async (id: string) => {
    if (!userId) return;
    const { data: { session } } = await supabase.auth.getSession();
    await fetch(`/api/practice/services?id=${id}`, {
      method: 'DELETE',
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    });
    await loadAll(userId);
  };

  const updateDay = (index: number, field: keyof AvailabilityDay, value: any) => {
    setSchedule((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSavingAvail(true);
    setAvailMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/practice/availability', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ provider_id: userId, availability: schedule }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAvailMsg({ type: 'error', text: data.error || 'Could not save available times.' });
        return;
      }
      setAvailMsg({
        type: 'success',
        text: 'Available times saved! Patients can now pick from these slots when booking.',
      });
    } catch (err: any) {
      setAvailMsg({ type: 'error', text: err.message || 'Could not save available times.' });
    } finally {
      setSavingAvail(false);
    }
  };

  const previewPrice = Number(newService.price_ngn) || 0;
  const estCommission = previewPrice * PLATFORM_COMMISSION_RATE;
  const estEarnings = previewPrice - estCommission;
  const enabledDaysCount = new Set(schedule.filter((d) => d.enabled).map((d) => d.day)).size;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6 pb-20">
      <div>
        <Link href="/dashboard/doctor/my-practice" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full mb-2 ml-2">
          <CreditCard size={14} /> MY RATE CARD &amp; HOURS
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">Consultation Rate Card &amp; Available Times</h1>
        <p className="text-sm text-text-secondary mt-1">
          Configure your consultation prices in Nigerian Naira (₦) and the days/hours patients can book. Medlud platform commission is {PLATFORM_COMMISSION_RATE * 100}%.
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-sm text-amber-900">
        <AlertCircle size={18} className="shrink-0 mt-0.5 text-amber-600" />
        <div>
          <strong>Price Change Policy:</strong> Updating a service price only affects future bookings. All previously confirmed and paid bookings retain their agreed transaction snapshot price.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add Service Form */}
        <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-text-primary">Add Consultation Service</h2>
          {serviceMsg && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border ${
                serviceMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {serviceMsg.text}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Consultation Type</label>
            <select
              value={newService.consultation_type}
              onChange={(e) => setNewService({ ...newService, consultation_type: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-border text-sm bg-white"
            >
              <option value="chat">Chat Consultation</option>
              <option value="audio">Audio / Voice Consultation</option>
              <option value="video">Video Consultation</option>
              <option value="follow_up">Follow-up Consultation (Video)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Service Name</label>
            <input
              required
              value={newService.service_name}
              onChange={(e) => setNewService({ ...newService, service_name: e.target.value })}
              placeholder="e.g. Video Consultation"
              className="w-full px-3 py-2 rounded-xl border border-border text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Price (₦)</label>
              <input
                type="number"
                min="0"
                required
                value={newService.price_ngn}
                onChange={(e) => setNewService({ ...newService, price_ngn: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Duration (mins)</label>
              <input
                type="number"
                min="5"
                max="240"
                required
                value={newService.duration_minutes}
                onChange={(e) => setNewService({ ...newService, duration_minutes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Description</label>
            <textarea
              rows={2}
              value={newService.description}
              onChange={(e) => setNewService({ ...newService, description: e.target.value })}
              placeholder="What is included in this consultation?"
              className="w-full px-3 py-2 rounded-xl border border-border text-sm"
            />
          </div>

          {/* Transparent Earnings Breakdown */}
          <div className="bg-gray-50 rounded-xl p-3.5 border border-border space-y-1.5 text-xs">
            <div className="font-semibold text-text-primary mb-1">Estimated Earnings Breakdown</div>
            <div className="flex justify-between text-text-secondary">
              <span>Consultation Price:</span>
              <span className="font-medium text-text-primary">₦{previewPrice.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-text-secondary">
              <span>Estimated Medlud Commission ({PLATFORM_COMMISSION_RATE * 100}%):</span>
              <span>-₦{estCommission.toLocaleString()}</span>
            </div>
            <div className="flex justify-between font-bold text-primary pt-1 border-t border-border">
              <span>Estimated Doctor Earnings:</span>
              <span>₦{estEarnings.toLocaleString()}</span>
            </div>
          </div>

          <Button type="submit" variant="primary" disabled={saving || !userId} className="w-full flex items-center justify-center gap-1.5">
            <Plus size={16} /> {saving ? 'Adding...' : 'Add to Rate Card'}
          </Button>
        </form>

        {/* Rate Card List + Available Consultation Times */}
        <div className="lg:col-span-2 space-y-6">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-text-primary">Your Consultation Services</h2>
            {loading ? (
              <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">Loading rate card...</div>
            ) : services.length === 0 ? (
              <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">
                No services configured yet. Add your first consultation service on the left.
              </div>
            ) : (
              services.map((svc) => (
                <div key={svc.id} className="bg-white rounded-2xl border border-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-text-primary">{svc.service_name}</h3>
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 text-xs font-medium text-text-secondary uppercase">
                        {svc.consultation_type}
                      </span>
                      {svc.is_published ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                          <CheckCircle2 size={12} /> Published
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">Draft</span>
                      )}
                    </div>
                    <p className="text-sm text-text-secondary mt-1">{svc.description || 'Standard consultation'}</p>
                    <div className="text-sm font-bold text-primary mt-2">
                      ₦{Number(svc.price_ngn).toLocaleString()} • {svc.duration_minutes} mins
                    </div>
                    {editingService && editingService.id === svc.id && (
                      <div className="mt-3 flex flex-wrap items-end gap-3">
                        <label className="text-xs">Price (₦)
                          <input type="number" min="0" value={editingService.price}
                            onChange={(e) => setEditingService({ ...editingService, price: e.target.value })}
                            className="block w-28 border border-border rounded-lg p-2" />
                        </label>
                        <label className="text-xs">Minutes
                          <input type="number" min="5" max="240" value={editingService.duration}
                            onChange={(e) => setEditingService({ ...editingService, duration: e.target.value })}
                            className="block w-20 border border-border rounded-lg p-2" />
                        </label>
                        <label className="text-xs flex items-center gap-1">
                          <input type="checkbox" checked={editingService.enabled}
                            onChange={(e) => setEditingService({ ...editingService, enabled: e.target.checked })} /> Enabled
                        </label>
                        <Button size="sm" variant="primary" disabled={saving} onClick={saveService}>Save</Button>
                        <Button size="sm" variant="outline" onClick={() => setEditingService(null)}>Cancel</Button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => setEditingService({
                      id: svc.id, price: String(svc.price_ngn), duration: String(svc.duration_minutes || 20), enabled: Boolean(svc.is_enabled),
                    })}>Edit</Button>
                    <Button size="sm" variant={svc.is_published ? 'outline' : 'primary'} onClick={() => togglePublish(svc)}>
                      <Eye size={14} className="mr-1" /> {svc.is_published ? 'Unpublish' : 'Publish'}
                    </Button>
                    {!svc.is_published && (
                      <Button size="sm" variant="outline" className="text-red-600 border-red-200" onClick={() => deleteService(svc.id)}>
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Available Times Editor synced with /api/practice/availability */}
          <form onSubmit={handleSaveAvailability} className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
              <div>
                <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                  <Calendar size={18} className="text-primary" /> Available Days &amp; Times (WAT)
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Patients will only be able to pick time slots inside your enabled hours below. Slot lengths automatically match each service&apos;s duration.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary shrink-0 self-start sm:self-center">
                {enabledDaysCount} day{enabledDaysCount === 1 ? '' : 's'} active
              </span>
            </div>

            {availMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                  availMsg.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {availMsg.type === 'success' ? (
                  <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle size={15} className="shrink-0 text-red-500" />
                )}
                <span>{availMsg.text}</span>
              </div>
            )}

            <div className="divide-y divide-border">
              {schedule.map((item, idx) => (
                <div key={`${item.day}-${idx}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="flex items-center gap-3 cursor-pointer min-w-[130px]">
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
                    <Clock size={14} className="text-text-secondary shrink-0" />
                    <input
                      type="time"
                      disabled={!item.enabled}
                      value={item.start}
                      onChange={(e) => updateDay(idx, 'start', e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-border text-sm disabled:opacity-40"
                    />
                    <span className="text-text-secondary text-xs">to</span>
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

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-text-secondary">
                All hours use West Africa Time (WAT / GMT+1).{' '}
                <Link href="/dashboard/doctor/availability" className="text-primary hover:underline">
                  Manage additional periods
                </Link>
              </p>
              <Button
                type="submit"
                variant="primary"
                disabled={savingAvail || !userId}
                className="flex items-center gap-2"
              >
                <Save size={16} /> {savingAvail ? 'Saving Hours...' : 'Save Available Times'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
