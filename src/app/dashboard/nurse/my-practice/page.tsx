'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { compressImageToDataUrl } from '@/lib/imageUtils';
import { Button } from '@/components/ui/Button';
import {
  HeartHandshake,
  ShieldCheck,
  Globe,
  ExternalLink,
  CreditCard,
  Calendar,
  Users,
  Wallet,
  Save,
  Camera,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export default function NurseMyPracticePage() {
  const [practice, setPractice] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editingService, setEditingService] = useState<{ id: string; price: string; duration: string; enabled: boolean } | null>(null);
  const [serviceFeedback, setServiceFeedback] = useState('');

  const [form, setForm] = useState({
    speciality: '',
    qualifications: '',
    years_of_experience: 0,
    biography: '',
    practice_location: '',
    languages_spoken: 'English',
    profile_photo_url: '',
    bank_name: '',
    account_number: '',
    account_name: '',
  });

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/practice?providerId=${user.id}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.practice) {
        setPractice(data.practice);
        setServices(data.services || []);
        setForm({
          speciality: data.practice.speciality || '',
          qualifications: data.practice.qualifications || '',
          years_of_experience: data.practice.years_of_experience || 0,
          biography: data.practice.biography || '',
          practice_location: data.practice.practice_location || '',
          languages_spoken: (data.practice.languages_spoken || ['English']).join(', '),
          profile_photo_url: data.practice.profile_photo_url || '',
          bank_name: data.practice.checklist_progress?.settlement_account?.bank_name || '',
          account_number: data.practice.checklist_progress?.settlement_account?.account_number || '',
          account_name: data.practice.checklist_progress?.settlement_account?.account_name || '',
        });
      }
      setLoading(false);
    };
    load();
  }, []);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const compressed = await compressImageToDataUrl(file, 512, 0.85);
      setForm((prev) => ({ ...prev, profile_photo_url: compressed }));
      setFeedback({
        type: 'success',
        text: 'Photo ready — click "Save Profile Changes" to display it on the marketplace.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not process image.' });
    }
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!practice) return;
    setSaving(true);
    setFeedback(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/practice', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          provider_id: practice.provider_id,
          speciality: form.speciality,
          qualifications: form.qualifications,
          years_of_experience: Number(form.years_of_experience),
          biography: form.biography,
          practice_location: form.practice_location,
          languages_spoken: form.languages_spoken
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          profile_photo_url: form.profile_photo_url || null,
          checklist_progress: {
            ...(practice.checklist_progress || {}),
            profile_completed: true,
            photo_uploaded: Boolean(form.profile_photo_url),
            settlement_account: {
              bank_name: form.bank_name,
              account_number: form.account_number,
              account_name: form.account_name,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save profile.');
      setPractice(data.practice);
      setFeedback({
        type: 'success',
        text: 'Practice profile saved! Your photo and details are now synced with the marketplace.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save profile.' });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async () => {
    if (!practice) return;
    setSaving(true);
    setFeedback(null);
    try {
      const nextPub = !practice.is_published;
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/practice', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          provider_id: practice.provider_id,
          is_published: nextPub,
          checklist_progress: {
            ...(practice.checklist_progress || {}),
            published: nextPub,
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPractice(data.practice);
        setFeedback({
          type: 'success',
          text: nextPub ? 'Your practice is now live on the marketplace!' : 'Your practice has been unpublished.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const saveService = async () => {
    if (!editingService) return;
    const price = Number(editingService.price);
    const duration = Number(editingService.duration);
    if (!editingService.price || !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(duration) || duration < 5 || duration > 240) {
      setServiceFeedback('Enter a valid price and a duration between 5 and 240 minutes.');
      return;
    }
    setSaving(true);
    setServiceFeedback('');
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
      setServices((prev) => prev.map((s) => s.id === data.service.id ? data.service : s));
      setEditingService(null);
      setServiceFeedback('Service updated.');
    } catch (err: any) {
      setServiceFeedback(err.message || 'Could not update service.');
    } finally {
      setSaving(false);
    }
  };

  const setupSteps = [
    { label: 'Professional profile', done: Boolean(practice?.speciality && practice?.qualifications && practice?.biography), href: '#profile-form' },
    { label: 'Profile photo', done: Boolean(practice?.profile_photo_url), href: '#profile-form' },
    { label: 'Approved services', done: services.some((s) => s.is_admin_approved && s.is_enabled), href: '#nursing-services' },
    { label: 'Availability', done: Boolean(practice?.checklist_progress?.availability_set), href: '/dashboard/nurse/availability' },
  ];
  const setupCompleted = setupSteps.filter((step) => step.done).length;

  if (loading) {
    return <div className="p-8 text-text-secondary">Loading your nursing practice...</div>;
  }

  const roleBadge = practice?.provider_type === 'midwife' ? 'MY MIDWIFERY PRACTICE' : 'MY NURSING PRACTICE';

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-100 px-3 py-1 rounded-full mb-2">
            <HeartHandshake size={14} /> {roleBadge}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            {practice ? practice.full_name : 'Nursing Practice Workspace'}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Update your marketplace profile photo, credentials, approved nursing services, and patient consultations.
          </p>
        </div>

        {practice && (
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/doctors/${practice.slug}`} target="_blank">
              <Button variant="outline" size="sm" className="rounded-xl flex items-center gap-1.5">
                <Globe size={15} /> Preview Public Page <ExternalLink size={13} />
              </Button>
            </Link>
            <Button
              variant={practice.is_published ? 'outline' : 'primary'}
              size="sm"
              className="rounded-xl"
              disabled={saving || !practice.is_verified}
              onClick={togglePublish}
            >
              {practice.is_published ? 'Unpublish Practice' : 'Publish Practice'}
            </Button>
          </div>
        )}
      </div>

      {/* Quick Nav Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/dashboard/staff/appointments" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 hover:shadow-sm transition-all">
          <Calendar size={20} className="text-secondary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Appointments</div>
          <div className="text-xs text-text-secondary">Scheduled sessions</div>
        </Link>
        <Link href="/dashboard/staff/appointments" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 hover:shadow-sm transition-all">
          <Users size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Patients</div>
          <div className="text-xs text-text-secondary">Consultation history</div>
        </Link>
        <Link href="/dashboard/doctor/earnings" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 hover:shadow-sm transition-all">
          <Wallet size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Earnings</div>
          <div className="text-xs text-text-secondary">Payouts &amp; revenue</div>
        </Link>
        <div className="bg-white p-4 rounded-2xl border border-border">
          <ShieldCheck size={20} className={practice?.is_verified ? 'text-primary mb-2' : 'text-amber-500 mb-2'} />
          <div className="text-sm font-semibold text-text-primary">
            {practice?.is_verified ? 'NMCN Verified' : 'Pending Verification'}
          </div>
          <div className="text-xs text-text-secondary">Credential status</div>
        </div>
      </div>

      {practice && (
        <section className="bg-white rounded-2xl border border-border p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-text-primary">Practice setup</h2>
            <span className="text-sm font-semibold text-primary">{setupCompleted} of {setupSteps.length} complete</span>
          </div>
          <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full bg-primary" style={{ width: `${setupCompleted / setupSteps.length * 100}%` }} />
          </div>
          <div className="flex flex-wrap gap-3">
            {setupSteps.map((step) => (
              <Link key={step.label} href={step.href} className="text-sm text-primary hover:underline">
                {step.done ? '✓' : '○'} {step.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Editable Profile & Photo Form */}
      {practice && (
        <form id="profile-form" onSubmit={handleSave} className="bg-white rounded-3xl border border-border p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border">
            <div>
              <h2 className="text-lg font-bold text-text-primary">Public Profile &amp; Photo</h2>
              <p className="text-xs text-text-secondary mt-0.5">
                This photo and bio are shown directly on Find a Nurse, Find a Doctor, and your public practice page.
              </p>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={16} className="text-red-500 shrink-0" />
              )}
              {feedback.text}
            </div>
          )}

          {/* Profile Photo Upload */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-amber-50/50 border border-amber-200/70">
            <div className="w-20 h-20 rounded-2xl bg-white border border-amber-200 text-amber-800 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              {form.profile_photo_url ? (
                <img src={form.profile_photo_url} alt="Profile preview" className="w-full h-full object-cover" />
              ) : (
                <Camera size={26} className="text-amber-600/60" />
              )}
            </div>
            <div className="flex-1 space-y-1.5">
              <label className="block text-sm font-bold text-text-primary">
                Profile Photograph (Marketplace Image)
              </label>
              <p className="text-xs text-text-secondary">
                Upload a clear, professional headshot. Automatically resized and optimized for fast loading.
              </p>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="block w-full text-xs text-text-secondary pt-1 file:mr-3 file:py-1.5 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary file:text-white hover:file:bg-emerald-700 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Speciality</label>
              <input
                value={form.speciality}
                onChange={(e) => setForm({ ...form, speciality: e.target.value })}
                placeholder="e.g. Maternal & Child Health"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Qualifications</label>
              <input
                value={form.qualifications}
                onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                placeholder="e.g. RN, RM, BNSc"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Years of Experience</label>
              <input
                type="number"
                min="0"
                value={form.years_of_experience}
                onChange={(e) => setForm({ ...form, years_of_experience: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Practice Location</label>
              <input
                value={form.practice_location}
                onChange={(e) => setForm({ ...form, practice_location: e.target.value })}
                placeholder="e.g. Abuja, Nigeria"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              Languages Spoken (comma-separated)
            </label>
            <input
              value={form.languages_spoken}
              onChange={(e) => setForm({ ...form, languages_spoken: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Professional Biography</label>
            <textarea
              rows={3}
              value={form.biography}
              onChange={(e) => setForm({ ...form, biography: e.target.value })}
              placeholder="Share your nursing experience and how you support patients..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div className="pt-4 border-t border-border space-y-3">
            <h3 className="text-sm font-bold text-text-primary">Settlement Bank Account (For Payouts)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Bank Name</label>
                <input
                  value={form.bank_name}
                  onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                  placeholder="e.g. GTBank / Access Bank"
                  className="w-full px-3 py-2 rounded-xl border border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Account Number</label>
                <input
                  value={form.account_number}
                  onChange={(e) => setForm({ ...form, account_number: e.target.value })}
                  placeholder="0123456789"
                  className="w-full px-3 py-2 rounded-xl border border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Account Name</label>
                <input
                  value={form.account_name}
                  onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                  placeholder="Full account name"
                  className="w-full px-3 py-2 rounded-xl border border-border text-sm"
                />
              </div>
            </div>
          </div>

          <Button type="submit" variant="primary" disabled={saving} className="rounded-xl flex items-center gap-2">
            <Save size={16} /> {saving ? 'Saving...' : 'Save Profile Changes'}
          </Button>
        </form>
      )}

      {/* Approved Services */}
      <div id="nursing-services" className="bg-white rounded-3xl border border-border p-6 shadow-sm">
        {serviceFeedback && <p role="status" className="text-sm text-text-secondary mb-3">{serviceFeedback}</p>}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
              <CreditCard size={18} className="text-primary" /> Approved Nursing Services Rate Card
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Only services approved by Medlud administrators within your nursing scope can be published.
            </p>
          </div>
        </div>

        {services.length === 0 ? (
          <div className="text-sm text-text-secondary py-6 text-center bg-gray-50 rounded-2xl border border-dashed border-border">
            No approved nursing services assigned yet. Once Medlud administrators approve your permitted nursing services, you can set your prices here.
          </div>
        ) : (
          <div className="space-y-3">
            {services.map((svc) => (
              <div key={svc.id} className="p-4 rounded-2xl border border-border hover:border-primary/30 transition-colors space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-text-primary">{svc.service_name}</div>
                  <div className="text-xs text-text-secondary">
                    {svc.duration_minutes} mins • {svc.is_admin_approved ? 'Admin Approved' : 'Pending Admin Approval'}
                  </div>
                </div>
                  <div className="flex items-center gap-3">
                    <div className="font-bold text-primary">₦{Number(svc.price_ngn).toLocaleString()}</div>
                    {svc.is_admin_approved && (
                      <Button size="sm" variant="outline" onClick={() => {
                        setServiceFeedback('');
                        setEditingService({ id: svc.id, price: String(svc.price_ngn), duration: String(svc.duration_minutes || 20), enabled: Boolean(svc.is_enabled) });
                      }}>Edit</Button>
                    )}
                  </div>
                </div>
                {editingService && editingService.id === svc.id && (
                  <div className="flex flex-wrap items-end gap-3">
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
