import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import {
  getWatDateString,
  getWatDayName,
  fitsAvailabilityPeriod,
  parseAppointmentDate,
} from '@/utils/dateUtils';
import { isBlockingAppointment, resolveAppointmentDurationMinutes } from '@/lib/consultation-helpers';

const DEFAULT_COMMISSION_RATE = 0.20;

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user || !auth.token) {
      return NextResponse.json(
        { error: 'Authentication required. Please log in to book a consultation.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      provider_id,
      service_id,
      date,
      reason,
      link_token,
    } = body;

    if (!provider_id || !service_id || !date) {
      return NextResponse.json(
        { error: 'provider_id, service_id, and date are required' },
        { status: 400 }
      );
    }

    const nowMs = Date.now();
    let consultationLink: any = null;
    if (link_token) {
      const { data: foundLink } = await (supabaseAdmin as any)
        .from('consultation_links')
        .select('*')
        .eq('token', link_token)
        .eq('provider_id', provider_id)
        .maybeSingle();
      if (!foundLink) {
        return NextResponse.json({ error: 'Consultation link not found or invalid' }, { status: 404 });
      }
      if (foundLink.expires_at && new Date(foundLink.expires_at).getTime() < nowMs) {
        return NextResponse.json({ error: 'This consultation link has expired.' }, { status: 400 });
      }
      if (foundLink.payment_status === 'paid' && foundLink.appointment_id) {
        return NextResponse.json({ error: 'This consultation link has already been paid.' }, { status: 409 });
      }
      consultationLink = foundLink;
    }

    const isImmediateLink = Boolean(consultationLink?.is_immediate);

    const bookingDate = isImmediateLink ? new Date(nowMs) : new Date(date);
    if (Number.isNaN(bookingDate.getTime())) {
      return NextResponse.json({ error: 'Invalid booking date' }, { status: 400 });
    }

    if (!isImmediateLink && bookingDate.getTime() <= nowMs) {
      return NextResponse.json(
        { error: 'Please select a future date and time slot.' },
        { status: 400 }
      );
    }

    // Always bind the appointment to the authenticated user (never trust client user_id)
    const user_id = auth.user.id;

    // Verify provider practice is verified
    const { data: practice, error: pracErr } = await (supabaseAdmin as any)
      .from('provider_practices')
      .select('provider_id, full_name, is_verified, is_published, custom_commission_rate, checklist_progress')
      .eq('provider_id', provider_id)
      .eq('is_verified', true)
      .single();

    if (pracErr || !practice) {
      return NextResponse.json({ error: 'Provider is not verified' }, { status: 400 });
    }

    // Retrieve published service price & duration snapshot
    const { data: service, error: svcErr } = await (supabaseAdmin as any)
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

    const rawPromo = service.promo_price_ngn != null ? Number(service.promo_price_ngn) : null;
    const agreedPrice = consultationLink?.agreed_price_ngn != null && Number(consultationLink.agreed_price_ngn) > 0
      ? Number(consultationLink.agreed_price_ngn)
      : (rawPromo && rawPromo > 0 ? rawPromo : Number(service.price_ngn));
    const durationMinutes = consultationLink?.duration_minutes && Number(consultationLink.duration_minutes) > 0
      ? Number(consultationLink.duration_minutes)
      : (Number(service.duration_minutes) > 0 ? Number(service.duration_minutes) : 20);

    if (!Number.isFinite(agreedPrice) || agreedPrice < 0) {
      return NextResponse.json({ error: 'Invalid service pricing' }, { status: 400 });
    }

    // Immediate links generated directly by the doctor bypass standard slot windows & overlap checks
    if (!isImmediateLink) {
      // Validate selected slot falls inside provider's configured available hours (WAT)
      const availability = practice.checklist_progress?.availability;
      if (!Array.isArray(availability) || !practice.checklist_progress?.availability_set) {
        return NextResponse.json({ error: 'This provider has not configured availability.' }, { status: 400 });
      }
      {
        const watDateStr = getWatDateString(bookingDate);
        if (Array.isArray(practice.checklist_progress?.blocked_dates) &&
            practice.checklist_progress.blocked_dates.includes(watDateStr)) {
          return NextResponse.json({ error: 'This provider is unavailable on the selected date.' }, { status: 400 });
        }
        const dayName = getWatDayName(watDateStr);
        const windows = availability.filter(
          (d: any) => d?.enabled && String(d?.day || '').toLowerCase() === dayName.toLowerCase()
        );
        if (!windows.length) {
          return NextResponse.json(
            { error: `This provider is not available on ${dayName}s. Please pick an available day.` },
            { status: 400 }
          );
        }
        const watTimeDate = new Date(bookingDate.getTime() + 60 * 60 * 1000);
        const slotStartMin = watTimeDate.getUTCHours() * 60 + watTimeDate.getUTCMinutes();
        const fitsWindow = windows.some((window: any) => fitsAvailabilityPeriod(slotStartMin, durationMinutes, window));
        if (!fitsWindow || bookingDate.getUTCSeconds() !== 0 || bookingDate.getUTCMilliseconds() !== 0) {
          return NextResponse.json(
            { error: `Please select an available time slot on ${dayName}.` },
            { status: 400 }
          );
        }
      }

      // Prevent double-booking overlapping slots for this provider
      const rangeStartIso = new Date(bookingDate.getTime() - 4 * 60 * 60 * 1000).toISOString();
      const rangeEndIso = new Date(bookingDate.getTime() + (durationMinutes + 60) * 60 * 1000).toISOString();
      const { data: nearbyApts, error: nearbyErr } = await (supabaseAdmin as any)
        .from('appointments')
        .select('id, date, status, payment_status, duration, service_id, created_at')
        .eq('doctor_id', provider_id)
        .gte('date', rangeStartIso)
        .lte('date', rangeEndIso);

      if (nearbyErr) {
        console.error('[bookings] Failed to check slot overlap:', nearbyErr);
        return NextResponse.json({ error: 'Unable to verify slot availability' }, { status: 503 });
      }

      const nearbySvcIds = Array.from(
        new Set<string>((nearbyApts || []).map((a: any) => String(a.service_id || '')).filter(Boolean))
      );
      const serviceDurations: Record<string, number> = { [service.id]: durationMinutes };
      const missingSvcIds = nearbySvcIds.filter((id) => !(id in serviceDurations));
      if (missingSvcIds.length > 0) {
        const { data: svcs } = await (supabaseAdmin as any)
          .from('provider_services')
          .select('id, duration_minutes')
          .in('id', missingSvcIds);
        (svcs || []).forEach((s: any) => {
          if (s.id && Number(s.duration_minutes) > 0) serviceDurations[s.id] = Number(s.duration_minutes);
        });
      }

      const newStartMs = bookingDate.getTime();
      const newEndMs = newStartMs + durationMinutes * 60 * 1000;
      const conflict = (nearbyApts || []).some((a: any) => {
        if (!isBlockingAppointment(a, nowMs)) return false;
        const parsed = parseAppointmentDate(a.date);
        if (!parsed) return false;
        const existingDur = resolveAppointmentDurationMinutes(a, serviceDurations, 30);
        const existingStartMs = parsed.getTime();
        const existingEndMs = existingStartMs + existingDur * 60 * 1000;
        return newStartMs < existingEndMs && newEndMs > existingStartMs;
      });

      if (conflict) {
        return NextResponse.json(
          { error: 'That time slot has just been booked. Please pick another available slot.' },
          { status: 409 }
        );
      }
    }

    const commissionRate = practice.custom_commission_rate
      ? Number(practice.custom_commission_rate) / 100
      : DEFAULT_COMMISSION_RATE;
    const platformCommission = Math.round(agreedPrice * commissionRate * 100) / 100;
    const providerEarnings = Math.round((agreedPrice - platformCommission) * 100) / 100;

    const consultationLinkId: string | null = consultationLink?.id || null;
    const bookingSource = consultationLinkId ? 'provider_link' : 'marketplace';

    const dbClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { global: { headers: { Authorization: `Bearer ${auth.token}` } } }
    );

    // Appointment MUST start unpaid / awaiting_payment until gateway confirms payment
    const insertPayload: Record<string, any> = {
      user_id,
      doctor_id: provider_id,
      title: `${service.service_name} with ${practice.full_name}`,
      symptoms: reason || null,
      type: service.consultation_type,
      date: bookingDate.toISOString(),
      status: 'awaiting_payment',
      agreed_price_ngn: agreedPrice,
      platform_commission_ngn: platformCommission,
      provider_earnings_ngn: providerEarnings,
      booking_source: bookingSource,
      consultation_link_id: consultationLinkId,
      service_id: service.id,
      payment_status: 'unpaid',
      duration_minutes: durationMinutes,
    };

    let { data: appointment, error: aptErr } = await (dbClient as any)
      .from('appointments')
      .insert(insertPayload)
      .select()
      .single();

    // Graceful fallback if optional duration_minutes column hasn't been added yet
    if (aptErr && /duration_minutes/i.test(aptErr.message || '')) {
      delete insertPayload.duration_minutes;
      const retry = await (dbClient as any)
        .from('appointments')
        .insert(insertPayload)
        .select()
        .single();
      appointment = retry.data;
      aptErr = retry.error;
    }

    if (aptErr) {
      return NextResponse.json({ error: aptErr.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        appointment: {
          ...appointment,
          duration_minutes: appointment.duration_minutes ?? durationMinutes,
        },
        duration_minutes: durationMinutes,
        agreed_price_ngn: agreedPrice,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
