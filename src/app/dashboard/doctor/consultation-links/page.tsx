'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Link2, Copy, Check, Share2, MessageCircle, Mail, ArrowLeft } from 'lucide-react';

export default function DoctorConsultationLinksPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [services, setServices] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [isImmediate, setIsImmediate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async (uid: string) => {
    const [svcRes, lnkRes] = await Promise.all([
      fetch(`/api/practice/services?providerId=${uid}`),
      fetch(`/api/consultation-links?providerId=${uid}`),
    ]);
    const svcData = await svcRes.json();
    const lnkData = await lnkRes.json();
    const published = (svcData.services || []).filter((s: any) => s.is_published && s.is_enabled);
    setServices(published);
    if (published.length > 0 && !selectedServiceId) {
      setSelectedServiceId(published[0].id);
    }
    setLinks(lnkData.links || []);
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
        loadData(user.id);
      }
    });
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !selectedServiceId) return;
    setCreating(true);
    try {
      const res = await fetch('/api/consultation-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider_id: userId,
          service_id: selectedServiceId,
          is_immediate: isImmediate,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        }),
      });
      if (res.ok) {
        await loadData(userId);
      }
    } finally {
      setCreating(false);
    }
  };

  const getUrl = (token: string) => {
    if (typeof window === 'undefined') return `/c/${token}`;
    return `${window.location.origin}/c/${token}`;
  };

  const copyLink = (id: string, token: string) => {
    navigator.clipboard.writeText(getUrl(token));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <Link href="/dashboard/doctor/my-practice" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full mb-2 ml-2">
          <Link2 size={14} /> CONSULTATION LINKS
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">Doctor Consultation Link Generator</h1>
        <p className="text-sm text-text-secondary mt-1">
          Generate secure consultation links for your existing patients using services and prices directly from your published rate card.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-text-secondary mb-1">Select Published Rate Card Service</label>
            <select
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm bg-white"
            >
              {services.length === 0 ? (
                <option value="">No published services on your rate card</option>
              ) : (
                services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.service_name} ({s.consultation_type}) — ₦{Number(s.price_ngn).toLocaleString()} / {s.duration_minutes} mins
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Recommended Date &amp; Time</label>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm bg-white"
            />
          </div>
          <Button type="submit" variant="primary" disabled={creating || services.length === 0}>
            {creating ? 'Generating...' : 'Generate Secure Link'}
          </Button>
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-text-primary cursor-pointer">
          <input
            type="checkbox"
            checked={isImmediate}
            onChange={(e) => setIsImmediate(e.target.checked)}
            className="rounded border-border text-primary"
          />
          Immediate consultation (patient can join right after payment)
        </label>
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-text-primary">Generated Links</h2>
        {links.length === 0 ? (
          <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary text-sm">
            No consultation links generated yet.
          </div>
        ) : (
          links.map((lnk) => {
            const url = getUrl(lnk.token);
            return (
              <div key={lnk.id} className="bg-white rounded-2xl border border-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {lnk.booking_reference}
                    </span>
                    <span className="text-xs font-medium uppercase text-text-secondary">{lnk.consultation_type}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-text-primary capitalize">{lnk.status}</span>
                  </div>
                  <div className="text-sm font-bold text-text-primary mt-1.5">
                    ₦{Number(lnk.agreed_price_ngn).toLocaleString()} • {lnk.duration_minutes} mins
                  </div>
                  <div className="text-xs text-text-secondary truncate max-w-md mt-0.5">{url}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => copyLink(lnk.id, lnk.token)}>
                    {copiedId === lnk.id ? <Check size={14} className="mr-1 text-primary" /> : <Copy size={14} className="mr-1" />}
                    {copiedId === lnk.id ? 'Copied' : 'Copy'}
                  </Button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Book your Medlud consultation with me: ${url}`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button size="sm" variant="outline">
                      <MessageCircle size={14} className="mr-1 text-green-600" /> WhatsApp
                    </Button>
                  </a>
                  <a href={`mailto:?subject=Medlud Consultation Link&body=${encodeURIComponent(`Book your consultation here: ${url}`)}`}>
                    <Button size="sm" variant="outline">
                      <Mail size={14} className="mr-1" /> Email
                    </Button>
                  </a>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
