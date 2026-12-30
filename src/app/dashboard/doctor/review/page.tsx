'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { ArrowLeft, CheckCircle2, Edit2, Globe, Calendar, CreditCard, User } from 'lucide-react';

export default function DoctorReviewPracticePage() {
  const router = useRouter();
  const [practice, setPractice] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showCongrats, setShowCongrats] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (user) {
        const res = await fetch(`/api/practice?providerId=${user.id}`);
        const data = await res.json();
        setPractice(data.practice || null);
        setServices(data.services || []);
      }
      setLoading(false);
    });
  }, []);

  const handleConfirmReview = async (publishNow = false) => {
    if (!practice) return;
    setSubmitting(true);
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
          is_published: publishNow ? true : practice.is_published,
          checklist_progress: {
            ...(practice.checklist_progress || {}),
            page_reviewed: true,
            published: publishNow ? true : practice.is_published,
          },
        }),
      });
      if (res.ok) {
        if (publishNow) {
          setShowCongrats(true);
        } else {
          router.push('/dashboard/doctor/my-practice');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-text-secondary">Loading practice review...</div>;
  }

  const availability: any[] = practice?.checklist_progress?.availability || [];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <Link href="/dashboard/doctor/my-practice" className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary mb-2">
          <ArrowLeft size={14} /> Back to My Practice
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary flex items-center gap-2">
          <Globe className="text-primary" /> Review Public Practice Page
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Review all sections of your digital practice before publishing to the Medlud marketplace.
        </p>
      </div>

      {/* 1. Profile Summary */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
            <User size={18} className="text-primary" /> Professional Profile
          </h2>
          <Link href="/dashboard/doctor/my-practice#profile-form">
            <Button variant="outline" size="sm"><Edit2 size={14} className="mr-1" /> Edit Profile</Button>
          </Link>
        </div>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl overflow-hidden shrink-0">
            {practice?.profile_photo_url ? (
              <img src={practice.profile_photo_url} alt={practice.full_name} className="w-full h-full object-cover" />
            ) : (
              practice?.full_name?.charAt(0) || 'D'
            )}
          </div>
          <div>
            <div className="font-bold text-text-primary">{practice?.full_name}</div>
            <div className="text-sm text-primary">{practice?.speciality} • {practice?.qualifications}</div>
            <div className="text-xs text-text-secondary">{practice?.practice_location || 'Location not set'}</div>
          </div>
        </div>
        {practice?.biography && <p className="text-sm text-text-secondary">{practice.biography}</p>}
      </div>

      {/* 2. Rate Card Summary */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
            <CreditCard size={18} className="text-primary" /> Rate Card Services
          </h2>
          <Link href="/dashboard/doctor/rate-card">
            <Button variant="outline" size="sm"><Edit2 size={14} className="mr-1" /> Edit Rate Card</Button>
          </Link>
        </div>
        {services.length === 0 ? (
          <p className="text-sm text-text-secondary">No services configured yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {services.map((s) => (
              <div key={s.id} className="p-3.5 rounded-xl bg-gray-50 border border-border flex justify-between items-center text-sm">
                <div>
                  <div className="font-semibold text-text-primary">{s.service_name}</div>
                  <div className="text-xs text-text-secondary uppercase">{s.consultation_type} • {s.duration_minutes} mins</div>
                </div>
                <div className="font-bold text-primary">₦{Number(s.price_ngn).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Availability Summary */}
      <div className="bg-white rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
            <Calendar size={18} className="text-primary" /> Weekly Availability
          </h2>
          <Link href="/dashboard/doctor/availability">
            <Button variant="outline" size="sm"><Edit2 size={14} className="mr-1" /> Edit Availability</Button>
          </Link>
        </div>
        {availability.filter((d) => d.enabled).length === 0 ? (
          <p className="text-sm text-text-secondary">No availability days configured yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {availability
              .filter((d) => d.enabled)
              .map((d) => (
                <span key={d.day} className="px-3 py-1.5 rounded-xl bg-gray-50 border border-border text-xs font-medium text-text-primary">
                  {d.day}: {d.start} – {d.end}
                </span>
              ))}
          </div>
        )}
      </div>

      {/* Submit / Confirm */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Button variant="outline" disabled={submitting} onClick={() => handleConfirmReview(false)} className="flex-1">
          <CheckCircle2 size={16} className="mr-1.5" /> Mark as Reviewed
        </Button>
        <Button variant="primary" disabled={submitting || !practice?.is_verified} onClick={() => handleConfirmReview(true)} className="flex-1">
          <Globe size={16} className="mr-1.5" /> Confirm &amp; Publish Practice
        </Button>
      </div>

      {showCongrats && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border max-w-md w-full p-8 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <CheckCircle2 size={36} />
            </div>
            <h2 className="text-2xl font-bold text-text-primary">Congratulations! 🎉</h2>
            <p className="text-sm text-text-secondary">
              Your digital practice is now live on the Medlud marketplace. Patients can discover your profile and book consultations with you.
            </p>
            <Button variant="primary" className="w-full py-3" onClick={() => router.push('/dashboard/doctor')}>
              Go to Doctor Dashboard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
