import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import crypto from 'crypto';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const providerId = searchParams.get('providerId');
    const token = searchParams.get('token');
    const linkId = searchParams.get('id');

    if (linkId) {
      const { data: link, error } = await (supabaseAdmin as any)
        .from('consultation_links')
        .select('*')
        .eq('id', linkId)
        .maybeSingle();

      if (error || !link) {
        return NextResponse.json({ error: 'Consultation link not found' }, { status: 404 });
      }

      return NextResponse.json({ link });
    }

    if (token) {
      const { data: link, error } = await (supabaseAdmin as any)
        .from('consultation_links')
        .select('*')
        .eq('token', token)
        .maybeSingle();

      if (error || !link) {
        return NextResponse.json({ error: 'Consultation link not found' }, { status: 404 });
      }

      const { data: practice } = await (supabaseAdmin as any)
        .from('provider_practices')
        .select('full_name, profile_photo_url, speciality, qualifications, is_verified, slug')
        .eq('provider_id', link.provider_id)
        .maybeSingle();

      return NextResponse.json({ link, practice });
    }

    if (!providerId) {
      return NextResponse.json({ error: 'providerId or token is required' }, { status: 400 });
    }

    const { data, error } = await (supabaseAdmin as any)
      .from('consultation_links')
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ links: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const { provider_id, service_id, is_immediate = false, scheduled_at, expires_in_hours = 72 } = body;

    if (!provider_id || !service_id) {
      return NextResponse.json({ error: 'provider_id and service_id are required' }, { status: 400 });
    }

    if (auth.user.id !== provider_id && auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Retrieve service directly from doctor's published rate card
    const { data: service, error: svcErr } = await (supabaseAdmin as any)
      .from('provider_services')
      .select('*')
      .eq('id', service_id)
      .eq('provider_id', provider_id)
      .eq('is_published', true)
      .eq('is_enabled', true)
      .single();

    if (svcErr || !service) {
      return NextResponse.json({ error: 'Selected service is not published or enabled on your rate card' }, { status: 400 });
    }

    const token = crypto.randomBytes(12).toString('hex');
    const booking_reference = `MED-LNK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const expires_at = new Date(Date.now() + Number(expires_in_hours) * 3600 * 1000).toISOString();

    const { data, error } = await (supabaseAdmin as any)
      .from('consultation_links')
      .insert({
        token,
        provider_id,
        service_id: service.id,
        booking_reference,
        consultation_type: service.consultation_type,
        agreed_price_ngn: service.price_ngn,
        duration_minutes: service.duration_minutes,
        is_immediate: Boolean(is_immediate),
        scheduled_at: is_immediate ? null : (scheduled_at || null),
        expires_at,
        status: 'active',
        payment_status: 'unpaid',
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ link: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
