import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const providerId = searchParams.get('providerId');
    if (!providerId) return NextResponse.json({ error: 'providerId is required' }, { status: 400 });

    const { data: practice } = await (supabaseAdmin as any)
      .from('provider_practices')
      .select('checklist_progress')
      .eq('provider_id', providerId)
      .maybeSingle();

    return NextResponse.json({
      availability: practice?.checklist_progress?.availability || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { provider_id, availability } = body;
    if (!provider_id || !Array.isArray(availability)) {
      return NextResponse.json({ error: 'provider_id and availability array are required' }, { status: 400 });
    }

    const { data: practice } = await (supabaseAdmin as any)
      .from('provider_practices')
      .select('checklist_progress')
      .eq('provider_id', provider_id)
      .single();

    const nextChecklist = {
      ...(practice?.checklist_progress || {}),
      availability,
      availability_set: availability.some((d: any) => d.enabled),
    };

    const { error } = await (supabaseAdmin as any)
      .from('provider_practices')
      .update({
        checklist_progress: nextChecklist,
        updated_at: new Date().toISOString(),
      })
      .eq('provider_id', provider_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ availability, availability_set: nextChecklist.availability_set });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
