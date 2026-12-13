'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import {
  Building2,
  CheckCircle2,
  Circle,
  ExternalLink,
  CreditCard,
  Calendar,
  Link2,
  Users,
  Wallet,
  Globe,
  ShieldCheck,
  Save,
} from 'lucide-react';

const CHECKLIST_ITEMS = [
  { key: 'profile_completed', label: 'Complete professional profile' },
  { key: 'photo_uploaded', label: 'Upload profile photograph' },
  { key: 'credentials_confirmed', label: 'Confirm professional credentials' },
  { key: 'services_configured', label: 'Configure consultation services' },
  { key: 'rate_card_created', label: 'Create rate card' },
  { key: 'availability_set', label: 'Set availability' },
  { key: 'page_reviewed', label: 'Review public practice page' },
  { key: 'published', label: 'Publish practice' },
];

export default function DoctorMyPracticePage() {
  const [practice, setPractice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState({
    professional_title: 'Dr.',
    speciality: '',
    qualifications: '',
    years_of_experience: 0,
    biography: '',
    practice_location: '',
    languages_spoken: 'English',
    clinical_interests: '',
  });

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/practice?providerId=${user.id}`);
      const data = await res.json();
      if (data.practice) {
        setPractice(data.practice);
        setForm({
          professional_title: data.practice.professional_title || 'Dr.',
          speciality: data.practice.speciality || '',
          qualifications: data.practice.qualifications || '',
          years_of_experience: data.practice.years_of_experience || 0,
          biography: data.practice.biography || '',
          practice_location: data.practice.practice_location || '',
          languages_spoken: (data.practice.languages_spoken || ['English']).join(', '),
          clinical_interests: (data.practice.clinical_interests || []).join(', '),
        });
      }
      setLoading(false);
    };
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!practice) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/practice', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider_id: practice.provider_id,
          professional_title: form.professional_title,
          speciality: form.speciality,
          qualifications: form.qualifications,
          years_of_experience: Number(form.years_of_experience),
          biography: form.biography,
          practice_location: form.practice_location,
          languages_spoken: form.languages_spoken.split(',').map((s) => s.trim()).filter(Boolean),
          clinical_interests: form.clinical_interests.split(',').map((s) => s.trim()).filter(Boolean),
          checklist_progress: {
            ...(practice.checklist_progress || {}),
            profile_completed: true,
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPractice(data.practice);
        setMessage('Practice profile saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async () => {
    if (!practice) return;
    setSaving(true);
    try {
      const nextPub = !practice.is_published;
      const res = await fetch('/api/practice', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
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
      if (res.ok) setPractice(data.practice);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-text-secondary">Loading your digital practice...</div>;
  }

  const checklist = practice?.checklist_progress || {};
  const completedCount = CHECKLIST_ITEMS.filter((i) => checklist[i.key]).length;
  const progressPct = Math.round((completedCount / CHECKLIST_ITEMS.length) * 100);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full mb-2">
            <Building2 size={14} /> MY PRACTICE — DOCTOR CONTROL CENTRE
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">
            {practice ? practice.full_name : 'My Digital Practice'}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Manage your professional profile, rate card, availability, consultation links, patients, and earnings.
          </p>
        </div>

        {practice && (
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/doctors/${practice.slug}`} target="_blank">
              <Button variant="outline" size="sm" className="flex items-center gap-1.5">
                <Globe size={15} /> Preview Public Page <ExternalLink size={13} />
              </Button>
            </Link>
            <Button
              variant={practice.is_published ? 'outline' : 'primary'}
              size="sm"
              disabled={saving || !practice.is_verified}
              onClick={togglePublish}
            >
              {practice.is_published ? 'Unpublish Practice' : 'Publish Practice'}
            </Button>
          </div>
        )}
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Link href="/dashboard/doctor/rate-card" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <CreditCard size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">My Rate Card</div>
          <div className="text-xs text-text-secondary">Set prices</div>
        </Link>
        <Link href="/dashboard/staff/appointments" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Calendar size={20} className="text-secondary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Appointments</div>
          <div className="text-xs text-text-secondary">View schedule</div>
        </Link>
        <Link href="/dashboard/doctor/consultation-links" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Link2 size={20} className="text-amber-600 mb-2" />
          <div className="text-sm font-semibold text-text-primary">Consult Links</div>
          <div className="text-xs text-text-secondary">Invite patients</div>
        </Link>
        <Link href="/dashboard/staff/emr" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Users size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">Patients</div>
          <div className="text-xs text-text-secondary">Medical records</div>
        </Link>
        <Link href="/dashboard/doctor/earnings" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
          <Wallet size={20} className="text-primary mb-2" />
          <div className="text-sm font-semibold text-text-primary">My Earnings</div>
          <div className="text-xs text-text-secondary">Revenue & payouts</div>
        </Link>
        <div className="bg-white p-4 rounded-2xl border border-border">
          <ShieldCheck size={20} className={practice?.is_verified ? 'text-primary mb-2' : 'text-amber-500 mb-2'} />
          <div className="text-sm font-semibold text-text-primary">
            {practice?.is_verified ? 'Verified' : 'Pending'}
          </div>
          <div className="text-xs text-text-secondary">MDCN Status</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Guided Setup Checklist */}
        <div className="bg-white rounded-2xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-text-primary">Practice Setup</h2>
            <span className="text-sm font-bold text-primary">{progressPct}%</span>
          </div>
          <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden mb-5">
            <div className="h-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="space-y-3">
            {CHECKLIST_ITEMS.map((item) => {
              const done = Boolean(checklist[item.key]);
              return (
                <div key={item.key} className="flex items-center gap-2.5 text-sm">
                  {done ? (
                    <CheckCircle2 size={18} className="text-primary shrink-0" />
                  ) : (
                    <Circle size={18} className="text-gray-300 shrink-0" />
                  )}
                  <span className={done ? 'text-text-primary font-medium' : 'text-text-secondary'}>
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Professional Profile Form */}
        <form onSubmit={handleSave} className="lg:col-span-2 bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-text-primary">Professional Profile</h2>
            {message && <span className="text-xs font-medium text-primary">{message}</span>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Professional Title</label>
              <input
                value={form.professional_title}
                onChange={(e) => setForm({ ...form, professional_title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Speciality</label>
              <input
                value={form.speciality}
                onChange={(e) => setForm({ ...form, speciality: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Qualifications</label>
              <input
                value={form.qualifications}
                onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Years of Experience</label>
              <input
                type="number"
                value={form.years_of_experience}
                onChange={(e) => setForm({ ...form, years_of_experience: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Practice Location</label>
              <input
                value={form.practice_location}
                onChange={(e) => setForm({ ...form, practice_location: e.target.value })}
                placeholder="Lagos, Nigeria"
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Languages Spoken (comma-separated)</label>
              <input
                value={form.languages_spoken}
                onChange={(e) => setForm({ ...form, languages_spoken: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Areas of Clinical Interest (comma-separated)</label>
            <input
              value={form.clinical_interests}
              onChange={(e) => setForm({ ...form, clinical_interests: e.target.value })}
              placeholder="Hypertension, Diabetes, Preventive Care"
              className="w-full px-3 py-2 rounded-xl border border-border text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Professional Biography</label>
            <textarea
              rows={4}
              value={form.biography}
              onChange={(e) => setForm({ ...form, biography: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-border text-sm"
            />
          </div>

          <Button type="submit" variant="primary" disabled={saving || !practice} className="flex items-center gap-2">
            <Save size={16} /> {saving ? 'Saving...' : 'Save Profile Changes'}
          </Button>
        </form>
      </div>
    </div>
  );
}
