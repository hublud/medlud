import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { resend } from '@/lib/resend';
import { resolveRequestAppUrl } from '@/lib/paystack-verify';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import { createUserNotificationAdmin } from '@/lib/user-notifications';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFromAddress(): string {
  const configured = process.env.RESEND_FROM_EMAIL?.trim();
  if (configured && !configured.toLowerCase().includes('resend.dev')) {
    return configured;
  }
  return 'Medlud <noreply@medlud.com>';
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const currentUserId = auth.user.id;

    const body = await req.json();
    const {
      appointmentId,
      doctorNotes = '',
      prescriptions = [],
      completeAndNotify = false,
      followUp,
    } = body || {};

    if (!appointmentId) {
      return NextResponse.json({ error: 'appointmentId is required' }, { status: 400 });
    }

    const [{ data: appointment, error: aptErr }, { data: callerProfile }] = await Promise.all([
      (supabaseAdmin as any)
        .from('appointments')
        .select('*')
        .eq('id', appointmentId)
        .maybeSingle(),
      (supabaseAdmin as any)
        .from('profiles')
        .select('id, role, full_name, email')
        .eq('id', currentUserId)
        .maybeSingle(),
    ]);

    if (aptErr || !appointment) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    const callerRole = callerProfile?.role || auth.role || 'patient';
    const isAdmin = callerRole === 'admin';
    const isAssignedProvider = appointment.doctor_id === currentUserId;
    const isClinicalStaff = ['doctor', 'nurse', 'midwife', 'mental-health', 'nurse-assistant'].includes(callerRole);

    if (!isAssignedProvider && !isAdmin && !(isClinicalStaff && !appointment.doctor_id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const trimmedNotes = String(doctorNotes || '').trim();
    const validPrescriptions = (Array.isArray(prescriptions) ? prescriptions : [])
      .filter((p: any) => String(p?.medication || '').trim().length > 0)
      .map((p: any) => ({
        appointment_id: appointmentId,
        medication: String(p.medication).trim(),
        dosage: String(p.dosage || 'As directed').trim(),
        frequency: String(p.frequency || 'As directed').trim(),
        duration: String(p.duration || 'As directed').trim(),
        notes: p.notes ? String(p.notes).trim() : null,
      }));

    if (!trimmedNotes && validPrescriptions.length === 0) {
      return NextResponse.json(
        { error: 'Please enter clinical notes / diagnosis or add at least one medication before saving.' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    // 1. Update appointment with clinical notes / diagnosis (and mark COMPLETED when finalizing)
    const aptUpdate: Record<string, any> = {
      doctor_response: trimmedNotes || appointment.doctor_response || null,
      updated_at: nowIso,
    };
    if (!appointment.doctor_id) {
      aptUpdate.doctor_id = currentUserId;
    }
    if (completeAndNotify) {
      aptUpdate.status = 'COMPLETED';
    }

    const { error: updateErr } = await (supabaseAdmin as any)
      .from('appointments')
      .update(aptUpdate)
      .eq('id', appointmentId);

    if (updateErr) {
      console.error('[save-report] Appointment update failed:', updateErr);
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // 2. Replace prescriptions cleanly (prevents duplicates on repeat saves)
    await (supabaseAdmin as any)
      .from('prescriptions')
      .delete()
      .eq('appointment_id', appointmentId);

    let savedPrescriptions: any[] = [];
    if (validPrescriptions.length > 0) {
      const { data: rxRows, error: rxErr } = await (supabaseAdmin as any)
        .from('prescriptions')
        .insert(validPrescriptions)
        .select();
      if (rxErr) {
        console.error('[save-report] Prescription insert failed:', rxErr);
        return NextResponse.json({ error: 'Failed to save prescriptions: ' + rxErr.message }, { status: 500 });
      }
      savedPrescriptions = rxRows || [];
    }

    // 3. Keep telemedicine_calls synced for video/voice calls so post-call summary & patient page show notes
    const rawType = (appointment.type || '').toLowerCase();
    if (['video', 'voice', 'audio', 'call'].includes(rawType)) {
      const { data: existingCall } = await (supabaseAdmin as any)
        .from('telemedicine_calls')
        .select('id, status')
        .eq('id', appointmentId)
        .maybeSingle();

      const callPayload: Record<string, any> = {
        id: appointmentId,
        patient_id: appointment.user_id,
        provider_id: appointment.doctor_id || currentUserId,
        channel_name: `medlud-session-${appointmentId}`,
        call_type: rawType === 'video' ? 'VIDEO' : 'VOICE',
        status: completeAndNotify ? 'completed' : existingCall?.status || 'completed',
        provider_notes: trimmedNotes || null,
        diagnosis_notes: trimmedNotes || null,
        doctor_summary: trimmedNotes || null,
        updated_at: nowIso,
      };

      const { error: callErr } = await (supabaseAdmin as any)
        .from('telemedicine_calls')
        .upsert(callPayload, { onConflict: 'id' });
      if (callErr) {
        console.warn('[save-report] telemedicine_calls sync warning:', callErr.message);
      }
    }

    // 4. Best-effort EMR records & follow-up schedule when completing
    if (completeAndNotify) {
      const emrTasks: Promise<any>[] = [];

      emrTasks.push(
        (supabaseAdmin as any)
          .from('consultation_history')
          .insert({
            appointment_id: appointmentId,
            patient_id: appointment.user_id,
            doctor_id: appointment.doctor_id || currentUserId,
            symptoms: appointment.symptoms || appointment.title || null,
            diagnosis_notes: trimmedNotes || null,
            treatment_plan: validPrescriptions
              .map((p) => `${p.medication} ${p.dosage} (${p.frequency}, ${p.duration})`)
              .join('\n'),
          })
      );

      if (trimmedNotes) {
        emrTasks.push(
          (supabaseAdmin as any)
            .from('diagnosis_records')
            .insert({
              patient_id: appointment.user_id,
              doctor_id: appointment.doctor_id || currentUserId,
              appointment_id: appointmentId,
              diagnosis: trimmedNotes.split('\n')[0].slice(0, 200),
              severity:
                appointment.priority === 'URGENT' || appointment.priority === 'HIGH'
                  ? 'SEVERE'
                  : 'MODERATE',
              status: 'ACTIVE',
            })
        );
      }

      if (validPrescriptions.length > 0) {
        emrTasks.push(
          (supabaseAdmin as any)
            .from('prescription_history')
            .insert(
              validPrescriptions.map((p) => ({
                patient_id: appointment.user_id,
                doctor_id: appointment.doctor_id || currentUserId,
                appointment_id: appointmentId,
                medication: p.medication,
                dosage: p.dosage,
                frequency: p.frequency,
                duration: p.duration,
                notes: p.notes,
                pharmacy_fulfillment_status: 'pending',
              }))
            )
        );
      }

      if (followUp?.enabled) {
        const intervalDays = Math.max(1, Math.min(60, Number(followUp.intervalDays) || 3));
        const scheduledAtDate = new Date();
        scheduledAtDate.setDate(scheduledAtDate.getDate() + intervalDays);

        emrTasks.push(
          (supabaseAdmin as any)
            .from('follow_up_schedules')
            .insert({
              appointment_id: appointmentId,
              doctor_id: appointment.doctor_id || currentUserId,
              patient_id: appointment.user_id,
              follow_up_type: followUp.type || 'symptom',
              details: {
                questions: String(followUp.questions || '')
                  .split('\n')
                  .map((q) => q.trim())
                  .filter(Boolean),
                checklist: String(followUp.checklist || '')
                  .split(',')
                  .map((c) => c.trim())
                  .filter(Boolean),
              },
              scheduled_at: scheduledAtDate.toISOString(),
              status: 'Scheduled',
            })
        );
      }

      await Promise.allSettled(emrTasks);
    }

    // 5. Notify patient via branded email with clear access instructions
    let emailSent = false;
    if (completeAndNotify && appointment.user_id) {
      const [{ data: patient, error: patientErr }, { data: provider }] = await Promise.all([
        (supabaseAdmin as any)
          .from('profiles')
          .select('email, full_name')
          .eq('id', appointment.user_id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('profiles')
          .select('full_name, role')
          .eq('id', appointment.doctor_id || currentUserId)
          .maybeSingle(),
      ]);

      if (patientErr) {
        console.error('[save-report] Failed to fetch patient profile for email:', patientErr.message);
      }

      const rawDocName = provider?.full_name || callerProfile?.full_name || 'Your Healthcare Provider';
      const docRole = provider?.role || callerRole;
      const doctorDisplayName =
        docRole === 'doctor' && !/^dr\.?\s/i.test(rawDocName) ? `Dr. ${rawDocName}` : rawDocName;
      const patientFirstName = (patient?.full_name || 'there').split(/\s+/)[0];

      await createUserNotificationAdmin({
        userId: appointment.user_id,
        title: validPrescriptions.length > 0 ? 'Report & Prescription Ready' : 'Consultation Report Ready',
        message: `${doctorDisplayName} has posted your consultation notes${
          validPrescriptions.length > 0
            ? ` and ${validPrescriptions.length} prescription${validPrescriptions.length === 1 ? '' : 's'}`
            : ''
        }. Tap to view.`,
        type: validPrescriptions.length > 0 ? 'PRESCRIPTION' : 'APPOINTMENT',
        actionUrl: `/dashboard/appointments/${appointmentId}`,
      });

      if (patient?.email && process.env.RESEND_API_KEY) {
        const appUrl = resolveRequestAppUrl(req);
        const reportUrl = `${appUrl}/dashboard/appointments/${appointmentId}`;
        const loginUrl = `${appUrl}/login?redirectTo=${encodeURIComponent(`/dashboard/appointments/${appointmentId}`)}`;
        const dateLabel = appointment.date ? formatAppointmentDateTime(appointment.date) : 'Recent consultation';
        const rxCountText =
          validPrescriptions.length > 0
            ? `${validPrescriptions.length} medication${validPrescriptions.length === 1 ? '' : 's'} prescribed`
            : 'No medications prescribed';
        const safeNotesPreview = trimmedNotes
          ? escapeHtml(trimmedNotes.length > 260 ? `${trimmedNotes.slice(0, 260)}...` : trimmedNotes)
          : '';
        const year = new Date().getFullYear();

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Medlud Consultation Report Is Ready</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <tr>
            <td style="background-color: #1B8E5A; padding: 24px 28px;">
              <span style="color: #ffffff; font-size: 22px; font-weight: 700;">Medlud</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 28px; line-height: 1.6; font-size: 15px; color: #334155;">
              <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">Your Consultation Report Is Ready</h1>
              <p style="margin: 0 0 16px;">Hello ${escapeHtml(patientFirstName)},</p>
              <p style="margin: 0 0 20px;"><strong>${escapeHtml(doctorDisplayName)}</strong> has completed your consultation report and saved it securely to your Medlud account.</p>

              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 0 0 20px; font-size: 14px;">
                <p style="margin: 4px 0;"><strong>Provider:</strong> ${escapeHtml(doctorDisplayName)}</p>
                <p style="margin: 4px 0;"><strong>Consultation Date:</strong> ${escapeHtml(dateLabel)}</p>
                <p style="margin: 4px 0;"><strong>Prescriptions:</strong> ${escapeHtml(rxCountText)}</p>
                ${
                  safeNotesPreview
                    ? `<p style="margin: 10px 0 0; padding-top: 10px; border-top: 1px solid #e2e8f0;"><strong>Summary Note:</strong><br/>${safeNotesPreview}</p>`
                    : ''
                }
              </div>

              <h2 style="margin: 0 0 10px; font-size: 15px; font-weight: 700; color: #0f172a;">How to access your report &amp; prescriptions:</h2>
              <ol style="margin: 0 0 24px; padding-left: 20px; font-size: 14px; color: #334155;">
                <li style="margin-bottom: 6px;">Click the button below or sign in at <a href="${escapeHtml(loginUrl)}" style="color: #1B8E5A;">${escapeHtml(appUrl)}/login</a>.</li>
                <li style="margin-bottom: 6px;">Open your <strong>Dashboard</strong> and go to <strong>My Consultations</strong> (or <strong>Recent Consultations</strong>).</li>
                <li style="margin-bottom: 6px;">Click <strong>View Summary / View Details</strong> on this consultation.</li>
                <li>Read your doctor&apos;s clinical notes, diagnosis, AI call overview, and download/print any prescribed medications.</li>
              </ol>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
                <tr>
                  <td align="center" bgcolor="#1B8E5A" style="border-radius: 8px;">
                    <a href="${escapeHtml(reportUrl)}" target="_blank" style="display: inline-block; padding: 14px 28px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                      View My Consultation Report
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0; font-size: 12px; color: #64748b; word-break: break-all;">
                Direct link: <a href="${escapeHtml(reportUrl)}" style="color: #1B8E5A;">${escapeHtml(reportUrl)}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 28px; font-size: 12px; color: #64748b; text-align: center;">
              &copy; ${year} Medlud. All rights reserved.<br />
              Need help? Contact support@medlud.com.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const text = `Hello ${patientFirstName},

${doctorDisplayName} has completed your consultation report and saved it securely to your Medlud account.

Provider: ${doctorDisplayName}
Consultation Date: ${dateLabel}
Prescriptions: ${rxCountText}
${trimmedNotes ? `\nSummary Note:\n${trimmedNotes.slice(0, 260)}\n` : ''}
How to access your report and prescriptions:
1. Sign in to your Medlud account at ${loginUrl}
2. Go to Dashboard -> My Consultations (or Recent Consultations).
3. Click View Summary / View Details on this consultation.
4. Read your doctor's clinical notes, diagnosis, and download/print any prescribed medications.

Direct link: ${reportUrl}

--
Medlud
support@medlud.com`;

        const { error: sendErr } = await resend.emails.send({
          from: getFromAddress(),
          to: patient.email,
          subject: `Your Consultation Report Is Ready — ${doctorDisplayName}`,
          html,
          text,
          headers: {
            'X-Entity-Ref-ID': crypto.randomUUID(),
          },
        });

        if (sendErr) {
          console.error('[save-report] Failed to send report email:', sendErr);
        } else {
          emailSent = true;
        }
      }
    }

    return NextResponse.json({
      success: true,
      completed: Boolean(completeAndNotify),
      emailSent,
      prescriptions: savedPrescriptions,
    });
  } catch (err: any) {
    console.error('[save-report] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
