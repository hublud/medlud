import { NextResponse } from 'next/server';
import {
  resolveRequestAppUrl,
  verifyAndProcessPaystackPayment,
} from '@/lib/paystack-verify';

/**
 * Server-side Paystack callback URL.
 * Verifies payment and confirms the appointment/session BEFORE any client-side
 * auth check or login redirect can drop the Paystack reference query parameters.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const appUrl = resolveRequestAppUrl(req);
  const reference =
    url.searchParams.get('reference') ||
    url.searchParams.get('trxref') ||
    url.searchParams.get('tx_ref') ||
    '';
  const fallbackAppointmentId = url.searchParams.get('appointment_id') || '';

  if (!reference) {
    return NextResponse.redirect(
      fallbackAppointmentId
        ? `${appUrl}/dashboard/telemedicine/session/${fallbackAppointmentId}?payment=error`
        : `${appUrl}/dashboard?payment=error`
    );
  }

  try {
    const result = await verifyAndProcessPaystackPayment(reference, appUrl);
    const targetSessionId =
      result.body?.appointment_id ||
      result.body?.consultation_id ||
      fallbackAppointmentId;

    if (result.ok) {
      if (targetSessionId) {
        return NextResponse.redirect(
          `${appUrl}/dashboard/telemedicine/session/${targetSessionId}?payment=confirmed`
        );
      }
      if (result.body?.purpose === 'wallet_funding') {
        return NextResponse.redirect(`${appUrl}/dashboard/wallet?payment=success`);
      }
      return NextResponse.redirect(`${appUrl}/dashboard`);
    }

    return NextResponse.redirect(
      targetSessionId
        ? `${appUrl}/dashboard/telemedicine/session/${targetSessionId}?payment=error`
        : `${appUrl}/dashboard?payment=error`
    );
  } catch (err) {
    console.error('[payments/callback] Verification error:', err);
    return NextResponse.redirect(
      fallbackAppointmentId
        ? `${appUrl}/dashboard/telemedicine/session/${fallbackAppointmentId}?payment=error`
        : `${appUrl}/dashboard?payment=error`
    );
  }
}
