import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { ensureConsultationRowForAppointment } from '@/lib/consultation-helpers';

const STAFF_ROLES = new Set([
  'doctor',
  'nurse',
  'midwife',
  'admin',
  'partner',
  'mental-health',
  'nurse-assistant',
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Session id is required' }, { status: 400 });
    }

    const [{ data: appointment }, { data: consultation }, { data: viewerProfile }] =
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
          .select('id, role, full_name, email')
          .eq('id', auth.user.id)
          .maybeSingle(),
      ]);

    if (!appointment && !consultation) {
      return NextResponse.json({ exists: false, error: 'Session not found' }, { status: 404 });
    }

    const viewerRole = viewerProfile?.role || auth.role || 'patient';
    const isAdmin = viewerRole === 'admin';
    const patientId = appointment?.user_id || consultation?.user_id || null;
    const doctorId = appointment?.doctor_id || consultation?.doctor_id || null;

    const isPatient = Boolean(patientId && auth.user.id === patientId);
    const isAssignedDoctor = Boolean(doctorId && auth.user.id === doctorId);
    const isUnassignedPoolStaff = Boolean(!doctorId && STAFF_ROLES.has(viewerRole));

    const [{ data: patientProfile }, { data: doctorProfile }] = await Promise.all([
      patientId
        ? (supabaseAdmin as any)
            .from('profiles')
            .select('id, full_name, email, date_of_birth, known_conditions, allergies, role')
            .eq('id', patientId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      doctorId
        ? (supabaseAdmin as any)
            .from('profiles')
            .select('id, full_name, email, role')
            .eq('id', doctorId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (!isPatient && !isAssignedDoctor && !isAdmin && !isUnassignedPoolStaff) {
      return NextResponse.json(
        {
          exists: true,
          forbidden: true,
          error: 'You do not have permission to access this session.',
          participants: {
            patientName: patientProfile?.full_name || 'Assigned Patient',
            patientEmail: patientProfile?.email || '',
            doctorName: doctorProfile?.full_name || 'Assigned Provider',
            doctorEmail: doctorProfile?.email || '',
            consultationType: consultation?.consultation_type || appointment?.type || 'video',
            status: appointment?.status || consultation?.status || 'confirmed',
          },
        },
        { status: 403 }
      );
    }

    // Resolve service duration: consultation -> appointment -> provider_services -> 20 min default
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

    // Check payment requirement on linked appointment
    const aptStatus = (appointment?.status || '').toLowerCase();
    const payStatus = (appointment?.payment_status || '').toLowerCase();
    const paymentRequired = Boolean(
      appointment && (aptStatus === 'awaiting_payment' || payStatus === 'unpaid')
    );

    if (paymentRequired) {
      return NextResponse.json({
        exists: true,
        paymentRequired: true,
        appointment,
        consultation: null,
        durationMinutes,
        viewerRole,
        isProvider: isAssignedDoctor || (isAdmin && !isPatient),
        patient: patientProfile,
        doctor: doctorProfile,
      });
    }

    // Self-heal missing consultation row for paid/confirmed appointments
    let activeConsultation = consultation;
    if (!activeConsultation && appointment) {
      const { data: created } = await ensureConsultationRowForAppointment(
        appointment,
        durationMinutes,
        'active'
      );
      activeConsultation = created || {
        id: appointment.id,
        user_id: appointment.user_id,
        doctor_id: appointment.doctor_id,
        consultation_type: (appointment.type || 'video').toLowerCase() === 'audio'
          ? 'voice'
          : (appointment.type || 'video').toLowerCase() === 'chat'
          ? 'chat'
          : 'video',
        status: 'active',
        duration_minutes: durationMinutes,
      };
    }

    if (appointment?.consultation_link_id && activeConsultation) {
      activeConsultation = {
        ...activeConsultation,
        channel_name: activeConsultation.channel_name || `medlud-link-${appointment.consultation_link_id}`,
      };
    }

    return NextResponse.json({
      exists: true,
      paymentRequired: false,
      appointment,
      consultation: activeConsultation,
      durationMinutes,
      viewerRole,
      isProvider: isAssignedDoctor || (isAdmin && !isPatient) || isUnassignedPoolStaff,
      patient: patientProfile,
      doctor: doctorProfile,
    });
  } catch (err: any) {
    console.error('[consultations/session] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
