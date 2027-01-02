import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { findNextAvailableSlot, parseAppointmentDate } from '@/utils/dateUtils';
import { isBlockingAppointment, resolveAppointmentDurationMinutes } from '@/lib/consultation-helpers';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'all'; // 'all' | 'doctor' | 'nurse' | 'midwife'
    const q = (searchParams.get('q') || '').toLowerCase();
    const speciality = (searchParams.get('speciality') || '').toLowerCase();
    const location = (searchParams.get('location') || '').toLowerCase();
    const consultationType = (searchParams.get('consultationType') || '').toLowerCase();
    const maxPrice = searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : null;
    const availableSoon = searchParams.get('available') === 'next14';

    let query = (supabase as any)
      .from('provider_practices')
      .select('*')
      .eq('is_verified', true)
      .eq('is_published', true)
      .order('created_at', { ascending: false });

    if (type !== 'all') {
      query = query.eq('provider_type', type);
    }

    const { data: practices, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const providerIds = (practices || []).map((p: any) => p.provider_id);
    let servicesMap: Record<string, any[]> = {};
    let ratingsMap: Record<string, { sum: number; count: number }> = {};

    if (providerIds.length > 0) {
      const [{ data: services, error: servicesError }, { data: ratings }] = await Promise.all([
        (supabase as any)
          .from('provider_services')
          .select('*')
          .in('provider_id', providerIds)
          .eq('is_published', true)
          .eq('is_enabled', true)
          .eq('is_admin_approved', true),
        (supabase as any)
          .from('staff_ratings')
          .select('staff_id, rating')
          .in('staff_id', providerIds),
      ]);
      if (servicesError) {
        console.error('[marketplace/providers] Failed to load services:', servicesError);
        return NextResponse.json({ error: 'Unable to load services' }, { status: 503 });
      }

      (services || []).forEach((s: any) => {
        if (!servicesMap[s.provider_id]) servicesMap[s.provider_id] = [];
        servicesMap[s.provider_id].push(s);
      });

      (ratings || []).forEach((r: any) => {
        if (!ratingsMap[r.staff_id]) ratingsMap[r.staff_id] = { sum: 0, count: 0 };
        ratingsMap[r.staff_id].sum += Number(r.rating);
        ratingsMap[r.staff_id].count += 1;
      });
    }

    let results = (practices || []).map((p: any) => {
      const services = servicesMap[p.provider_id] || [];
      const matchingServices = consultationType
        ? services.filter((s: any) => s.consultation_type?.toLowerCase() === consultationType)
        : services;
      const minPrice = matchingServices.length > 0 ? Math.min(...matchingServices.map((s: any) =>
        Number(s.promo_price_ngn) > 0 ? Number(s.promo_price_ngn) : Number(s.price_ngn)
      )) : null;
      const rInfo = ratingsMap[p.provider_id];
      const avg_rating = rInfo && rInfo.count > 0 ? Math.round((rInfo.sum / rInfo.count) * 10) / 10 : null;
      return {
        ...p,
        services,
        min_price_ngn: minPrice,
        avg_rating,
        rating_count: rInfo?.count || 0,
      };
    });

    // Apply filters
    if (q) {
      results = results.filter((p: any) =>
        p.full_name?.toLowerCase().includes(q) ||
        p.speciality?.toLowerCase().includes(q) ||
        p.biography?.toLowerCase().includes(q) ||
        p.services.some((s: any) => s.service_name?.toLowerCase().includes(q))
      );
    }
    if (speciality) {
      results = results.filter((p: any) => p.speciality?.toLowerCase().includes(speciality));
    }
    if (location) {
      results = results.filter((p: any) => p.practice_location?.toLowerCase().includes(location));
    }
    if (consultationType) {
      results = results.filter((p: any) =>
        p.services.some((s: any) => s.consultation_type?.toLowerCase() === consultationType)
      );
    }
    if (maxPrice !== null && !Number.isNaN(maxPrice)) {
      results = results.filter((p: any) => p.min_price_ngn !== null && p.min_price_ngn <= maxPrice);
    }

    // Only list providers who currently offer a bookable service.
    results = results.filter((p: any) =>
      p.services.length > 0 && p.full_name && p.checklist_progress?.availability_set
    );

    const now = Date.now();
    const serviceDurations: Record<string, number> = {};
    Object.values(servicesMap).forEach((list) => {
      list.forEach((s: any) => {
        const d = Number(s.duration_minutes);
        if (s.id && Number.isFinite(d) && d > 0) serviceDurations[s.id] = d;
      });
    });

    const bookings: Record<string, Array<{ start: number; end: number }>> = {};
    const ids = results.map((p: any) => p.provider_id);
    // Keep each PostgREST filter small while fetching bookings in batches.
    for (let offset = 0; offset < ids.length; offset += 100) {
      for (let page = 0; ; page++) {
        const { data: appointments, error: bookingError } = await (supabaseAdmin as any)
          .from('appointments')
          .select('doctor_id, date, status, payment_status, duration, service_id, created_at')
          .in('doctor_id', ids.slice(offset, offset + 100))
          .gte('date', new Date(now - 24 * 60 * 60 * 1000).toISOString())
          .lt('date', new Date(now + 15 * 24 * 60 * 60 * 1000).toISOString())
          .order('id')
          .range(page * 1000, page * 1000 + 999);
        if (bookingError) {
          console.error('[marketplace/providers] Failed to load availability:', bookingError);
          return NextResponse.json({ error: 'Unable to load availability' }, { status: 503 });
        }
        for (const appointment of appointments || []) {
          const date = parseAppointmentDate(appointment.date);
          if (!date || !isBlockingAppointment(appointment, now)) continue;
          const start = date.getTime();
          const duration = resolveAppointmentDurationMinutes(appointment, serviceDurations, 30);
          (bookings[appointment.doctor_id] ||= []).push({ start, end: start + duration * 60000 });
        }
        if (!appointments || appointments.length < 1000) break;
      }
    }
    results = results.map((p: any) => {
      const schedule = Array.isArray(p.checklist_progress?.availability) ? p.checklist_progress.availability : [];
      const blocked = Array.isArray(p.checklist_progress?.blocked_dates) ? p.checklist_progress.blocked_dates : [];
      const durations = [...new Set<number>(p.services
        .filter((s: any) => !consultationType || s.consultation_type?.toLowerCase() === consultationType)
        .map((s: any) => Number(s.duration_minutes) > 0 ? Number(s.duration_minutes) : 20))];
      const slots = p.checklist_progress?.availability_set
        ? durations.map((duration) => findNextAvailableSlot(schedule, blocked, duration, bookings[p.provider_id] || [], now))
          .filter((slot): slot is string => Boolean(slot)).sort()
        : [];
      return { ...p, next_available_at: slots[0] || null };
    });
    if (availableSoon) results = results.filter((p: any) => p.next_available_at);

    return NextResponse.json({ providers: results });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
