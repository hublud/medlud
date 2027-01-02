'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import { Link2, Copy, Check, MessageCircle, Mail, ArrowLeft, Zap, Video, Clock } from 'lucide-react';

export default function DoctorConsultationLinksPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [services, setServices] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [isImmediate, setIsImmediate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async (uid: string) => {
    const [svcRes, lnkRes] = await Promise.all([
      fetch(`/api/practice/services?providerId=${uid}`, { cache: 'no-store' }),
      fetch(`/api/consultation-links?providerId=${uid}`, { cache: 'no-store' }),
    ]);
    const svcData = await svcRes.json();
    const lnkData = await lnkRes.json();
    const published = (svcData.services || []).filter((s: any) => s.is_published && s.is_enabled);
    setServices(published);
    setSelectedServiceId((prev) => prev || (published[0]?.id ?? ''));
    setLinks(lnkData.links || []);
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
        loadData(user.id);
      }
    });
  }, [loadData]);

  // Poll every 5 seconds while any immediate link is waiting for patient payment
  useEffect(() => {
    if (!userId) return;
    const hasWaitingImmediate = links.some(
      (l) => l.is_immediate && l.status === 'active' && l.payment_status !== 'paid'
    );
    if (!hasWaitingImmediate) return;

    const timer = setInterval(() => {
      loadData(userId);
    }, 5000);
    return () => clearInterval(timer);
  }, [userId, links, loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !selectedServiceId) return;
    setCreating(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/consultation-links', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          provider_id: userId,
          service_id: selectedServiceId,
          is_immediate: isImmediate,
          scheduled_at: isImmediate || !scheduledAt ? null : new Date(scheduledAt).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not generate consultation link.');
        return;
      }
      setScheduledAt('');
      await loadData(userId);
    } catch (err: any) {
      setError(err?.message || 'Could not generate consultation link.');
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
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6 pb-20">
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
        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}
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
            <label className="block text-xs font-medium text-text-secondary mb-1">
              {isImmediate ? 'Start Time' : 'Recommended Date & Time'}
            </label>
            {isImmediate ? (
              <div className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-medium flex items-center gap-1.5">
                <Zap size={14} className="shrink-0" /> Starts on payment
              </div>
            ) : (
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-border text-sm bg-white"
              />
            )}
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
          Immediate consultation (starts automatically once patient pays — patient joins immediately)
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
            const isPaid = lnk.payment_status === 'paid' && Boolean(lnk.appointment_id);
            const isExpired = lnk.expires_at ? new Date(lnk.expires_at).getTime() <= Date.now() : false;
            const isActiveLink = lnk.status === 'active' && !isExpired;
            const isWaitingImmediate = lnk.is_immediate && !isPaid && isActiveLink;
            return (
              <div key={lnk.id} className="bg-white rounded-2xl border border-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {lnk.booking_reference}
                    </span>
                    <span className="text-xs font-medium uppercase text-text-secondary">{lnk.consultation_type}</span>
                    {lnk.is_immediate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        <Zap size={11} /> Immediate
                      </span>
                    )}
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full capitalize font-medium ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : isWaitingImmediate
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-gray-100 text-text-primary'
                      }`}
                    >
                      {isPaid ? (lnk.is_immediate ? 'Paid & Live' : 'Paid & Booked') : isWaitingImmediate ? 'Waiting for payment' : lnk.status}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-text-primary mt-1.5">
                    ₦{Number(lnk.agreed_price_ngn).toLocaleString()} • {lnk.duration_minutes} mins
                    {!lnk.is_immediate && lnk.scheduled_at && (
                      <span className="text-xs font-normal text-text-secondary ml-2 inline-flex items-center gap-1">
                        <Clock size={12} /> {formatAppointmentDateTime(lnk.scheduled_at)}
                      </span>
                    )}
                  </div>
                  {isWaitingImmediate && (
                    <p className="text-xs text-amber-700 mt-1 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse inline-block" />
                      Waiting for patient to pay &amp; join — Join Live Session will appear automatically once paid.
                    </p>
                  )}
                  <div className="text-xs text-text-secondary truncate max-w-md mt-0.5">{url}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isPaid ? (
                    <Link href={`/dashboard/telemedicine/session/${lnk.appointment_id}`}>
                      <Button size="sm" variant="primary" className="inline-flex items-center gap-1.5">
                        <Video size={14} /> {lnk.is_immediate ? 'Join Live Session' : 'Open Session'}
                      </Button>
                    </Link>
                  ) : isActiveLink ? (
                    <Link href={`/dashboard/telemedicine/link/${lnk.id}`}>
                      <Button size="sm" variant="primary" className="inline-flex items-center gap-1.5">
                        <Video size={14} /> Start Session
                      </Button>
                    </Link>
                  ) : null}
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
