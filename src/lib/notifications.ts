import { supabaseAdmin } from './supabase';
import { resend } from './resend';
import { resolveAppointmentDurationMinutes } from './consultation-helpers';

export async function broadcastNewConsultation(consultationId: string) {
    try {
        // 1. Fetch consultation details
        const { data: consultation, error: consultError } = await supabaseAdmin
            .from('consultations')
            .select(`
                id, 
                consultation_type, 
                specialty_type,
                user:user_id (full_name)
            `)
            .eq('id', consultationId)
            .single();

        if (consultError || !consultation) {
            console.error('Error fetching consultation for broadcast:', consultError);
            return;
        }

        // 2. Fetch all doctors
        // Assuming doctors have role 'doctor' or 'specialist' in profiles table
        const { data: doctors, error: doctorsError } = await supabaseAdmin
            .from('profiles')
            .select('email, full_name')
            .in('role', ['doctor', 'specialist']);

        if (doctorsError || !doctors || doctors.length === 0) {
            console.warn('No doctors found to notify');
            return;
        }

        const doctorEmails = doctors.map(d => d.email).filter(Boolean) as string[];

        // 3. Send email via Resend
        const patientName = (consultation.user as any)?.full_name || 'A patient';
        const type = consultation.consultation_type === 'chat' ? 'Chat' : 
                     consultation.consultation_type === 'video' ? 'Video' : 'Voice';
        const specialty = consultation.specialty_type ? `(${consultation.specialty_type})` : '';

        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://medlud.com').replace(/\/$/, '');
        const claimUrl = `${appUrl}/dashboard/staff/appointments`;

        const { data, error } = await resend.emails.send({
            from: 'Medlud Notifications <notifications@medlud.com>',
            to: doctorEmails,
            subject: `New ${type} Consultation Request ${specialty}`,
            html: `
                <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                    <h2 style="color: #0d9488;">New Consultation Request</h2>
                    <p>Hello Doctor,</p>
                    <p>A new <strong>${type}</strong> consultation has been requested by <strong>${patientName}</strong>.</p>
                    ${consultation.specialty_type ? `<p><strong>Department:</strong> ${consultation.specialty_type}</p>` : ''}
                    
                    <div style="margin: 30px 0; text-align: center;">
                        <a href="${claimUrl}" style="background-color: #0d9488; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
                            View and Claim Case
                        </a>
                    </div>
                    
                    <p style="font-size: 0.875rem; color: #64748b;">
                        This case is currently available in the pool. The first doctor to claim it will be assigned the consultation.
                    </p>
                    <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                    <p style="font-size: 0.75rem; color: #94a3b8; text-align: center;">
                        &copy; 2026 Medlud. All rights reserved.
                    </p>
                </div>
            `
        });

        if (error) {
            console.error('Resend email error:', error);
        } else {
            console.log('Broadcast email sent successfully:', data?.id);
        }

    } catch (err) {
        console.error('Unexpected error in broadcastNewConsultation:', err);
    }
}
/**
 * Helper to send a standardized Medlud email
 */
