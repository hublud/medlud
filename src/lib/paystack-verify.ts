import { supabaseAdmin, supabase } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import { broadcastNewConsultation, notifyAppointmentConfirmed } from '@/lib/notifications';
import {
  ensureConsultationRowForAppointment,
  resolveAppointmentDurationMinutes,
} from '@/lib/consultation-helpers';
import { createUserNotificationAdmin } from '@/lib/user-notifications';

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Medlud <onboarding@resend.dev>';

export function isAllowedOrigin(origin: string, fallbackAppUrl?: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'medlud.com' ||
      host.endsWith('.medlud.com') ||
      host.endsWith('.vercel.app')
    ) {
      return true;
    }
    if (fallbackAppUrl) {
      const fallbackHost = new URL(fallbackAppUrl).hostname.toLowerCase();
      if (host === fallbackHost) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function resolveRequestAppUrl(req: Request): string {
  const urlOrigin = (() => {
    try {
      return new URL(req.url).origin;
    } catch {
      return null;
    }
  })();
  const reqOrigin =
    req.headers.get('origin') ||
    (req.headers.get('x-forwarded-host')
      ? `${req.headers.get('x-forwarded-proto') || 'https'}://${req.headers.get('x-forwarded-host')}`
      : null) ||
    urlOrigin;
  const envAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  return (
    reqOrigin && isAllowedOrigin(reqOrigin, envAppUrl)
      ? reqOrigin
      : envAppUrl || 'http://localhost:3000'
  ).replace(/\/$/, '');
}

export interface VerifyPaymentResult {
  ok: boolean;
  httpStatus: number;
  body: Record<string, any>;
}

export async function verifyAndProcessPaystackPayment(
  reference: string,
  appUrl: string
): Promise<VerifyPaymentResult> {
  if (!reference) {
    return { ok: false, httpStatus: 400, body: { error: 'Payment reference is required' } };
  }

  const { data: paySetting } = await (supabase as any)
    .from('platform_settings')
    .select('value')
    .eq('key', 'paystack_mode')
    .maybeSingle();
  const paystackMode = paySetting?.value === 'live' ? 'live' : 'test';

  const secret =
    paystackMode === 'live'
      ? process.env.PAYSTACK_SECRET_KEY_LIVE || process.env.PAYSTACK_LIVE_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY
      : process.env.PAYSTACK_SECRET_KEY_TEST || process.env.PAYSTACK_TEST_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY;

  if (!secret) {
    return { ok: false, httpStatus: 500, body: { error: 'Paystack payment gateway not configured' } };
  }

  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${secret}` },
      cache: 'no-store',
    }
  );

  const data = await response.json();

  if (!data.status || data.data?.status !== 'success') {
    return {
      ok: false,
      httpStatus: 400,
      body: { error: 'Payment not successful', status: data.data?.status },
    };
  }

  const txData = data.data;
  const rawMeta = txData.metadata || txData.meta || {};

  const user_id = rawMeta.user_id;
  const rawPurpose = rawMeta.purpose;
  const purpose = rawPurpose === 'consultation' ? 'appointment_payment' : rawPurpose;
  const consultation_id = rawMeta.consultation_id;
  const appointment_id = rawMeta.appointment_id;

  if (!user_id) {
    console.error('Payment verify: user_id missing from metadata', rawMeta);
    return {
      ok: false,
      httpStatus: 400,
      body: { error: 'Cannot identify user from payment metadata' },
    };
  }

  // Idempotency check
  const { data: existingTx } = await supabaseAdmin
    .from('wallet_transactions')
    .select('id')
    .eq('reference_id', reference)
    .maybeSingle();

  if (existingTx) {
    return {
      ok: true,
      httpStatus: 200,
      body: {
        status: 'already_processed',
        message: 'Payment already applied',
        purpose,
        appointment_id,
        consultation_id,
      },
    };
  }

  // Paystack returns amount in kobo — convert to Naira
  const amountNaira = Number(txData.amount) / 100;
  const currency = (txData.currency || 'NGN').toUpperCase();

  if (currency !== 'NGN' || !Number.isFinite(amountNaira) || amountNaira <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      body: { error: 'Invalid payment currency or amount' },
    };
  }

  if (purpose === 'consultation_payment' && consultation_id) {
    const { data: consultation } = await supabaseAdmin
      .from('consultations')
      .select('id, price, doctor_id')
      .eq('id', consultation_id)
      .single();

    if (consultation) {
      const expectedPrice = Number((consultation as any).price || 0);
      if (expectedPrice > 0 && amountNaira < expectedPrice) {
        return {
          ok: false,
          httpStatus: 400,
          body: { error: 'Paid amount is less than consultation fee' },
        };
      }

      const { data: settings } = await supabaseAdmin
        .from('platform_settings')
        .select('commission_percentage')
        .single();
      const commissionPct = (settings as any)?.commission_percentage || 20;
      const commissionAmount = (amountNaira * commissionPct) / 100;
      const doctorAmount = amountNaira - commissionAmount;

      await supabaseAdmin
        .from('consultations')
        .update({
          status: 'active',
          commission_amount: commissionAmount,
          doctor_amount: doctorAmount,
        })
        .eq('id', consultation_id);

      await supabaseAdmin.from('wallet_transactions').insert({
        user_id,
        type: 'consultation_payment',
        amount: amountNaira,
        status: 'success',
        reference_id: reference,
      });

      broadcastNewConsultation(consultation_id);
    }

    return {
      ok: true,
      httpStatus: 200,
      body: { status: 'success', purpose: 'consultation_payment', consultation_id },
    };
  }

  if (purpose === 'appointment_payment' && appointment_id) {
    const { data: appointment, error: aptFetchErr } = await (supabaseAdmin as any)
      .from('appointments')
      .select('*')
      .eq('id', appointment_id)
      .maybeSingle();

    if (aptFetchErr || !appointment) {
      return { ok: false, httpStatus: 404, body: { error: 'Appointment not found' } };
    }

    const expectedPrice = Number(appointment.agreed_price_ngn || 0);
    if (expectedPrice > 0 && amountNaira < expectedPrice) {
      return {
        ok: false,
        httpStatus: 400,
        body: { error: 'Paid amount is less than the consultation fee' },
      };
    }

    let serviceDurations: Record<string, number> | undefined;
    if (appointment.service_id) {
      const { data: svc } = await (supabaseAdmin as any)
        .from('provider_services')
        .select('id, duration_minutes')
        .eq('id', appointment.service_id)
        .maybeSingle();
      if (svc?.id && Number(svc.duration_minutes) > 0) {
        serviceDurations = { [svc.id]: Number(svc.duration_minutes) };
      }
    }
    const metaDuration = Number(rawMeta.duration_minutes || 0);
    const durationMinutes =
      metaDuration > 0
        ? metaDuration
        : resolveAppointmentDurationMinutes(appointment, serviceDurations, 20);

    // Check whether this booking came from an immediate consultation link
    let isImmediateLink = false;
    if (appointment.consultation_link_id) {
      const { data: linkRow } = await (supabaseAdmin as any)
        .from('consultation_links')
        .select('id, is_immediate, duration_minutes')
        .eq('id', appointment.consultation_link_id)
        .maybeSingle();
      isImmediateLink = Boolean(linkRow?.is_immediate);
    }

    const nowIso = new Date().toISOString();
    const rawTypeLower = (appointment.type || 'video').toLowerCase();
    const nextAptStatus = isImmediateLink ? 'ACTIVE' : 'confirmed';
    const nextConsultStatus = isImmediateLink && rawTypeLower === 'chat' ? 'in-progress' : 'active';

    // 1. Confirm & mark appointment as paid (auto-started as ACTIVE for immediate links)
    const aptUpdatePayload: Record<string, any> = {
      status: nextAptStatus,
      payment_status: 'paid',
      updated_at: nowIso,
    };
    if (isImmediateLink) {
      aptUpdatePayload.date = nowIso;
    }

    const { error: updateError } = await (supabaseAdmin as any)
      .from('appointments')
      .update(aptUpdatePayload)
      .eq('id', appointment_id);

    if (updateError) {
      console.error('Failed to confirm appointment:', updateError);
      return {
        ok: false,
        httpStatus: 500,
        body: { error: 'Failed to confirm appointment' },
      };
    }

    // 2. Mark consultation link as booked/paid if applicable
    if (appointment.consultation_link_id) {
      await (supabaseAdmin as any)
        .from('consultation_links')
        .update({
          status: 'booked',
          payment_status: 'paid',
          appointment_id: appointment.id,
        })
        .eq('id', appointment.consultation_link_id);
    }

    // 3. Ensure live telemedicine session row exists (normalized consultation_type)
    await ensureConsultationRowForAppointment(
      isImmediateLink ? { ...appointment, date: nowIso } : appointment,
      durationMinutes,
      nextConsultStatus
    );

    // 4. Record idempotent transaction
    await supabaseAdmin.from('wallet_transactions').insert({
      user_id,
      type: 'consultation_payment',
      amount: amountNaira,
      status: 'success',
      reference_id: reference,
    });

    // 4b. Create in-app notification for payment success
    if (appointment.user_id) {
      await createUserNotificationAdmin({
        userId: appointment.user_id,
        title: 'Payment Confirmed',
        message: `Your payment of ₦${Number(amountNaira).toLocaleString()} for ${appointment.title || 'your consultation'} was successful. Tap to open your session.`,
        type: 'PAYMENT',
        actionUrl: `/dashboard/telemedicine/session/${appointment_id}`,
      });
    }

    // 5. Send branded Medlud Payment & Session Confirmation email to patient
    const customerEmail = txData?.customer?.email;
    let sentBrandedPatientEmail = false;
    if (customerEmail && process.env.RESEND_API_KEY) {
      const cleanAppUrl = appUrl.replace(/\/$/, '');
      const joinUrl = `${cleanAppUrl}/dashboard/telemedicine/session/${appointment_id}`;

      const rawType = (appointment.type || 'video').toLowerCase();
      const typeLabel =
        rawType === 'video'
          ? 'Video Consultation'
          : rawType === 'audio' || rawType === 'voice'
          ? 'Voice Consultation'
          : 'Chat Consultation';

      let dateLabel = 'To be confirmed';
      let timeLabel = 'To be confirmed';
      if (appointment.date) {
        const aptDate = new Date(appointment.date);
        if (!Number.isNaN(aptDate.getTime())) {
          try {
            dateLabel = aptDate.toLocaleDateString('en-NG', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              timeZone: 'Africa/Lagos',
            });
            timeLabel =
              aptDate.toLocaleTimeString('en-NG', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Africa/Lagos',
              }) + ' (WAT)';
          } catch {
            dateLabel = aptDate.toDateString();
            timeLabel = aptDate.toTimeString().slice(0, 5);
          }
        }
      }

      const { error: emailErr } = await resend.emails
        .send({
          from: FROM_EMAIL,
          to: customerEmail,
          subject: `Payment Confirmed (₦${Math.round(amountNaira).toLocaleString()}) — Your Medlud ${typeLabel}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
              <div style="background-color: #1B8E5A; padding: 24px; color: #ffffff;">
                <h2 style="margin: 0; font-size: 22px;">Medlud</h2>
                <p style="margin: 4px 0 0; font-size: 12px; color: #D4AF37; font-weight: bold;">Empowering Healthcare Through Intelligence</p>
              </div>
              <div style="padding: 24px;">
                <h3 style="margin-top: 0; color: #0f172a;">Payment &amp; Booking Confirmed</h3>
                <p>Your consultation payment has been confirmed. Here are your session details:</p>
                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0;">
                  <p style="margin: 6px 0;"><strong>Amount Paid:</strong> ₦${Math.round(amountNaira).toLocaleString()}</p>
                  <p style="margin: 6px 0;"><strong>Consultation Type:</strong> ${typeLabel}</p>
                  <p style="margin: 6px 0;"><strong>Appointment Date:</strong> ${dateLabel}</p>
                  <p style="margin: 6px 0;"><strong>Appointment Time:</strong> ${timeLabel}</p>
                  <p style="margin: 6px 0;"><strong>Session Duration:</strong> ${durationMinutes} minutes</p>
                  <p style="margin: 6px 0;"><strong>Payment Reference:</strong> ${reference}</p>
                </div>
                <div style="text-align: center; margin: 28px 0;">
                  <a href="${joinUrl}" style="background-color: #1B8E5A; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block;">
                    Join Consultation Session
                  </a>
                </div>
                <p style="font-size: 12px; color: #475569; word-break: break-all;">
                  Or copy this link to join: <a href="${joinUrl}" style="color: #1B8E5A;">${joinUrl}</a>
                </p>
                <p style="font-size: 12px; color: #64748b;">Thank you for choosing Medlud.</p>
              </div>
            </div>
          `,
        })
        .catch((e) => {
          console.error('Confirmation email error:', e);
          return { error: e };
        });

      if (!emailErr) {
        sentBrandedPatientEmail = true;
      }
    }

    // 6. Notify doctor (and patient as fallback if branded email was not sent)
    await notifyAppointmentConfirmed(appointment_id, durationMinutes, {
      skipPatientEmail: sentBrandedPatientEmail,
    });

    return {
      ok: true,
      httpStatus: 200,
      body: {
        status: 'success',
        purpose: 'appointment_payment',
        appointment_id,
        duration_minutes: durationMinutes,
      },
    };
  }

  if (purpose === 'wallet_funding') {
    const { error: txInsertError } = await supabaseAdmin.from('wallet_transactions').insert({
      user_id,
      type: 'deposit',
      amount: amountNaira,
      status: 'success',
      reference_id: reference,
    });

    if (txInsertError) {
      console.error('Failed to insert wallet transaction:', txInsertError);
      return { ok: false, httpStatus: 500, body: { error: 'Failed to record transaction' } };
    }

    // @ts-ignore
    const { data: newBalance, error: rpcError } = await supabaseAdmin.rpc('increment_wallet_balance', {
      user_uuid: user_id,
      amount_to_add: amountNaira,
    });

    if (rpcError) {
      console.error('Failed to increment wallet balance:', rpcError);
      return {
        ok: false,
        httpStatus: 500,
        body: { error: 'Wallet update failed. Contact support with ref: ' + reference },
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      body: { status: 'success', purpose: 'wallet_funding', amount: amountNaira, new_balance: newBalance },
    };
  }

  return { ok: true, httpStatus: 200, body: { status: 'success' } };
}
