'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { CreditCard, Plus, Trash2, AlertCircle, CheckCircle2, Eye, ArrowLeft } from 'lucide-react';

const PLATFORM_COMMISSION_RATE = 0.20; // 20% default Medlud commission (admin-controlled)

export default function DoctorRateCardPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newService, setNewService] = useState({
    service_name: '',
    description: '',
    consultation_type: 'video',
    price_ngn: '8000',
    duration_minutes: '30',
  });

  const loadServices = async (uid: string) => {
    setLoading(true);
    const res = await fetch(`/api/practice/services?providerId=${uid}`);
    const data = await res.json();
    setServices(data.services || []);
    setLoading(false);
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
        loadServices(user.id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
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
        }),
      });
      if (res.ok) {
        setNewService({
          service_name: '',
          description: '',
          consultation_type: 'video',
          price_ngn: '8000',
          duration_minutes: '30',
        });
        await loadServices(userId);
      }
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
    await loadServices(userId);
  };

  const deleteService = async (id: string) => {
    if (!userId) return;
    const { data: { session } } = await supabase.auth.getSession();
    await fetch(`/api/practice/services?id=${id}`, {
      method: 'DELETE',
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    });
    await loadServices(userId);
  };

  const previewPrice = Number(newService.price_ngn) || 0;
  const estCommission = previewPrice * PLATFORM_COMMISSION_RATE;
  const estEarnings = previewPrice - estCommission;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <Link href="/dashboard/doctor/my-practice" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full mb-2 ml-2">
          <CreditCard size={14} /> MY RATE CARD
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">Consultation Rate Card Builder</h1>
        <p className="text-sm text-text-secondary mt-1">
          Configure your own consultation prices in Nigerian Naira (₦). Medlud platform commission is {PLATFORM_COMMISSION_RATE * 100}% (managed by Medlud administrators).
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
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Consultation Type</label>
            <select
              value={newService.consultation_type}
              onChange={(e) => setNewService({ ...newService, consultation_type: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-border text-sm bg-white"
            >
              <option value="chat">Chat Consultation</option>
              <option value="audio">Audio Consultation</option>
              <option value="video">Video Consultation</option>
              <option value="follow_up">Follow-up Consultation</option>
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
            <Plus size={16} /> Add to Rate Card
          </Button>
        </form>

        {/* Rate Card List */}
        <div className="lg:col-span-2 space-y-4">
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
                  <div className="flex items-center gap-2">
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
                </div>

                <div className="flex items-center gap-2 shrink-0">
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
      </div>
    </div>
  );
}
