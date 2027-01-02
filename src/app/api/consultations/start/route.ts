import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { ensureConsultationRowForAppointment, normalizeConsultationType } from '@/lib/consultation-helpers';
import { createUserNotificationAdmin } from '@/lib/user-notifications';

const CLINICAL_ROLES = new Set([
  'doctor',
  'nurse',
  'midwife',
  'admin',
  'mental-health',
  'nurse-assistant',
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const id = body?.id;
    if (!id) {
      return NextResponse.json({ error: 'Session id is required' }, { status: 400 });
    }

    const [{ data: appointment }, { data: consultation }, { data: profile }] =
      await Promise.all([
        (supabaseAdmin as any)
          .from('appointments')
          .select('*')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('consultations')
          .select('*')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('profiles')
          .select('role')
          .eq('id', auth.user.id)
          .maybeSingle(),
      ]);

    if (!appointment && !consultation) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const viewerRole = profile?.role || auth.role || 'patient';
    const doctorId = appointment?.doctor_id || consultation?.doctor_id;
    const isAssignedProvider = Boolean(doctorId && doctorId === auth.user.id);
    const isAdmin = viewerRole === 'admin';
    const isPoolClinician = Boolean(!doctorId && CLINICAL_ROLES.has(viewerRole));

    if (!isAssignedProvider && !isAdmin && !isPoolClinician) {
      return NextResponse.json(
        { error: 'Only the assigned doctor or nurse can start this session.' },
        { status: 403 }
      );
    }

    if (appointment) {
      const aptStatus = (appointment.status || '').toLowerCase();
      const payStatus = (appointment.payment_status || '').toLowerCase();
      if (aptStatus === 'awaiting_payment' || payStatus === 'unpaid') {
        return NextResponse.json(
          { error: 'Payment must be confirmed before starting this session.' },
          { status: 402 }
        );
      }
      if (aptStatus === 'cancelled' || aptStatus === 'refunded') {
        return NextResponse.json(
          { error: 'This appointment has been cancelled.' },
          { status: 400 }
        );
      }
    }

    let durationMinutes = Number(
      consultation?.duration_minutes || appointment?.duration_minutes || 0
    );
    if ((!durationMinutes || durationMinutes <= 0) && appointment?.service_id) {
      const { data: svc } = await (supabaseAdmin as any)
        .from('provider_services')
        .select('duration_minutes')
        .eq('id', appointment.service_id)
        .maybeSingle();
      if (svc?.duration_minutes && Number(svc.duration_minutes) > 0) {
        durationMinutes = Number(svc.duration_minutes);
      }
    }
    if (!durationMinutes || durationMinutes <= 0) durationMinutes = 20;

    const nowIso = new Date().toISOString();
    const consultType = normalizeConsultationType(
      consultation?.consultation_type || appointment?.type
    );
    const isChat = consultType === 'chat';

    // Update or create consultation row
    let updatedConsultation = consultation;
    if (consultation) {
      const updatePayload: Record<string, any> = {
        status: isChat ? 'in-progress' : 'active',
        updated_at: nowIso,
      };
      if (!consultation.started_at) {
        updatePayload.started_at = nowIso;
      }
      if (!consultation.doctor_id && isPoolClinician) {
        updatePayload.doctor_id = auth.user.id;
      }

      let { data, error } = await (supabaseAdmin as any)
        .from('consultations')
        .update(updatePayload)
        .eq('id', id)
        .select()
        .single();

      if (error && /updated_at|started_at/i.test(error.message || '')) {
        delete updatePayload.updated_at;
        delete updatePayload.started_at;
        const retry = await (supabaseAdmin as any)
          .from('consultations')
          .update(updatePayload)
          .eq('id', id)
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        console.error('[consultations/start] Consultation update failed:', error);
      } else {
        updatedConsultation = data;
      }
    } else if (appointment) {
      const { data } = await ensureConsultationRowForAppointment(
        { ...appointment, doctor_id: appointment.doctor_id || auth.user.id },
        durationMinutes,
        isChat ? 'in-progress' : 'active'
      );
      updatedConsultation = data;
    }

    // Update appointment status to ACTIVE (triggers real-time notification for waiting patient!)
    let updatedAppointment = appointment;
    if (appointment) {
      const aptUpdate: Record<string, any> = {
        status: 'ACTIVE',
        updated_at: nowIso,
      };
      if (!appointment.doctor_id && isPoolClinician) {
        aptUpdate.doctor_id = auth.user.id;
      }
      const { data: aptData, error: aptErr } = await (supabaseAdmin as any)
        .from('appointments')
        .update(aptUpdate)
        .eq('id', id)
        .select()
        .single();

      if (aptErr) {
        console.error('[consultations/start] Appointment update failed:', aptErr);
        return NextResponse.json({ error: aptErr.message }, { status: 500 });
      }
      updatedAppointment = aptData;
    }

    // Notify patient in-app (triggers unread badge, sound & browser/lockscreen alert)
    const patientUserId = updatedAppointment?.user_id || updatedConsultation?.user_id;
    if (patientUserId) {
      await createUserNotificationAdmin({
        userId: patientUserId,
        title: 'Your Consultation Has Started',
        message: 'Your healthcare provider has started your session. Tap to join now.',
        type: 'TELEMEDICINE',
        actionUrl: `/dashboard/telemedicine/session/${id}`,
      });
    }

    return NextResponse.json({
      success: true,
      appointment: updatedAppointment,
      consultation: updatedConsultation,
    });
  } catch (err: any) {
    console.error('[consultations/start] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