async function sendMedludEmail({ to, subject, title, body, actionUrl, actionText }: {
    to: string | string[],
    subject: string,
    title: string,
    body: string,
    actionUrl?: string,
    actionText?: string
}) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://medlud.com';
    const finalActionUrl = actionUrl?.startsWith('http') ? actionUrl : `${appUrl}${actionUrl}`;

    return await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'Medlud Notifications <notifications@medlud.com>',
        to,
        subject,
        html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; color: #334155;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <h1 style="color: #0d9488; margin: 0;">Medlud</h1>
                </div>
                <h2 style="color: #1e293b; margin-top: 0;">${title}</h2>
                <div style="line-height: 1.6; font-size: 16px;">
                    ${body}
                </div>
                
                ${actionUrl ? `
                <div style="margin: 30px 0; text-align: center;">
                    <a href="${finalActionUrl}" style="background-color: #0d9488; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
                        ${actionText || 'View Details'}
                    </a>
                </div>
                ` : ''}
                
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 30px 0;" />
                <p style="font-size: 12px; color: #94a3b8; text-align: center;">
                    Medlud - Your Health, Our Priority.<br />
                    &copy; 2026 Medlud. All rights reserved.
                </p>
            </div>
        `
    });
}

/**
 * Notify patient that a doctor has accepted their case
 */
export async function notifyPatientOfClaimedCase(appointmentId: string) {
    try {
        const { data: apt, error: aptError } = await supabaseAdmin
            .from('appointments')
            .select('title, user_id, profiles!appointments_user_id_fkey(email, full_name), doctor:profiles!appointments_doctor_id_fkey(full_name)')
            .eq('id', appointmentId)
            .single();

        if (aptError || !apt || !(apt.profiles as any)?.email) return;

        const patientEmail = (apt.profiles as any).email;
        const doctorName = (apt.doctor as any)?.full_name || 'A doctor';

        await sendMedludEmail({
            to: patientEmail,
            subject: `Dr. ${doctorName} has accepted your case`,
            title: 'Your Consultation is Ready',
            body: `<p>Great news! <strong>Dr. ${doctorName}</strong> has accepted your consultation request for <strong>"${apt.title}"</strong>.</p>
                   <p>The doctor is currently reviewing your case details and will respond shortly.</p>`,
            actionUrl: `/dashboard/appointments/${appointmentId}`,
            actionText: 'Join Consultation'
        });
    } catch (err) {
        console.error('Error in notifyPatientOfClaimedCase:', err);
    }
}

/**
 * Notify recipient of a new message
 */
export async function notifyNewResponse(appointmentId: string, senderRole: 'USER' | 'DOCTOR', messageContent: string) {
    try {
        const { data: apt, error: aptError } = await supabaseAdmin
            .from('appointments')
            .select(`
                title, 
                user_id, 
                doctor_id,
                patient:profiles!appointments_user_id_fkey(email, full_name),
                doctor:profiles!appointments_doctor_id_fkey(email, full_name)
            `)
            .eq('id', appointmentId)
            .single();

        if (aptError || !apt) return;

        const isPatientRecipient = senderRole === 'DOCTOR';
        const recipient = isPatientRecipient ? (apt.patient as any) : (apt.doctor as any);
        const senderName = isPatientRecipient ? ((apt.doctor as any)?.full_name || 'The Doctor') : ((apt.patient as any)?.full_name || 'The Patient');
        
        if (!recipient?.email) return;

        await sendMedludEmail({
            to: recipient.email,
            subject: `New message from ${senderName}`,
            title: 'New Consultation Message',
            body: `<p>You have a new message regarding <strong>"${apt.title}"</strong>:</p>
                   <blockquote style="background: #f8fafc; padding: 15px; border-left: 4px solid #0d9488; font-style: italic; margin: 20px 0;">
                     "${messageContent.length > 100 ? messageContent.substring(0, 100) + '...' : messageContent}"
                   </blockquote>`,
            actionUrl: isPatientRecipient ? `/dashboard/appointments/${appointmentId}` : `/dashboard/staff/appointments/${appointmentId}`,
            actionText: 'Reply Now'
        });
    } catch (err) {
        console.error('Error in notifyNewResponse:', err);
    }
}

/**
 * Send an SLA reminder email
 */
export async function notifySLAReminder(appointmentId: string, targetRole: 'USER' | 'DOCTOR') {
    try {
        const { data: apt, error: aptError } = await supabaseAdmin
            .from('appointments')
            .select(`
                title, 
                patient:profiles!appointments_user_id_fkey(email, full_name),
                doctor:profiles!appointments_doctor_id_fkey(email, full_name)
            `)
            .eq('id', appointmentId)
            .single();

        if (aptError || !apt) return;

        const recipient = targetRole === 'USER' ? (apt.patient as any) : (apt.doctor as any);
        if (!recipient?.email) return;

        await sendMedludEmail({
            to: recipient.email,
            subject: `URGENT: Response Needed for "${apt.title}"`,
            title: 'Action Required',
            body: `<p>Hello ${recipient.full_name},</p>
                   <p>This is a reminder that there is an unresponded message in your consultation <strong>"${apt.title}"</strong>.</p>
                   <p>It has been over 30 minutes since the last message. Please reply to ensure the consultation proceeds efficiently.</p>`,
            actionUrl: targetRole === 'USER' ? `/dashboard/appointments/${appointmentId}` : `/dashboard/staff/appointments/${appointmentId}`,
            actionText: 'Go to Chat'
        });
    } catch (err) {
        console.error('Error in notifySLAReminder:', err);
    }
}

/**
 * Send onboarding email to a newly enrolled facility
 */
export async function sendPartnerOnboardingEmail({ to, facilityName, loginEmail, tempPassword, setupUrl }: {
    to: string,
    facilityName: string,
    loginEmail: string,
    tempPassword?: string,
    setupUrl: string
}) {
    const title = `Welcome to Medlud, ${facilityName}!`;
    const subject = `Set Up Your Medlud Partner Account - ${facilityName}`;

    let credentialsSection = '';
    if (tempPassword) {
        credentialsSection = `
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0;">
                <h3 style="color: #0f172a; margin-top: 0; margin-bottom: 12px; font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">Your Login Credentials</h3>
                <p style="margin: 4px 0; font-size: 15px;"><strong>Email Address:</strong> <code style="background-color: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-family: monospace;">${loginEmail}</code></p>
                <p style="margin: 4px 0; font-size: 15px;"><strong>Temporary Password:</strong> <code style="background-color: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-family: monospace;">${tempPassword}</code></p>
                <p style="margin-top: 12px; margin-bottom: 0; font-size: 12px; color: #64748b; font-style: italic;">Note: For security, please change your password under your settings profile after your first log in.</p>
            </div>
        `;
    } else {
        credentialsSection = `
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0;">
                <p style="margin: 0; font-size: 15px;">Your account is already configured. You can use your existing Medlud credentials to log in.</p>
            </div>
        `;
    }

    const body = `
        <p style="font-size: 16px; line-height: 1.6; color: #334155;">Hello Administrator,</p>
        <p style="font-size: 16px; line-height: 1.6; color: #334155;">Your facility, <strong>${facilityName}</strong>, is now enrolled in the Medlud Clinical Network! We are thrilled to partner with you to deliver seamless digital healthcare experiences.</p>
        
        ${credentialsSection}

        <h3 style="color: #0f172a; font-size: 16px; margin-top: 30px; margin-bottom: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">How the Medlud Network Works</h3>
        
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
            <tr>
                <td style="width: 40px; vertical-align: top; padding-top: 4px;">
                    <span style="display: inline-block; width: 28px; height: 28px; line-height: 28px; background-color: #e6f4f1; color: #0d9488; font-weight: bold; border-radius: 50%; text-align: center; font-size: 14px;">1</span>
                </td>
                <td style="padding-bottom: 16px;">
                    <strong style="color: #0f172a; font-size: 15px; display: block; margin-bottom: 4px;">Doctors Refer Patients</strong>
                    <span style="color: #64748b; font-size: 14px; line-height: 1.5;">Physicians across our telemedicine platform refer patients to your facility for diagnostic scans, lab panels, pharmacy prescriptions, or clinic consultations.</span>
                </td>
            </tr>
            <tr>
                <td style="width: 40px; vertical-align: top; padding-top: 4px;">
                    <span style="display: inline-block; width: 28px; height: 28px; line-height: 28px; background-color: #e6f4f1; color: #0d9488; font-weight: bold; border-radius: 50%; text-align: center; font-size: 14px;">2</span>
                </td>
                <td style="padding-bottom: 16px;">
                    <strong style="color: #0f172a; font-size: 15px; display: block; margin-bottom: 4px;">Access Your Partner Portal</strong>
                    <span style="color: #64748b; font-size: 14px; line-height: 1.5;">Log in using your partner dashboard credentials to see pending referrals, match patient medical records, and track incoming clinical orders in real-time.</span>
                </td>
            </tr>
            <tr>
                <td style="width: 40px; vertical-align: top; padding-top: 4px;">
                    <span style="display: inline-block; width: 28px; height: 28px; line-height: 28px; background-color: #e6f4f1; color: #0d9488; font-weight: bold; border-radius: 50%; text-align: center; font-size: 14px;">3</span>
                </td>
                <td style="padding-bottom: 16px;">
                    <strong style="color: #0f172a; font-size: 15px; display: block; margin-bottom: 4px;">Upload Diagnostic Reports & Findings</strong>
                    <span style="color: #64748b; font-size: 14px; line-height: 1.5;">Drag and drop laboratory test results, ultrasound/x-ray scans, or pharmacy receipts directly into the patient's referral details block.</span>
                </td>
            </tr>
            <tr>
                <td style="width: 40px; vertical-align: top; padding-top: 4px;">
                    <span style="display: inline-block; width: 28px; height: 28px; line-height: 28px; background-color: #e6f4f1; color: #0d9488; font-weight: bold; border-radius: 50%; text-align: center; font-size: 14px;">4</span>
                </td>
                <td style="padding-bottom: 0;">
                    <strong style="color: #0f172a; font-size: 15px; display: block; margin-bottom: 4px;">Instant Sync with Consulting Doctor</strong>
                    <span style="color: #64748b; font-size: 14px; line-height: 1.5;">Once you submit findings, the data instantly updates the doctor's active chart, enabling faster follow-ups and optimal patient care.</span>
                </td>
            </tr>
        </table>

        <p style="font-size: 14px; line-height: 1.6; color: #64748b; margin-top: 24px;">Please click the button below to sign in and set up your partner account.</p>
    `;

    return await sendMedludEmail({
        to,
        subject,
        title,
        body,
        actionUrl: setupUrl,
        actionText: 'Sign In & Set Up Account'
    });
}

/**
 * Helper to build a one-click Google Calendar event link
 */
function buildGoogleCalendarUrl({
    title,
    details,
    startIso,
    durationMinutes,
}: {
    title: string;
    details: string;
    startIso?: string | null;
    durationMinutes: number;
}): string | null {
    if (!startIso) return null;
    const start = new Date(startIso);
    if (Number.isNaN(start.getTime())) return null;
    const end = new Date(start.getTime() + Math.max(5, durationMinutes) * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: title,
        dates: `${fmt(start)}/${fmt(end)}`,
        details,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Notify BOTH patient and doctor when a booked appointment's payment is confirmed.
 * Includes doctor/patient names, date & time (WAT), duration, direct workspace/session links, and Google Calendar link.
 */
export async function notifyAppointmentConfirmed(
    appointmentId: string,
    durationMinutes = 20,
    options?: { skipPatientEmail?: boolean }
) {
    try {
        const { data: apt, error: aptError } = await (supabaseAdmin as any)
            .from('appointments')
            .select('id, title, type, date, symptoms, agreed_price_ngn, provider_earnings_ngn, duration, service_id, user_id, doctor_id')
            .eq('id', appointmentId)
            .maybeSingle();

        if (aptError || !apt) {
            console.error('Error fetching appointment for confirmation emails:', aptError);
            return;
        }

        const [{ data: patient }, { data: doctor }] = await Promise.all([
            supabaseAdmin
                .from('profiles')
                .select('email, full_name, med_id')
                .eq('id', apt.user_id)
                .maybeSingle(),
            supabaseAdmin
                .from('profiles')
                .select('email, full_name, role')
                .eq('id', apt.doctor_id)
                .maybeSingle(),
        ]);

        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://medlud.com').replace(/\/$/, '');
        const patientName = (patient as any)?.full_name || 'Patient';
        const patientEmail = (patient as any)?.email;
        const patientMedId = (patient as any)?.med_id;
        const rawDocName = (doctor as any)?.full_name || 'Your Provider';
        const doctorRole = (doctor as any)?.role || 'doctor';
        const doctorDisplayName =
            doctorRole === 'doctor' && !/^dr\.?\s/i.test(rawDocName) ? `Dr. ${rawDocName}` : rawDocName;
        const doctorEmail = (doctor as any)?.email;

        const effectiveDuration = resolveAppointmentDurationMinutes(apt, undefined, durationMinutes || 20);
        const typeLabel =
            (apt.type || '').toLowerCase() === 'video'
                ? 'Video Consultation'
                : (apt.type || '').toLowerCase() === 'audio'
                ? 'Voice Consultation'
                : 'Chat Consultation';

        let dateFormatted = 'To be confirmed';
        if (apt.date) {
            try {
                dateFormatted = new Date(apt.date).toLocaleString('en-NG', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Africa/Lagos',
                }) + ' (WAT)';
            } catch {
                dateFormatted = new Date(apt.date).toUTCString();
            }
        }

        const patientCaseUrl = `${appUrl}/dashboard/appointments/${appointmentId}`;
        const doctorCaseUrl = `${appUrl}/dashboard/staff/appointments/${appointmentId}`;
        const sessionUrl = `${appUrl}/dashboard/telemedicine/session/${appointmentId}`;
        const calendarUrl = buildGoogleCalendarUrl({
            title: `Medlud ${typeLabel}: ${doctorDisplayName} & ${patientName}`,
            details: `Join your Medlud session here: ${sessionUrl}`,
            startIso: apt.date,
            durationMinutes: effectiveDuration,
        });

        const calendarBtn = calendarUrl
            ? `<p style="text-align: center; margin-top: 12px;"><a href="${calendarUrl}" style="color: #0d9488; font-size: 13px; text-decoration: underline;">+ Add to Google Calendar</a></p>`
            : '';

        const jobs: Promise<any>[] = [];

        if (patientEmail && !options?.skipPatientEmail) {
            jobs.push(
                sendMedludEmail({
                    to: patientEmail,
                    subject: `Booking Confirmed: ${typeLabel} with ${doctorDisplayName}`,
                    title: 'Your Appointment is Confirmed!',
                    body: `
                        <p>Hello <strong>${patientName}</strong>,</p>
                        <p>Your payment has been verified and your consultation with <strong>${doctorDisplayName}</strong> is confirmed.</p>
                        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin: 20px 0;">
                            <p style="margin: 6px 0;"><strong>Provider:</strong> ${doctorDisplayName}</p>
                            <p style="margin: 6px 0;"><strong>Consultation Type:</strong> ${typeLabel}</p>
                            <p style="margin: 6px 0;"><strong>Date &amp; Time:</strong> ${dateFormatted}</p>
                            <p style="margin: 6px 0;"><strong>Duration:</strong> ${effectiveDuration} minutes</p>
                            ${apt.agreed_price_ngn ? `<p style="margin: 6px 0;"><strong>Amount Paid:</strong> ₦${Number(apt.agreed_price_ngn).toLocaleString()}</p>` : ''}
                        </div>
                        <p style="font-size: 14px; color: #475569;">
                            You can message ${doctorDisplayName} ahead of your appointment, upload test results, or join the live session directly:
                        </p>
                        <p style="text-align: center; margin-top: 16px;">
                            <a href="${sessionUrl}" style="color: #0d9488; font-weight: bold; text-decoration: underline;">Direct Link to Join Live Session</a>
                        </p>
                        ${calendarBtn}
                    `,
                    actionUrl: patientCaseUrl,
                    actionText: 'Open Appointment & Message Doctor',
                })
            );
        }

        if (doctorEmail) {
            jobs.push(
                sendMedludEmail({
                    to: doctorEmail,
                    subject: `New Paid Appointment: ${patientName} (${typeLabel})`,
                    title: 'New Confirmed Consultation Booked',
                    body: `
                        <p>Hello <strong>${doctorDisplayName}</strong>,</p>
                        <p>A new patient appointment has been booked and <strong>paid</strong> on your Medlud practice.</p>
                        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin: 20px 0;">
                            <p style="margin: 6px 0;"><strong>Patient:</strong> ${patientName}${patientMedId ? ` (${patientMedId})` : ''}</p>
                            <p style="margin: 6px 0;"><strong>Consultation Type:</strong> ${typeLabel}</p>
                            <p style="margin: 6px 0;"><strong>Date &amp; Time:</strong> ${dateFormatted}</p>
                            <p style="margin: 6px 0;"><strong>Session Duration:</strong> ${effectiveDuration} minutes</p>
                            ${apt.provider_earnings_ngn ? `<p style="margin: 6px 0;"><strong>Estimated Net Earnings:</strong> ₦${Number(apt.provider_earnings_ngn).toLocaleString()}</p>` : ''}
                            ${apt.symptoms ? `<p style="margin: 10px 0 0; padding-top: 10px; border-top: 1px solid #e2e8f0;"><strong>Reason / Symptoms:</strong><br/>${apt.symptoms}</p>` : ''}
                        </div>
                        <p style="font-size: 14px; color: #475569;">
                            Use the appointment workspace below to message the patient, review any uploaded records, or launch the live timed session.
                        </p>
                        <p style="text-align: center; margin-top: 16px;">
                            <a href="${sessionUrl}" style="color: #0d9488; font-weight: bold; text-decoration: underline;">Direct Link to Join Live Session</a>
                        </p>
                        ${calendarBtn}
                    `,
                    actionUrl: doctorCaseUrl,
                    actionText: 'Open Case & Message Patient',
                })
            );
        }

        if (jobs.length > 0) {
            const results = await Promise.allSettled(jobs);
            results.forEach((r, idx) => {
                if (r.status === 'rejected') {
                    console.error(`Failed to send confirmation email #${idx + 1}:`, r.reason);
                }
            });
        }
    } catch (err) {
        console.error('Error in notifyAppointmentConfirmed:', err);
    }
}

