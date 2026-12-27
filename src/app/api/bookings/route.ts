import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

const DEFAULT_COMMISSION_RATE = 0.20;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      user_id,
      provider_id,
      service_id,
      date,
      reason,
      link_token,
    } = body;

    if (!user_id || !provider_id || !service_id || !date) {
      return NextResponse.json(
        { error: 'user_id, provider_id, service_id, and date are required' },
        { status: 400 }
      );
    }

    // Verify provider practice is verified and published
    const { data: practice, error: pracErr } = await (supabase as any)
      .from('provider_practices')
      .select('provider_id, full_name, is_verified, is_published, custom_commission_rate')
      .eq('provider_id', provider_id)
      .eq('is_verified', true)
      .single();

    if (pracErr || !practice) {
      return NextResponse.json({ error: 'Provider is not verified' }, { status: 400 });
    }

    // Retrieve published service price snapshot
    const { data: service, error: svcErr } = await (supabase as any)
      .from('provider_services')
      .select('*')
      .eq('id', service_id)
      .eq('provider_id', provider_id)
      .eq('is_published', true)
      .eq('is_enabled', true)
      .single();

    if (svcErr || !service) {
      return NextResponse.json({ error: 'Selected service is not available' }, { status: 400 });
    }

    const agreedPrice = Number(service.price_ngn);
    const commissionRate = practice.custom_commission_rate
      ? Number(practice.custom_commission_rate) / 100
      : DEFAULT_COMMISSION_RATE;
    const platformCommission = Math.round(agreedPrice * commissionRate * 100) / 100;
    const providerEarnings = Math.round((agreedPrice - platformCommission) * 100) / 100;

    let consultationLinkId: string | null = null;
    const bookingSource = link_token ? 'provider_link' : 'marketplace';

    if (link_token) {
      const { data: link } = await (supabase as any)
        .from('consultation_links')
        .select('id')
        .eq('token', link_token)
        .maybeSingle();
      if (link) consultationLinkId = link.id;
    }

    const authHeader = req.headers.get('authorization');
    const dbClient = authHeader
      ? createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          { global: { headers: { Authorization: authHeader } } }
        )
      : supabase;

    const { data: appointment, error: aptErr } = await (dbClient as any)
      .from('appointments')
      .insert({
        user_id,
        doctor_id: provider_id,
        title: `${service.service_name} with ${practice.full_name}`,
        symptoms: reason || null,
        type: service.consultation_type,
        date,
        status: 'confirmed',
        agreed_price_ngn: agreedPrice,
        platform_commission_ngn: platformCommission,
        provider_earnings_ngn: providerEarnings,
        booking_source: bookingSource,
        consultation_link_id: consultationLinkId,
        service_id: service.id,
        payment_status: 'paid',
      })
      .select()
      .single();

    if (aptErr) {
      return NextResponse.json({ error: aptErr.message }, { status: 500 });
    }

    if (consultationLinkId) {
      await (supabase as any)
        .from('consultation_links')
        .update({ status: 'booked', payment_status: 'paid', appointment_id: appointment.id })
        .eq('id', consultationLinkId);
    }

    return NextResponse.json({ appointment }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
