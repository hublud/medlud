import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { resend } from '@/lib/resend';
import { resolveRequestAppUrl } from '@/lib/paystack-verify';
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

const REQUEST_TYPE_LABELS: Record<string, string> = {
  lab: 'Lab Request',
  imaging: 'Imaging / Scan Request',
  hospital: 'Hospital / Specialist Referral',
  pharmacy: 'Pharmacy Request',
};

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const currentUserId = auth.user.id;

    const body = await req.json();
    const { referralId, appointmentId } = body || {};
    if (!referralId) {
      return NextResponse.json({ error: 'referralId is required' }, { status: 400 });
    }

    const { data: referral, error: refErr } = await (supabaseAdmin as any)
      .from('referral_requests')
      .select('*, facility:facilities(name)')
      .eq('id', referralId)
      .maybeSingle();

    if (refErr || !referral) {
      return NextResponse.json({ error: 'Referral request not found' }, { status: 404 });
    }

    const { data: callerProfile } = await (supabaseAdmin as any)
      .from('profiles')
      .select('role, full_name')
      .eq('id', currentUserId)
      .maybeSingle();

    const callerRole = callerProfile?.role || auth.role || 'patient';
    const isAdmin = callerRole === 'admin';
    const isClinicalStaff = ['doctor', 'nurse', 'midwife', 'mental-health', 'nurse-assistant'].includes(callerRole);
    if (referral.doctor_id !== currentUserId && !isAdmin && !isClinicalStaff) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [{ data: patient }, { data: doctor }] = await Promise.all([
      (supabaseAdmin as any)
        .from('profiles')
        .select('email, full_name')
        .eq('id', referral.patient_id)
        .maybeSingle(),
      (supabaseAdmin as any)
        .from('profiles')
        .select('full_name, role')
        .eq('id', referral.doctor_id || currentUserId)
        .maybeSingle(),
    ]);

    if (!patient?.email || !process.env.RESEND_API_KEY) {
      return NextResponse.json({ success: true, emailSent: false });
    }

    const requestTypeKey = String(referral.request_type || 'lab').toLowerCase();
    const requestTypeLabel = REQUEST_TYPE_LABELS[requestTypeKey] || `${requestTypeKey.toUpperCase()} Care Request`;
    const rawDocName = doctor?.full_name || callerProfile?.full_name || 'Your Healthcare Provider';
    const docRole = doctor?.role || callerRole;
    const doctorDisplayName =
      docRole === 'doctor' && !/^dr\.?\s/i.test(rawDocName) ? `Dr. ${rawDocName}` : rawDocName;
    const patientFirstName = (patient.full_name || 'there').split(/\s+/)[0];
    const centerName = referral.is_external
      ? referral.external_facility_name || 'Any Accredited External Center'
      : referral.facility?.name || 'Partnered Medical Center';
    const notesText = String(referral.clinical_notes || '').trim() || 'No additional clinical notes provided.';

    const targetAptId = appointmentId || referral.appointment_id;
    const appUrl = resolveRequestAppUrl(req);
    const targetPath = targetAptId ? `/dashboard/appointments/${targetAptId}` : '/dashboard/patient';

    if (referral.patient_id) {
      await createUserNotificationAdmin({
        userId: referral.patient_id,
        title: `New ${requestTypeLabel}`,
        message: `${doctorDisplayName} issued a ${requestTypeLabel.toLowerCase()} (${centerName}).${
          referral.clinical_notes ? ` Notes: ${String(referral.clinical_notes).slice(0, 120)}` : ''
        }`,
        type: 'REFERRAL',
        actionUrl: targetPath,
      });
    }

    const actionUrl = `${appUrl}${targetPath}`;
    const loginUrl = `${appUrl}/login?redirectTo=${encodeURIComponent(targetPath)}`;
    const year = new Date().getFullYear();

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Care Request — ${escapeHtml(requestTypeLabel)}</title>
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
              <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">New ${escapeHtml(requestTypeLabel)}</h1>
              <p style="margin: 0 0 16px;">Hello ${escapeHtml(patientFirstName)},</p>
              <p style="margin: 0 0 20px;"><strong>${escapeHtml(doctorDisplayName)}</strong> has issued a care request for you on Medlud.</p>

              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 0 0 20px; font-size: 14px;">
                <p style="margin: 4px 0;"><strong>Request Type:</strong> ${escapeHtml(requestTypeLabel)}</p>
                <p style="margin: 4px 0;"><strong>Recommended Center:</strong> ${escapeHtml(centerName)}</p>
                <p style="margin: 10px 0 0; padding-top: 10px; border-top: 1px solid #e2e8f0;">
                  <strong>Doctor&apos;s Clinical Notes:</strong><br/>
                  ${escapeHtml(notesText)}
                </p>
              </div>

              <h2 style="margin: 0 0 10px; font-size: 15px; font-weight: 700; color: #0f172a;">How to upload your results once completed:</h2>
              <ol style="margin: 0 0 24px; padding-left: 20px; font-size: 14px; color: #334155;">
                <li style="margin-bottom: 6px;">Sign in to your Medlud account at <a href="${escapeHtml(loginUrl)}" style="color: #1B8E5A;">${escapeHtml(appUrl)}/login</a> or click the button below.</li>
                <li style="margin-bottom: 6px;">Open your consultation and go to <strong>Active Referrals &amp; Tests</strong>.</li>
                <li>Click <strong>Upload Results</strong> to attach your lab/scan image or PDF so your doctor and Medlud AI can review it.</li>
              </ol>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
                <tr>
                  <td align="center" bgcolor="#1B8E5A" style="border-radius: 8px;">
                    <a href="${escapeHtml(actionUrl)}" target="_blank" style="display: inline-block; padding: 14px 28px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                      View Care Request &amp; Upload Result
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0; font-size: 12px; color: #64748b; word-break: break-all;">
                Direct link: <a href="${escapeHtml(actionUrl)}" style="color: #1B8E5A;">${escapeHtml(actionUrl)}</a>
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

${doctorDisplayName} has issued a care request for you on Medlud.

Request Type: ${requestTypeLabel}
Recommended Center: ${centerName}
Doctor's Clinical Notes:
${notesText}

How to upload your results once completed:
1. Sign in to your Medlud account at ${loginUrl}
2. Open your consultation and go to Active Referrals & Tests.
3. Click Upload Results to attach your lab/scan image or PDF so your doctor can review it.

Direct link: ${actionUrl}

--
Medlud
support@medlud.com`;

    const { error: sendErr } = await resend.emails.send({
      from: getFromAddress(),
      to: patient.email,
      subject: `New ${requestTypeLabel} — ${doctorDisplayName}`,
      html,
      text,
      headers: {
        'X-Entity-Ref-ID': crypto.randomUUID(),
      },
    });

    if (sendErr) {
      console.error('[referrals/notify] Failed to send email:', sendErr);
      return NextResponse.json({ success: true, emailSent: false });
    }

    return NextResponse.json({ success: true, emailSent: true });
  } catch (err: any) {
    console.error('[referrals/notify] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
