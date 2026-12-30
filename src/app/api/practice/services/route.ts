import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const providerId = searchParams.get('providerId');
    if (!providerId) return NextResponse.json({ error: 'providerId is required' }, { status: 400 });

    const { data, error } = await (supabaseAdmin as any)
      .from('provider_services')
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ services: data || [] });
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
    const {
      provider_id,
      provider_type = 'doctor',
      service_name,
      description,
      consultation_type,
      price_ngn,
      promo_price_ngn,
      duration_minutes = 20,
      is_enabled = true,
      is_published = false,
    } = body;

    if (!provider_id || !service_name || !consultation_type || price_ngn === undefined) {
      return NextResponse.json({ error: 'Missing required service fields' }, { status: 400 });
    }

    if (auth.user.id !== provider_id && auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Nurses can only offer admin-approved services; default is_admin_approved to false for nurse-created unless admin approves
    const is_admin_approved = provider_type === 'doctor' ? true : false;

    const parsedDuration = Number(duration_minutes);
    const validDuration = Number.isFinite(parsedDuration) && parsedDuration > 0 ? Math.min(Math.round(parsedDuration), 240) : 20;

    const { data, error } = await (supabaseAdmin as any)
      .from('provider_services')
      .insert({
        provider_id,
        provider_type,
        service_name,
        description: description || null,
        consultation_type,
        price_ngn: Number(price_ngn),
        promo_price_ngn: promo_price_ngn ? Number(promo_price_ngn) : null,
        duration_minutes: validDuration,
        is_enabled,
        is_published,
        is_admin_approved,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ service: data }, { status: 201 });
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
    const { id, ...updates } = body;
    if (!id) return NextResponse.json({ error: 'Service id is required' }, { status: 400 });

    const { data: existing } = await (supabaseAdmin as any)
      .from('provider_services')
      .select('provider_id')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    }

    if (existing.provider_id !== auth.user.id && auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Never allow provider to self-approve restricted services or reassign ownership
    if (auth.role !== 'admin') {
      delete updates.is_admin_approved;
      delete updates.provider_id;
    }

    if (updates.duration_minutes !== undefined) {
      const parsedDuration = Number(updates.duration_minutes);
      updates.duration_minutes =
        Number.isFinite(parsedDuration) && parsedDuration > 0 ? Math.min(Math.round(parsedDuration), 240) : 20;
    }

    const { data, error } = await (supabaseAdmin as any)
      .from('provider_services')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ service: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Service id is required' }, { status: 400 });

    const { data: existing } = await (supabaseAdmin as any)
      .from('provider_services')
      .select('provider_id')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    }

    if (existing.provider_id !== auth.user.id && auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { error } = await (supabaseAdmin as any)
      .from('provider_services')
      .delete()
      .eq('id', id)
      .eq('is_published', false); // Only allow deleting unpublished services

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ deleted: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
