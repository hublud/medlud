import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const providerId = searchParams.get('providerId');
    if (!providerId) return NextResponse.json({ error: 'providerId is required' }, { status: 400 });

    const { data, error } = await (supabaseAdmin as any)
      .from('staff_ratings')
      .select('rating, review, created_at')
      .eq('staff_id', providerId)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const ratings = data || [];
    const count = ratings.length;
    const avg = count > 0 ? Math.round((ratings.reduce((s: number, r: any) => s + Number(r.rating), 0) / count) * 10) / 10 : 0;

    return NextResponse.json({ avg_rating: avg, rating_count: count, ratings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { provider_id, patient_id, appointment_id, rating, review } = body;

    if (!provider_id || !patient_id || !rating || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Valid provider_id, patient_id, and rating (1-5) are required' }, { status: 400 });
    }

    const { data, error } = await (supabaseAdmin as any)
      .from('staff_ratings')
      .insert({
        staff_id: provider_id,
        patient_id,
        appointment_id: appointment_id || null,
        rating: Number(rating),
        review: review || null,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ rating: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
