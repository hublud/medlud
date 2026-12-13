import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, Clock, Video, Phone, MessageSquare, Calendar } from 'lucide-react';

export default async function PatientConsultationLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  const { data: link } = await (supabaseAdmin as any)
    .from('consultation_links')
    .select('*')
    .eq('token', token)
    .maybeSingle();

  if (!link) {
    notFound();
  }

  const { data: practice } = await (supabaseAdmin as any)
    .from('provider_practices')
    .select('full_name, profile_photo_url, speciality, qualifications, is_verified, slug')
    .eq('provider_id', link.provider_id)
    .maybeSingle();

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-xl mx-auto">
        <div className="bg-white rounded-3xl border border-border p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl shrink-0 overflow-hidden">
              {practice?.profile_photo_url ? (
                <img src={practice.profile_photo_url} alt={practice.full_name} className="w-full h-full object-cover" />
              ) : (
                practice?.full_name?.charAt(0) || 'D'
              )}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-xl font-bold text-text-primary">{practice?.full_name || 'Medlud Doctor'}</h1>
                {practice?.is_verified && <ShieldCheck size={18} className="text-primary" />}
              </div>
              <p className="text-sm font-medium text-primary">{practice?.speciality}</p>
              <p className="text-xs text-text-secondary">{practice?.qualifications}</p>
            </div>
          </div>

          <div className="bg-gray-50 rounded-2xl p-5 border border-border space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Consultation Type</span>
              <span className="font-semibold text-text-primary uppercase flex items-center gap-1.5">
                {link.consultation_type === 'video' && <Video size={15} className="text-secondary" />}
                {link.consultation_type === 'audio' && <Phone size={15} className="text-primary" />}
                {link.consultation_type === 'chat' && <MessageSquare size={15} className="text-amber-600" />}
                {link.consultation_type}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Duration</span>
              <span className="font-semibold text-text-primary flex items-center gap-1">
                <Clock size={14} /> {link.duration_minutes} minutes
              </span>
            </div>
            <div className="flex items-center justify-between text-base pt-2 border-t border-border">
              <span className="font-semibold text-text-primary">Consultation Fee</span>
              <span className="text-xl font-bold text-primary">₦{Number(link.agreed_price_ngn).toLocaleString()}</span>
            </div>
          </div>

          <div className="space-y-3">
            <Link href={`/dashboard/appointments/book?providerId=${link.provider_id}&serviceId=${link.service_id}&linkToken=${link.token}`}>
              <Button variant="primary" className="w-full py-3 text-base flex items-center justify-center gap-2">
                <Calendar size={18} /> Book Consultation
              </Button>
            </Link>
            <p className="text-xs text-center text-text-secondary">
              New patients will create a free Medlud account and receive a permanent Medlud Patient ID before payment.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
