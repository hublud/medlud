import { supabaseAdmin } from '@/lib/supabase';

/**
 * Normalizes any appointment/service consultation type to the values permitted
 * by `public.consultations` CHECK constraint: ('chat', 'video', 'voice').
 */
export function normalizeConsultationType(
  type: string | null | undefined
): 'chat' | 'video' | 'voice' {
  const normalized = (type || 'video').toLowerCase().trim();
  if (normalized === 'chat') return 'chat';
  if (normalized === 'audio' || normalized === 'voice' || normalized === 'call') {
    return 'voice';
  }
  return 'video';
}

/**
 * Ensures a `public.consultations` row exists for a paid/confirmed appointment.
 * Safe against optional columns (e.g. `duration_minutes`) and handles CHECK constraint normalization.
 */
export async function ensureConsultationRowForAppointment(
  appointment: any,
  durationMinutes: number,
  initialStatus: 'active' | 'in-progress' = 'active'
): Promise<{ data: any; error: any }> {
  const normalizedType = normalizeConsultationType(appointment.type);
  const price = Number(appointment.agreed_price_ngn || 0);
  const commission = Number(appointment.platform_commission_ngn || 0);
  const doctorAmount = Number(appointment.provider_earnings_ngn || 0);

  const payload: Record<string, any> = {
    id: appointment.id,
    user_id: appointment.user_id,
    doctor_id: appointment.doctor_id,
    consultation_type: normalizedType,
    status: initialStatus,
    price,
    commission_amount: commission,
    doctor_amount: doctorAmount,
    duration_minutes: durationMinutes > 0 ? durationMinutes : 20,
  };

  if (initialStatus === 'in-progress') {
    payload.started_at = new Date().toISOString();
  }

  let { data, error } = await (supabaseAdmin as any)
    .from('consultations')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error && /duration_minutes/i.test(error.message || '')) {
    delete payload.duration_minutes;
    const retry = await (supabaseAdmin as any)
      .from('consultations')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error && /started_at/i.test(error.message || '')) {
    delete payload.started_at;
    const retry = await (supabaseAdmin as any)
      .from('consultations')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    console.error('[ensureConsultationRowForAppointment] Upsert failed:', error);
  }

  return { data, error };
}

/**
 * Resolves an appointment's duration in minutes without assuming
 * `appointments.duration_minutes` exists (current DB uses `duration` text + `service_id`).
 */
export function resolveAppointmentDurationMinutes(
  apt: any,
  serviceDurations?: Record<string, number>,
  fallback: number = 30
): number {
  const numericCol = Number(apt?.duration_minutes);
  if (Number.isFinite(numericCol) && numericCol > 0) return numericCol;

  const svcDuration = apt?.service_id && serviceDurations ? Number(serviceDurations[apt.service_id]) : 0;
  if (Number.isFinite(svcDuration) && svcDuration > 0) return svcDuration;

  const rawText = String(apt?.duration || '').trim();
  const match = rawText.match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  return fallback;
}

/**
 * Checks whether an appointment is considered "blocking" a doctor's time slot.
 * Abandoned `awaiting_payment` rows older than 30 minutes do not hold slots forever.
 */
export function isBlockingAppointment(apt: any, nowMs: number = Date.now()): boolean {
  const status = (apt?.status || '').toLowerCase();
  if (['cancelled', 'refunded', 'expired', 'completed'].includes(status)) {
    return false;
  }
  if (status === 'awaiting_payment' || (apt?.payment_status || '').toLowerCase() === 'unpaid') {
    const createdMs = apt?.created_at ? new Date(apt.created_at).getTime() : 0;
    if (createdMs > 0 && nowMs - createdMs > 30 * 60 * 1000) {
      return false;
    }
  }
  return true;
}