/**
 * Send a 10–15 minute pre-consultation reminder email to BOTH patient and doctor/nurse.
 */
export async function notifyUpcomingAppointmentReminder(appointmentId: string) {
    try {
        const { data: apt, error: aptError } = await (supabaseAdmin as any)
            .from('appointments')
            .select('id, type, date, duration, service_id, user_id, doctor_id')
            .eq('id', appointmentId)
            .maybeSingle();

        if (aptError || !apt) return;

        const [{ data: patient }, { data: doctor }] = await Promise.all([
            supabaseAdmin.from('profiles').select('email, full_name').eq('id', apt.user_id).maybeSingle(),
            supabaseAdmin.from('profiles').select('email, full_name, role').eq('id', apt.doctor_id).maybeSingle(),
        ]);

        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://medlud.com').replace(/\/$/, '');
        const sessionUrl = `${appUrl}/dashboard/telemedicine/session/${appointmentId}`;
        const patientName = (patient as any)?.full_name || 'Patient';
        const rawDocName = (doctor as any)?.full_name || 'Your Provider';
        const docRole = (doctor as any)?.role || 'doctor';
        const doctorDisplayName =
            docRole === 'doctor' && !/^dr\.?\s/i.test(rawDocName)
                ? `Dr. ${rawDocName}`
                : rawDocName;

        const rawType = (apt.type || 'video').toLowerCase();
        const typeLabel =
            rawType === 'video'
                ? 'Video Consultation'
                : rawType === 'audio' || rawType === 'voice'
                ? 'Voice Consultation'
                : 'Chat Consultation';
        let serviceDurations: Record<string, number> | undefined;
        if (apt.service_id) {
            const { data: svc } = await (supabaseAdmin as any)
                .from('provider_services')
                .select('id, duration_minutes')
                .eq('id', apt.service_id)
                .maybeSingle();
            if (svc?.id && Number(svc.duration_minutes) > 0) {
                serviceDurations = { [svc.id]: Number(svc.duration_minutes) };
            }
        }
        const durationMinutes = resolveAppointmentDurationMinutes(apt, serviceDurations, 20);

        let dateFormatted = 'Today';
        let timeFormatted = 'shortly';
        let minsUntilLabel = 'in ~15 minutes';
        if (apt.date) {
            const aptDate = new Date(apt.date);
            if (!Number.isNaN(aptDate.getTime())) {
                const diffMins = Math.max(1, Math.round((aptDate.getTime() - Date.now()) / 60000));
                const diffHours = Math.round(diffMins / 60);
                minsUntilLabel = diffMins >= 60
                    ? `in about ${diffHours} hour${diffHours === 1 ? '' : 's'}`
                    : `in ${diffMins} minute${diffMins === 1 ? '' : 's'}`;
                try {
                    dateFormatted = aptDate.toLocaleDateString('en-NG', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        timeZone: 'Africa/Lagos',
                    });
                    timeFormatted =
                        aptDate.toLocaleTimeString('en-NG', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Africa/Lagos',
                        }) + ' (WAT)';
                } catch {
                    dateFormatted = aptDate.toDateString();
                    timeFormatted = aptDate.toTimeString().slice(0, 5);
                }
            }
        }

        const detailsBox = `
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0;">
                <p style="margin: 6px 0;"><strong>Consultation Type:</strong> ${typeLabel}</p>
                <p style="margin: 6px 0;"><strong>Appointment Date:</strong> ${dateFormatted}</p>
                <p style="margin: 6px 0;"><strong>Appointment Time:</strong> ${timeFormatted}</p>
                <p style="margin: 6px 0;"><strong>Session Duration:</strong> ${durationMinutes} minutes</p>
            </div>
        `;

        const jobs: Promise<any>[] = [];

        if ((patient as any)?.email) {
            jobs.push(
                sendMedludEmail({
                    to: (patient as any).email,
                    subject: `Reminder: Your consultation with ${doctorDisplayName} starts ${minsUntilLabel}`,
                    title: `Your Consultation Starts ${minsUntilLabel}`,
                    body: `<p>Hello <strong>${patientName}</strong>,</p>
                           <p>This is a friendly reminder that your consultation with <strong>${doctorDisplayName}</strong> begins <strong>${minsUntilLabel}</strong>.</p>
                           ${detailsBox}
                           <p>Your doctor/nurse will start the session at the scheduled time. Click below to wait in the session room and join as soon as it starts.</p>`,
                    actionUrl: sessionUrl,
                    actionText: 'Join Live Session',
                })
            );
        }

        if ((doctor as any)?.email) {
            jobs.push(
                sendMedludEmail({
                    to: (doctor as any).email,
                    subject: `Reminder: Consultation with ${patientName} starts ${minsUntilLabel}`,
                    title: `Upcoming Consultation ${minsUntilLabel}`,
                    body: `<p>Hello <strong>${doctorDisplayName}</strong>,</p>
                           <p>Your paid consultation with <strong>${patientName}</strong> begins <strong>${minsUntilLabel}</strong>.</p>
                           ${detailsBox}
                           <p>Click below to open the session room and click <strong>Start Session</strong> when you are ready for the patient to join.</p>`,
                    actionUrl: sessionUrl,
                    actionText: 'Start Session',
                })
            );
        }

        if (jobs.length > 0) {
            await Promise.allSettled(jobs);
        }
    } catch (err) {
        console.error('Error in notifyUpcomingAppointmentReminder:', err);
    }
}

