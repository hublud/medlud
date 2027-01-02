import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin, supabase } from '@/lib/supabase';
import { broadcastNewConsultation, notifyAppointmentConfirmed } from '@/lib/notifications';
import { ensureConsultationRowForAppointment, resolveAppointmentDurationMinutes } from '@/lib/consultation-helpers';

function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
    if (!signature || !secret) return false;
    const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function POST(req: Request) {
    try {
        const rawBody = await req.text();
        const signature = req.headers.get('x-paystack-signature');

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
            console.error('Paystack webhook: secret key is not configured');
            return NextResponse.json({ message: 'Server config error' }, { status: 500 });
        }

        if (!verifySignature(rawBody, signature, secret)) {
            return NextResponse.json({ message: 'Invalid signature' }, { status: 401 });
        }

        const event = JSON.parse(rawBody);

        if (event.event !== 'charge.success' || event.data?.status !== 'success') {
            return NextResponse.json({ status: 'ignored' });
        }

        const txData = event.data;
        const reference = txData.reference;
        const rawMeta = txData.metadata || txData.meta || {};
        const user_id = rawMeta.user_id;
        const rawPurpose = rawMeta.purpose;
        const purpose = rawPurpose === 'consultation' ? 'appointment_payment' : rawPurpose;
        const appointment_id = rawMeta.appointment_id;
        const consultation_id = rawMeta.consultation_id;

        if (!user_id || !reference) {
            return NextResponse.json({ status: 'ignored' });
        }

        // Idempotency check
        const { data: existingTx } = await supabaseAdmin
            .from('wallet_transactions')
            .select('id')
            .eq('reference_id', reference)
            .maybeSingle();

        if (existingTx) {
            return NextResponse.json({ status: 'already_processed' });
        }

        // Paystack returns amount in kobo — convert to Naira
        const amountNaira = Number(txData.amount) / 100;
        const currency = (txData.currency || 'NGN').toUpperCase();

        if (currency !== 'NGN' || !Number.isFinite(amountNaira) || amountNaira <= 0) {
            return NextResponse.json({ status: 'invalid_amount' }, { status: 400 });
        }

        if (purpose === 'consultation_payment' && consultation_id) {
            const { data: consultation } = await supabaseAdmin
                .from('consultations')
                .select('id, price, doctor_id')
                .eq('id', consultation_id)
                .maybeSingle();

            if (consultation) {
                const expectedPrice = Number((consultation as any).price || 0);
                if (expectedPrice > 0 && amountNaira < expectedPrice) {
                    return NextResponse.json({ status: 'underpaid' }, { status: 400 });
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

            return NextResponse.json({ status: 'success', purpose: 'consultation_payment' });
        }

        if (purpose === 'appointment_payment' && appointment_id) {
            const { data: appointment } = await (supabaseAdmin as any)
                .from('appointments')
                .select('*')
                .eq('id', appointment_id)
                .maybeSingle();

            if (!appointment) {
                return NextResponse.json({ status: 'appointment_not_found' });
            }

            const expectedPrice = Number(appointment.agreed_price_ngn || 0);
            if (expectedPrice > 0 && amountNaira < expectedPrice) {
                return NextResponse.json({ status: 'underpaid' }, { status: 400 });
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

            let isImmediateLink = false;
            if (appointment.consultation_link_id) {
                const { data: linkRow } = await (supabaseAdmin as any)
                    .from('consultation_links')
                    .select('id, is_immediate')
                    .eq('id', appointment.consultation_link_id)
                    .maybeSingle();
                isImmediateLink = Boolean(linkRow?.is_immediate);
            }

            const nowIso = new Date().toISOString();
            const rawTypeLower = (appointment.type || 'video').toLowerCase();
            const aptUpdatePayload: Record<string, any> = {
                status: isImmediateLink ? 'ACTIVE' : 'confirmed',
                payment_status: 'paid',
                updated_at: nowIso,
            };
            if (isImmediateLink) {
                aptUpdatePayload.date = nowIso;
            }

            await (supabaseAdmin as any)
                .from('appointments')
                .update(aptUpdatePayload)
                .eq('id', appointment_id);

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

            await ensureConsultationRowForAppointment(
                isImmediateLink ? { ...appointment, date: nowIso } : appointment,
                durationMinutes,
                isImmediateLink && rawTypeLower === 'chat' ? 'in-progress' : 'active'
            );

            await supabaseAdmin.from('wallet_transactions').insert({
                user_id,
                type: 'consultation_payment',
                amount: amountNaira,
                status: 'success',
                reference_id: reference,
            });

            await notifyAppointmentConfirmed(appointment_id, durationMinutes);
            return NextResponse.json({ status: 'success', purpose: 'appointment_payment' });
        }

        if (purpose === 'wallet_funding') {
            const { error: txError } = await supabaseAdmin
                .from('wallet_transactions')
                .insert({
                    user_id,
                    type: 'deposit',
                    amount: amountNaira,
                    status: 'success',
                    reference_id: reference,
                });

            if (txError) throw txError;

            // @ts-ignore
            const { error: rpcError } = await supabaseAdmin.rpc('increment_wallet_balance', {
                user_uuid: user_id,
                amount_to_add: amountNaira,
            });

            if (rpcError) throw rpcError;
            return NextResponse.json({ status: 'success', purpose: 'wallet_funding' });
        }

        return NextResponse.json({ status: 'success' });
    } catch (error: any) {
        console.error('Paystack webhook error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
