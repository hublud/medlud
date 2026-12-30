import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const providerId = searchParams.get('providerId');
    const slug = searchParams.get('slug');

    if (!providerId && !slug) {
      return NextResponse.json({ error: 'providerId or slug is required' }, { status: 400 });
    }

    let query = (supabase as any).from('provider_practices').select('*');
    if (providerId) query = query.eq('provider_id', providerId);
    if (slug) query = query.eq('slug', slug);

    const { data: practice, error } = await query.maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    let services: any[] = [];
    if (practice) {
      const { data: svc } = await (supabase as any)
        .from('provider_services')
        .select('*')
        .eq('provider_id', practice.provider_id)
        .order('created_at', { ascending: true });
      services = svc || [];
    }

    return NextResponse.json({ practice, services });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const { provider_id, ...updates } = body;

    if (!provider_id) {
      return NextResponse.json({ error: 'provider_id is required' }, { status: 400 });
    }

    if (auth.user.id !== provider_id && auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Never allow providers to modify custom_commission_rate or is_verified
    if (auth.role !== 'admin') {
      delete updates.custom_commission_rate;
      delete updates.is_verified;
    }

    const { data, error } = await (supabaseAdmin as any)
      .from('provider_practices')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('provider_id', provider_id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ practice: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
