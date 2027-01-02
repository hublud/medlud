import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import {
  isCallConsultationType,
  mergeTranscript,
  toCallTypeEnum,
} from '@/lib/transcript-helpers';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const currentUserId = auth.user.id;

    const body = await req.json();
    const { id, lines, transcript, durationSeconds } = body || {};
    if (!id) {
      return NextResponse.json({ error: 'Session id is required' }, { status: 400 });
    }

    const incoming = Array.isArray(lines) && lines.length > 0 ? lines : transcript;
    if (!incoming || (typeof incoming === 'string' && !incoming.trim())) {
      return NextResponse.json({ success: true, saved: false, reason: 'empty' });
    }

    const [{ data: appointment }, { data: consultation }, { data: profile }] =
      await Promise.all([
        (supabaseAdmin as any)
          .from('appointments')
          .select('id, user_id, doctor_id, type, status')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('consultations')
          .select('id, user_id, doctor_id, consultation_type, status')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('profiles')
          .select('role')
          .eq('id', currentUserId)
          .maybeSingle(),
      ]);

    if (!appointment && !consultation) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const patientId = appointment?.user_id || consultation?.user_id || null;
    const providerId = appointment?.doctor_id || consultation?.doctor_id || null;
    const isAdmin = (profile?.role || auth.role) === 'admin';
    const isParticipant = currentUserId === patientId || currentUserId === providerId;

    if (!isParticipant && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rawType = consultation?.consultation_type || appointment?.type || 'video';
    if (!isCallConsultationType(rawType) || !patientId) {
      return NextResponse.json({ success: true, saved: false, reason: 'not_call_session' });
    }

    const { data: existingCall } = await (supabaseAdmin as any)
      .from('telemedicine_calls')
      .select('id, transcript, status, duration')
      .eq('id', id)
      .maybeSingle();

    const mergedTranscript = mergeTranscript(existingCall?.transcript, incoming);
    const nowIso = new Date().toISOString();
    const nextDuration =
      Number.isFinite(durationSeconds) && durationSeconds > 0
        ? Math.max(Math.round(durationSeconds), Number(existingCall?.duration || 0))
        : existingCall?.duration || null;

    const { error: upsertErr } = await (supabaseAdmin as any)
      .from('telemedicine_calls')
      .upsert(
        {
          id,
          patient_id: patientId,
          provider_id: providerId,
          channel_name: `medlud-session-${id}`,
          call_type: toCallTypeEnum(rawType),
          status: existingCall?.status === 'completed' ? 'completed' : 'active',
          duration: nextDuration,
          transcript: mergedTranscript || null,
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      );

    if (upsertErr) {
      console.error('[consultations/transcript] upsert failed:', upsertErr.message);
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      saved: true,
      transcriptLength: mergedTranscript.length,
    });
  } catch (err: any) {
    console.error('[consultations/transcript] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