/**
 * Send an email notification to a patient when a telemedicine call/chat is scheduled/escalated
 */
export async function notifyPatientOfScheduledCall({
    appointmentId,
    patientEmail,
    patientName,
    doctorName,
    callType,
    scheduledDate,
    duration
}: {
    appointmentId: string;
    patientEmail: string;
    patientName: string;
    doctorName: string;
    callType: 'voice' | 'video' | 'chat';
    scheduledDate: string;
    duration: string;
}) {
    try {
        const typeLabel = callType === 'chat' ? 'Telemedicine Chat Session' :
                          callType === 'video' ? 'Telemedicine Video Consultation' : 'Telemedicine Voice Consultation';
        
        let dateFormatted = scheduledDate;
        try {
            dateFormatted = new Date(scheduledDate).toLocaleString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch (e) {
            console.error('Error formatting date:', e);
        }

        await sendMedludEmail({
            to: patientEmail,
            subject: `Medlud Telemedicine Scheduled: ${typeLabel}`,
            title: `Your Telemedicine Consultation is Scheduled`,
            body: `
                <p>Hello <strong>${patientName}</strong>,</p>
                <p><strong>Dr. ${doctorName}</strong> has escalated/scheduled a <strong>${typeLabel}</strong> for your ongoing clinical care.</p>
                
                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0; color: #334155;">
                    <p style="margin: 4px 0; font-size: 15px;"><strong>Consultation Channel:</strong> ${typeLabel}</p>
                    <p style="margin: 4px 0; font-size: 15px;"><strong>Scheduled Time:</strong> ${dateFormatted}</p>
                    <p style="margin: 4px 0; font-size: 15px;"><strong>Session Duration:</strong> ${duration}</p>
                    <p style="margin-top: 12px; margin-bottom: 0; font-size: 12px; color: #64748b; font-style: italic;">Please ensure you are online and have a stable internet connection at the scheduled time.</p>
                </div>

                <p style="font-size: 15px;">You can join the consultation directly from your dashboard or click the button below to join the call room.</p>
            `,
            actionUrl: `/dashboard/appointments/${appointmentId}`,
            actionText: 'Join Scheduled Session'
        });
    } catch (err) {
        console.error('Error in notifyPatientOfScheduledCall:', err);
    }
}


