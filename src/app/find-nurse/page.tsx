'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { Search, MapPin, ShieldCheck, HeartHandshake, Filter } from 'lucide-react';

export default function FindNursePage() {
  const [nurses, setNurses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [location, setLocation] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const fetchNurses = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: 'nurse' });
      if (q) params.set('q', q);
      if (location) params.set('location', location);
      if (maxPrice) params.set('maxPrice', maxPrice);

      const res = await fetch(`/api/marketplace/providers?${params.toString()}`);
      const data = await res.json();
      setNurses(data.providers || []);
    } catch (err) {
      console.error('Failed to load nurses:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNurses();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent/15 text-amber-800 mb-3">
            <ShieldCheck size={14} /> NMCN Verified Nurses
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-text-primary tracking-tight">
            Find a Nurse on Medlud
          </h1>
          <p className="text-text-secondary mt-2 max-w-2xl">
            Book verified nurses for approved nursing services including maternal health education, breastfeeding support, postnatal guidance, and telenursing.
          </p>
        </div>

        {/* Search & Filters */}
        <div className="bg-white rounded-2xl border border-border p-4 sm:p-5 mb-8 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="lg:col-span-2 relative">
              <Search size={16} className="absolute left-3.5 top-3 text-text-secondary" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search nurse name or approved service..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (e.g. Abuja)"
              className="w-full px-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max Price ₦"
                className="w-full px-3 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <Button variant="primary" onClick={fetchNurses} className="shrink-0 flex items-center gap-1.5">
                <Filter size={15} /> Filter
              </Button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-border p-6 h-64 animate-pulse" />
            ))}
          </div>
        ) : nurses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-border p-12 text-center">
            <HeartHandshake size={40} className="mx-auto text-text-secondary/50 mb-3" />
            <h3 className="text-lg font-semibold text-text-primary mb-1">No Verified Nurses Available Yet</h3>
            <p className="text-sm text-text-secondary mb-4">
              Only NMCN-verified nurses with admin-approved services appear here.
            </p>
            <Button variant="outline" onClick={() => { setQ(''); setLocation(''); setMaxPrice(''); fetchNurses(); }}>
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {nurses.map((nurse) => (
              <div key={nurse.id} className="bg-white rounded-2xl border border-border p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                <div>
                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-16 h-16 rounded-2xl bg-accent/15 text-amber-800 flex items-center justify-center font-bold text-xl shrink-0 overflow-hidden">
                      {nurse.profile_photo_url ? (
                        <img src={nurse.profile_photo_url} alt={nurse.full_name} className="w-full h-full object-cover" />
                      ) : (
                        nurse.full_name?.charAt(0) || 'N'
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-lg font-bold text-text-primary truncate">{nurse.full_name}</h2>
                        <ShieldCheck size={16} className="text-primary shrink-0" />
                      </div>
                      <p className="text-sm font-medium text-primary">{nurse.speciality}</p>
                      <p className="text-xs text-text-secondary mt-0.5">{nurse.qualifications}</p>
                    </div>
                  </div>

                  {nurse.practice_location && (
                    <div className="flex items-center gap-1.5 text-xs text-text-secondary mb-3">
                      <MapPin size={14} /> {nurse.practice_location}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {nurse.services?.slice(0, 3).map((s: any) => (
                      <span key={s.id} className="inline-flex items-center px-2.5 py-1 rounded-lg bg-gray-50 border border-border text-xs font-medium text-text-primary">
                        {s.service_name}: ₦{Number(s.price_ngn).toLocaleString()}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-text-secondary block">Starting from</span>
                    <span className="text-base font-bold text-text-primary">
                      {nurse.min_price_ngn !== null ? `₦${Number(nurse.min_price_ngn).toLocaleString()}` : 'Contact'}
                    </span>
                  </div>
                  <Link href={`/doctors/${nurse.slug}`}>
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
