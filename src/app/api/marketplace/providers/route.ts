import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'all'; // 'all' | 'doctor' | 'nurse' | 'midwife'
    const q = (searchParams.get('q') || '').toLowerCase();
    const speciality = (searchParams.get('speciality') || '').toLowerCase();
    const location = (searchParams.get('location') || '').toLowerCase();
    const consultationType = (searchParams.get('consultationType') || '').toLowerCase();
    const maxPrice = searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : null;

    let query = (supabaseAdmin as any)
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
      const [{ data: services }, { data: ratings }] = await Promise.all([
        (supabaseAdmin as any)
          .from('provider_services')
          .select('*')
          .in('provider_id', providerIds)
          .eq('is_published', true)
          .eq('is_enabled', true)
          .eq('is_admin_approved', true),
        (supabaseAdmin as any)
          .from('staff_ratings')
          .select('staff_id, rating')
          .in('staff_id', providerIds),
      ]);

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
      const minPrice = services.length > 0 ? Math.min(...services.map((s: any) => Number(s.price_ngn))) : null;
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

    // For nurses, only show nurses with at least one approved published service
    if (type === 'nurse') {
      results = results.filter((p: any) => p.services.length > 0);
    }

    return NextResponse.json({ providers: results });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
