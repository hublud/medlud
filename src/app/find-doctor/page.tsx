'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { Search, MapPin, ShieldCheck, Stethoscope, Video, Phone, MessageSquare, Clock, Filter, Star } from 'lucide-react';

export default function FindDoctorPage() {
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [providerType, setProviderType] = useState('all');
  const [q, setQ] = useState('');
  const [speciality, setSpeciality] = useState('');
  const [location, setLocation] = useState('');
  const [consultationType, setConsultationType] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const fetchDoctors = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: providerType });
      if (q) params.set('q', q);
      if (speciality) params.set('speciality', speciality);
      if (location) params.set('location', location);
      if (consultationType) params.set('consultationType', consultationType);
      if (maxPrice) params.set('maxPrice', maxPrice);

      const res = await fetch(`/api/marketplace/providers?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      setProviders(data.providers || []);
    } catch (err) {
      console.error('Failed to load doctors:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary mb-3">
            <ShieldCheck size={14} /> Verified Healthcare Professionals
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-text-primary tracking-tight">
            Find a Healthcare Professional
          </h1>
          <p className="text-text-secondary mt-2 max-w-2xl">
            Browse verified doctors, nurses, and midwives with their own digital practices, transparent rate cards, and real-time availability.
          </p>
        </div>

        {/* Search & Filters */}
        <div className="bg-white rounded-2xl border border-border p-4 sm:p-5 mb-8 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2 relative">
              <Search size={16} className="absolute left-3.5 top-3 text-text-secondary" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search doctor name, speciality, or symptom..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <select
              value={providerType}
              onChange={(e) => setProviderType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="all">All Professionals</option>
              <option value="doctor">Doctor</option>
              <option value="nurse">Nurse</option>
              <option value="midwife">Midwife</option>
            </select>
            <input
              value={speciality}
              onChange={(e) => setSpeciality(e.target.value)}
              placeholder="Speciality (e.g. Pediatrics)"
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (e.g. Lagos)"
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <select
              value={consultationType}
              onChange={(e) => setConsultationType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">All Consultation Types</option>
              <option value="chat">Chat Consultation</option>
              <option value="audio">Audio Consultation</option>
              <option value="video">Video Consultation</option>
              <option value="follow_up">Follow-up Consultation</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max ₦"
                className="w-full px-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <Button variant="primary" onClick={fetchDoctors} className="shrink-0 flex items-center gap-1.5">
                <Filter size={15} /> Filter
              </Button>
            </div>
          </div>
        </div>

        {/* Results */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-border p-6 h-64 animate-pulse" />
            ))}
          </div>
        ) : providers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-border p-12 text-center">
            <Stethoscope size={40} className="mx-auto text-text-secondary/50 mb-3" />
            <h3 className="text-lg font-semibold text-text-primary mb-1">No Verified Doctors Match Your Search</h3>
            <p className="text-sm text-text-secondary mb-4">
              Try adjusting your filters or check back soon as more doctors publish their digital practices.
            </p>
            <Button variant="outline" onClick={() => { setProviderType('all'); setQ(''); setSpeciality(''); setLocation(''); setConsultationType(''); setMaxPrice(''); fetch('/api/marketplace/providers?type=all', { cache: 'no-store' }).then(r => r.json()).then(d => setProviders(d.providers || [])); }}>
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {providers.map((doc) => (
              <div key={doc.id} className="bg-white rounded-2xl border border-border p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                <div>
                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl shrink-0 overflow-hidden">
                      {doc.profile_photo_url ? (
                        <img src={doc.profile_photo_url} alt={doc.full_name} className="w-full h-full object-cover" />
                      ) : (
                        doc.full_name?.charAt(0) || 'D'
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-lg font-bold text-text-primary truncate">{doc.full_name}</h2>
                        <ShieldCheck size={16} className="text-primary shrink-0" />
                      </div>
                      <p className="text-sm font-medium text-primary">{doc.speciality}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-xs text-text-secondary">{doc.qualifications}</p>
                        {doc.avg_rating ? (
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-md">
                            <Star size={11} className="fill-amber-500 text-amber-500" /> {doc.avg_rating} ({doc.rating_count})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-text-secondary bg-gray-100 px-1.5 py-0.5 rounded-md">
                            <Star size={10} className="text-gray-400" /> New
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {doc.practice_location && (
                    <div className="flex items-center gap-1.5 text-xs text-text-secondary mb-3">
                      <MapPin size={14} /> {doc.practice_location}
                    </div>
                  )}

                  <p className="text-sm text-text-secondary line-clamp-2 mb-4">
                    {doc.biography || 'Verified Medlud medical practitioner.'}
                  </p>

                  {/* Consultation Types */}
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {doc.services?.slice(0, 3).map((s: any) => (
                      <span key={s.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-50 border border-border text-xs font-medium text-text-primary">
                        {s.consultation_type === 'video' && <Video size={12} className="text-secondary" />}
                        {s.consultation_type === 'audio' && <Phone size={12} className="text-primary" />}
                        {s.consultation_type === 'chat' && <MessageSquare size={12} className="text-amber-600" />}
                        {s.service_name}: ₦{Number(s.price_ngn).toLocaleString()}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-text-secondary block">Starting from</span>
                    <span className="text-base font-bold text-text-primary">
                      {doc.min_price_ngn !== null ? `₦${Number(doc.min_price_ngn).toLocaleString()}` : 'Contact'}
                    </span>
                  </div>
                  <Link href={`/doctors/${doc.slug}`}>
                    <Button variant="primary" size="sm">View & Book</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
