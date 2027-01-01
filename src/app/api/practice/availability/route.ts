import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';

function sanitizeAvailability(availability: any[]): { valid: boolean; cleaned: any[]; error?: string } {
  const allowedDays = new Set([
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  ]);
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  const cleaned: any[] = [];

  for (const item of availability) {
    const day = String(item?.day || '');
    if (!allowedDays.has(day)) {
      return { valid: false, cleaned: [], error: `Invalid day name: ${day}` };
    }
    const enabled = Boolean(item?.enabled);
    const start = String(item?.start || '09:00');
    const end = String(item?.end || '17:00');

    if (!timeRegex.test(start) || !timeRegex.test(end)) {
      return { valid: false, cleaned: [], error: `Invalid time format for ${day}. Use HH:MM.` };
    }
    if (enabled && start >= end) {
      return { valid: false, cleaned: [], error: `End time must be after start time for ${day}.` };
    }

    cleaned.push({ day, enabled, start, end });
  }

  for (let i = 0; i < cleaned.length; i++) {
    const first = cleaned[i];
    if (!first.enabled) continue;
    for (let j = i + 1; j < cleaned.length; j++) {
      const second = cleaned[j];
      if (second.enabled && first.day === second.day &&
          first.start < second.end && second.start < first.end) {
        return { valid: false, cleaned: [], error: `Availability periods overlap on ${first.day}.` };
      }
    }
  }

  return { valid: true, cleaned };
}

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

    const availability = practice?.checklist_progress?.availability || [];
    const availability_set = Boolean(practice?.checklist_progress?.availability_set);

    return NextResponse.json({
      availability,
      availability_set,
      blocked_dates: practice?.checklist_progress?.blocked_dates || [],
    });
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
    const { provider_id, availability, blocked_dates } = body;
    if (!provider_id || !Array.isArray(availability)) {
      return NextResponse.json({ error: 'provider_id and availability array are required' }, { status: 400 });
    }

    if (auth.user.id !== provider_id && auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { valid, cleaned, error: validationErr } = sanitizeAvailability(availability);
    if (!valid) {
      return NextResponse.json({ error: validationErr || 'Invalid availability data' }, { status: 400 });
    }
    if (blocked_dates !== undefined && (!Array.isArray(blocked_dates) || blocked_dates.some((date: unknown) => {
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return true;
      const parsed = new Date(`${date}T12:00:00Z`);
      return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date;
    }))) {
      return NextResponse.json({ error: 'Enter valid blocked dates.' }, { status: 400 });
    }

    const { data: practice } = await (supabaseAdmin as any)
      .from('provider_practices')
      .select('checklist_progress')
      .eq('provider_id', provider_id)
      .maybeSingle();

    if (!practice) {
      return NextResponse.json({ error: 'Provider practice not found' }, { status: 404 });
    }

    const nextChecklist = {
      ...(practice?.checklist_progress || {}),
      availability: cleaned,
      availability_set: cleaned.some((d: any) => d.enabled),
      ...(blocked_dates !== undefined ? { blocked_dates: [...new Set(blocked_dates)].sort() } : {}),
    };

    const { error } = await (supabaseAdmin as any)
      .from('provider_practices')
      .update({
        checklist_progress: nextChecklist,
        updated_at: new Date().toISOString(),
      })
      .eq('provider_id', provider_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ availability: cleaned, availability_set: nextChecklist.availability_set, blocked_dates: nextChecklist.blocked_dates || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
