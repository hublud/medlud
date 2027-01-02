import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import {
  AvailabilityDay,
  getWatDateString,
  getWatDayName,
  buildWatIso,
  formatTime12h,
  parseTimeToMinutes,
  minutesToHHMM,
  parseAppointmentDate,
} from '@/utils/dateUtils';
import { isBlockingAppointment, resolveAppointmentDurationMinutes } from '@/lib/consultation-helpers';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveSchedule(raw: any): { schedule: AvailabilityDay[]; configured: boolean } {
  if (Array.isArray(raw) && raw.length > 0) {
    return { schedule: raw as AvailabilityDay[], configured: true };
  }
  return { schedule: [], configured: false };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const providerId = searchParams.get('providerId');
    const requestedDate = searchParams.get('date');
    const serviceId = searchParams.get('serviceId');
    const durationParam = Number(searchParams.get('duration') || 0);

    if (!providerId) {
      return NextResponse.json({ error: 'providerId is required' }, { status: 400 });
    }

    const { data: practice, error: pracErr } = await (supabaseAdmin as any)
      .from('provider_practices')
      .select('provider_id, checklist_progress')
      .eq('provider_id', providerId)
      .maybeSingle();

    if (pracErr || !practice) {
      return NextResponse.json({ error: 'Provider practice not found' }, { status: 404 });
    }

    let durationMinutes = Number.isFinite(durationParam) && durationParam >= 5 ? Math.min(Math.round(durationParam), 240) : 0;
    if (serviceId) {
      const { data: svc } = await (supabaseAdmin as any)
        .from('provider_services')
        .select('duration_minutes')
        .eq('id', serviceId)
        .eq('provider_id', providerId)
        .eq('is_enabled', true)
        .eq('is_published', true)
        .maybeSingle();
      if (!svc) return NextResponse.json({ error: 'Service not found' }, { status: 404 });
      durationMinutes = Number(svc.duration_minutes) > 0 ? Number(svc.duration_minutes) : 20;
    }
    if (!durationMinutes) durationMinutes = 30;

    const { schedule, configured } = resolveSchedule(practice.checklist_progress?.availability);
    const availabilitySet = Boolean(practice.checklist_progress?.availability_set) || configured;
    const blockedDates: string[] = Array.isArray(practice.checklist_progress?.blocked_dates)
      ? practice.checklist_progress.blocked_dates : [];

    const todayWat = getWatDateString();
    const targetDate = requestedDate && DATE_RE.test(requestedDate) ? requestedDate : todayWat;

    // Build next 14 days in WAT so patient UI can highlight open days immediately
    const nextDates: Array<{ date: string; day_name: string; short_label: string; enabled: boolean }> = [];
    const baseNoonUtc = new Date(`${todayWat}T12:00:00+01:00`).getTime();
    for (let i = 0; i < 14; i++) {
      const d = new Date(baseNoonUtc + i * 24 * 60 * 60 * 1000);
      const dateStr = getWatDateString(d);
      const dayName = getWatDayName(dateStr);
      const dayCfg = schedule.find((s) => s.day.toLowerCase() === dayName.toLowerCase() && s.enabled);
      const shortLabel = d.toLocaleDateString('en-NG', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Africa/Lagos',
      });
      nextDates.push({
        date: dateStr,
        day_name: dayName,
        short_label: shortLabel,
        enabled: Boolean(dayCfg?.enabled) && !blockedDates.includes(dateStr),
      });
    }

    const dayName = getWatDayName(targetDate);
    const windows = blockedDates.includes(targetDate) ? [] :
      schedule.filter((s) => s.day.toLowerCase() === dayName.toLowerCase() && s.enabled);

    if (!windows.length) {
      return NextResponse.json({
        date: targetDate,
        day_name: dayName,
        day_enabled: false,
        duration_minutes: durationMinutes,
        availability_configured: availabilitySet,
        availability: schedule,
        next_dates: nextDates,
        slots: [],
      });
    }

    const validWindows = windows.filter((w) => {
      const start = parseTimeToMinutes(w.start);
      return start >= 0 && parseTimeToMinutes(w.end) > start;
    }).sort((a, b) => a.start.localeCompare(b.start));
    if (!validWindows.length) {
      return NextResponse.json({
        date: targetDate,
        day_name: dayName,
        day_enabled: false,
        duration_minutes: durationMinutes,
        availability_configured: availabilitySet,
        availability: schedule,
        next_dates: nextDates,
        slots: [],
      });
    }

    // Fetch existing appointments for this provider around targetDate
    const windowStartIso = new Date(new Date(`${targetDate}T00:00:00+01:00`).getTime() - 4 * 60 * 60 * 1000).toISOString();
    const windowEndIso = new Date(new Date(`${targetDate}T23:59:59+01:00`).getTime() + 4 * 60 * 60 * 1000).toISOString();

    const { data: existingApts, error: existingErr } = await (supabaseAdmin as any)
      .from('appointments')
      .select('id, date, status, payment_status, duration, service_id, created_at')
      .eq('doctor_id', providerId)
      .gte('date', windowStartIso)
      .lte('date', windowEndIso);

    if (existingErr) {
      console.error('[practice/slots] Failed to load existing appointments:', existingErr);
      return NextResponse.json({ error: 'Unable to load existing bookings' }, { status: 503 });
    }

    const svcIds = [...new Set((existingApts || []).map((a: any) => a.service_id).filter(Boolean))];
    const serviceDurations: Record<string, number> = {};
    if (svcIds.length > 0) {
      const { data: svcs } = await (supabaseAdmin as any)
        .from('provider_services')
        .select('id, duration_minutes')
        .in('id', svcIds);
      (svcs || []).forEach((s: any) => {
        if (s.id && Number(s.duration_minutes) > 0) serviceDurations[s.id] = Number(s.duration_minutes);
      });
    }

    const nowMs = Date.now();
    const bookedRanges: Array<{ start: number; end: number }> = (existingApts || [])
      .filter((a: any) => isBlockingAppointment(a, nowMs))
      .map((a: any) => {
        const parsed = parseAppointmentDate(a.date);
        if (!parsed) return null;
        const dur = resolveAppointmentDurationMinutes(a, serviceDurations, 30);
        return {
          start: parsed.getTime(),
          end: parsed.getTime() + dur * 60 * 1000,
        };
      })
      .filter(Boolean) as Array<{ start: number; end: number }>;

    const slots: Array<{
      time: string;
      label: string;
      iso: string;
      available: boolean;
      reason: 'past' | 'booked' | null;
    }> = [];

    const stepMin = durationMinutes;
    for (const window of validWindows) {
      const startMin = parseTimeToMinutes(window.start);
      const endMin = parseTimeToMinutes(window.end);
      for (let m = startMin; m + durationMinutes <= endMin; m += stepMin) {
      const hhmm = minutesToHHMM(m);
      const iso = buildWatIso(targetDate, hhmm);
      const slotStartMs = new Date(iso).getTime();
      const slotEndMs = slotStartMs + durationMinutes * 60 * 1000;

      const isPast = slotStartMs <= nowMs + 60 * 1000;
      const isBooked = bookedRanges.some((r) => slotStartMs < r.end && slotEndMs > r.start);

      slots.push({
        time: hhmm,
        label: formatTime12h(hhmm),
        iso,
        available: !isPast && !isBooked,
        reason: isPast ? 'past' : isBooked ? 'booked' : null,
      });
      }
    }

    return NextResponse.json({
      date: targetDate,
      day_name: dayName,
      day_enabled: true,
      window: { start: validWindows[0].start, end: validWindows[validWindows.length - 1].end },
      windows: validWindows.map(({ start, end }) => ({ start, end })),
      duration_minutes: durationMinutes,
      availability_configured: availabilitySet,
      availability: schedule,
      next_dates: nextDates,
      slots,
    });
  } catch (err: any) {
    console.error('[practice/slots] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
