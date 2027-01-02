import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { resend } from '@/lib/resend';
import { resolveRequestAppUrl } from '@/lib/paystack-verify';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import { createUserNotificationAdmin } from '@/lib/user-notifications';

const CLINICAL_ROLES = new Set([
  'doctor',
  'nurse',
  'midwife',
  'admin',
  'mental-health',
  'nurse-assistant',
]);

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
    const { id, newDate, note = '' } = body || {};
    if (!id || !newDate) {
      return NextResponse.json({ error: 'Session id and newDate are required' }, { status: 400 });
    }

    // Parse datetime-local in WAT (+01:00) if no timezone offset is included
    const rawNewDate = String(newDate).trim();
    const normalizedInput =
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(rawNewDate)
        ? `${rawNewDate.length === 16 ? `${rawNewDate}:00` : rawNewDate}+01:00`
        : rawNewDate;
    const parsedNew = new Date(normalizedInput);
    if (Number.isNaN(parsedNew.getTime())) {
      return NextResponse.json({ error: 'Invalid date/time selected' }, { status: 400 });
    }
    if (parsedNew.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'Please select a future date and time' }, { status: 400 });
    }

    const [{ data: appointment, error: aptErr }, { data: callerProfile }] = await Promise.all([
      (supabaseAdmin as any)
        .from('appointments')
        .select('*')
        .eq('id', id)
        .maybeSingle(),
      (supabaseAdmin as any)
        .from('profiles')
        .select('role, full_name')
        .eq('id', currentUserId)
        .maybeSingle(),
    ]);

    if (aptErr || !appointment) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    const viewerRole = callerProfile?.role || auth.role || 'patient';
    const isAdmin = viewerRole === 'admin';
    const isAssigned = Boolean(appointment.doctor_id && appointment.doctor_id === currentUserId);
    const isPoolStaff = Boolean(!appointment.doctor_id && CLINICAL_ROLES.has(viewerRole));

    if (!isAssigned && !isAdmin && !isPoolStaff) {
      return NextResponse.json(
        { error: 'Only the assigned provider can reschedule this session.' },
        { status: 403 }
      );
    }

    const oldDateLabel = appointment.date
      ? formatAppointmentDateTime(appointment.date, { includeWeekday: true, includeTimezone: true })
      : 'Previous schedule';
    const newIso = parsedNew.toISOString();
    const newDateLabel = formatAppointmentDateTime(newIso, { includeWeekday: true, includeTimezone: true });
    const cleanNote = String(note || '').trim();
    const nowIso = new Date().toISOString();

    const { data: updatedAppointment, error: updErr } = await (supabaseAdmin as any)
      .from('appointments')
      .update({
        date: newIso,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select()
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    // Best-effort audit log
    try {
      await (supabaseAdmin as any)
        .from('appointment_history')
        .insert({
          appointment_id: id,
          changed_by: currentUserId,
          old_status: appointment.status,
          new_status: appointment.status,
          change_note: `Rescheduled from ${oldDateLabel} to ${newDateLabel}${cleanNote ? ` — Note: ${cleanNote}` : ''}`,
        });
    } catch {
      // non-blocking
    }

    // Notify patient in-app + email
    let emailSent = false;
    if (appointment.user_id) {
      const [{ data: patient }, { data: doctor }] = await Promise.all([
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

      const rawDocName = doctor?.full_name || callerProfile?.full_name || 'Your Healthcare Provider';
      const docRole = doctor?.role || viewerRole;
      const doctorDisplayName =
        docRole === 'doctor' && !/^dr\.?\s/i.test(rawDocName) ? `Dr. ${rawDocName}` : rawDocName;
      const patientFirstName = (patient?.full_name || 'there').split(/\s+/)[0];

      await createUserNotificationAdmin({
        userId: appointment.user_id,
        title: 'Consultation Rescheduled',
        message: `${doctorDisplayName} rescheduled your consultation to ${newDateLabel}.${
          cleanNote ? ` Note: ${cleanNote}` : ''
        }`,
        type: 'APPOINTMENT',
        actionUrl: `/dashboard/telemedicine/session/${id}`,
      });

      if (patient?.email && process.env.RESEND_API_KEY) {
        const appUrl = resolveRequestAppUrl(req);
        const sessionUrl = `${appUrl}/dashboard/telemedicine/session/${id}`;
        const year = new Date().getFullYear();

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Consultation Rescheduled</title>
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
              <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">Consultation Rescheduled</h1>
              <p style="margin: 0 0 16px;">Hello ${escapeHtml(patientFirstName)},</p>
              <p style="margin: 0 0 20px;"><strong>${escapeHtml(doctorDisplayName)}</strong> has updated the schedule for your upcoming Medlud consultation.</p>

              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 0 0 20px; font-size: 14px;">
                <p style="margin: 4px 0;"><strong>Previous Time:</strong> ${escapeHtml(oldDateLabel)}</p>
                <p style="margin: 4px 0; color: #1B8E5A;"><strong>New Time:</strong> ${escapeHtml(newDateLabel)}</p>
                ${
                  cleanNote
                    ? `<p style="margin: 10px 0 0; padding-top: 10px; border-top: 1px solid #e2e8f0;"><strong>Doctor&apos;s Note:</strong><br/>${escapeHtml(cleanNote)}</p>`
                    : ''
                }
              </div>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
                <tr>
                  <td align="center" bgcolor="#1B8E5A" style="border-radius: 8px;">
                    <a href="${escapeHtml(sessionUrl)}" target="_blank" style="display: inline-block; padding: 14px 28px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                      View Updated Session
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0; font-size: 12px; color: #64748b; word-break: break-all;">
                Direct link: <a href="${escapeHtml(sessionUrl)}" style="color: #1B8E5A;">${escapeHtml(sessionUrl)}</a>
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

${doctorDisplayName} has rescheduled your Medlud consultation.

Previous Time: ${oldDateLabel}
New Time: ${newDateLabel}
${cleanNote ? `\nDoctor's Note:\n${cleanNote}\n` : ''}
View your updated session: ${sessionUrl}

--
Medlud
support@medlud.com`;

        const { error: sendErr } = await resend.emails.send({
          from: getFromAddress(),
          to: patient.email,
          subject: `Consultation Rescheduled — ${newDateLabel}`,
          html,
          text,
          headers: {
            'X-Entity-Ref-ID': crypto.randomUUID(),
          },
        });
        if (!sendErr) emailSent = true;
      }
    }

    return NextResponse.json({
      success: true,
      appointment: updatedAppointment,
      emailSent,
    });
  } catch (err: any) {
    console.error('[consultations/reschedule] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
