import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, MapPin, Clock, Video, Phone, MessageSquare, Calendar, ArrowLeft, Star } from 'lucide-react';

export default async function PublicPracticePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const { data: practice } = await (supabase as any)
    .from('provider_practices')
    .select('*')
    .eq('slug', slug)
    .eq('is_verified', true)
    .eq('is_published', true)
    .maybeSingle();

  if (!practice) {
    notFound();
  }

  const [{ data: services }, { data: ratings }] = await Promise.all([
    (supabase as any)
      .from('provider_services')
      .select('*')
      .eq('provider_id', practice.provider_id)
      .eq('is_published', true)
      .eq('is_enabled', true)
      .eq('is_admin_approved', true)
      .order('price_ngn', { ascending: true }),
    (supabase as any)
      .from('staff_ratings')
      .select('rating')
      .eq('staff_id', practice.provider_id),
  ]);

  const ratingCount = ratings?.length || 0;
  const avgRating =
    ratingCount > 0
      ? Math.round((ratings.reduce((s: number, r: any) => s + Number(r.rating), 0) / ratingCount) * 10) / 10
      : null;

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-6">
        <Link href="/find-doctor" className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary">
          <ArrowLeft size={16} /> Back to Marketplace
        </Link>
        {/* Header Card */}
        <div className="bg-white rounded-3xl border border-border p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            <div className="w-24 h-24 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-3xl shrink-0 overflow-hidden">
              {practice.profile_photo_url ? (
                <img src={practice.profile_photo_url} alt={practice.full_name} className="w-full h-full object-cover" />
              ) : (
                practice.full_name?.charAt(0) || 'D'
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">{practice.full_name}</h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary">
                  <ShieldCheck size={14} /> Verified {practice.provider_type === 'doctor' ? 'Doctor' : 'Nurse'}
                </span>
                {avgRating ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                    <Star size={12} className="fill-amber-500 text-amber-500" /> {avgRating} ({ratingCount} {ratingCount === 1 ? 'review' : 'reviews'})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-text-secondary">
                    <Star size={12} className="text-gray-400" /> New Provider
                  </span>
                )}
              </div>
              <p className="text-base font-medium text-primary mt-1">{practice.speciality}</p>
              <p className="text-sm text-text-secondary mt-1">
                {practice.qualifications} • {practice.years_of_experience} years experience
              </p>
              {practice.practice_location && (
                <p className="text-xs text-text-secondary flex items-center gap-1 mt-2">
                  <MapPin size={14} /> {practice.practice_location}
                </p>
              )}
            </div>
          </div>

          {practice.biography && (
            <div className="mt-6 pt-6 border-t border-border">
              <h2 className="text-sm font-bold text-text-primary uppercase tracking-wider mb-2">About</h2>
              <p className="text-sm text-text-secondary leading-relaxed">{practice.biography}</p>
            </div>
          )}
        </div>

        {/* Rate Card & Booking */}
        <div className="bg-white rounded-3xl border border-border p-6 sm:p-8 shadow-sm">
          <h2 className="text-xl font-bold text-text-primary mb-4">Consultation Rate Card</h2>
          {!services || services.length === 0 ? (
            <p className="text-sm text-text-secondary">No published consultation services available at the moment.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {services.map((svc: any) => (
                <div key={svc.id} className="p-5 rounded-2xl border border-border flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase text-primary bg-primary/10 px-2.5 py-1 rounded-lg">
                        {svc.consultation_type === 'video' && <Video size={13} />}
                        {svc.consultation_type === 'audio' && <Phone size={13} />}
                        {svc.consultation_type === 'chat' && <MessageSquare size={13} />}
                        {svc.consultation_type}
                      </span>
                      <span className="text-xs text-text-secondary flex items-center gap-1">
                        <Clock size={13} /> {svc.duration_minutes} mins
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-text-primary mt-3">{svc.service_name}</h3>
                    {svc.description && <p className="text-sm text-text-secondary mt-1">{svc.description}</p>}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border">
                    <span className="text-xl font-bold text-text-primary">₦{Number(svc.price_ngn).toLocaleString()}</span>
                    <Link href={`/dashboard/appointments/book?providerId=${practice.provider_id}&serviceId=${svc.id}`}>
                      <Button variant="primary" size="sm" className="flex items-center gap-1.5">
                        <Calendar size={14} /> Book Consultation
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
