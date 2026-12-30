import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { notifyAppointmentConfirmed } from '@/lib/notifications';

export async function POST(req: Request) {
    try {
        const rawBody = await req.text();

        // Flutterwave sends the "Secret hash" (set in dashboard) in the verif-hash header
        const signature = req.headers.get('verif-hash');
        const webhookSecret = process.env.FLUTTERWAVE_WEBHOOK_SECRET;

        if (!webhookSecret) {
            console.error('FLUTTERWAVE_WEBHOOK_SECRET is not set');
            return NextResponse.json({ message: 'Server config error' }, { status: 500 });
        }

        // Validate — reject any request that doesn't carry the exact secret hash
        if (!signature || signature !== webhookSecret) {
            return NextResponse.json({ message: 'Invalid signature' }, { status: 401 });
        }

        const event = JSON.parse(rawBody);

        // Flutterwave successful charge event
        if (event.event === 'charge.completed' && event.data?.status === 'successful') {
            const data = event.data;
            const reference = data.tx_ref;
            const metadata = data.meta || {};
            const user_id = metadata.user_id;
            const rawPurpose = metadata.purpose;
            const purpose = rawPurpose === 'consultation' ? 'appointment_payment' : rawPurpose;
            const appointment_id = metadata.appointment_id;

            if (!user_id || !reference) {
                return NextResponse.json({ status: 'ignored' });
            }

            // Check idempotency across all payment types
            const { data: existingTx } = await supabaseAdmin
                .from('wallet_transactions')
                .select('id')
                .eq('reference_id', reference)
                .maybeSingle();

            if (existingTx) {
                return NextResponse.json({ status: 'already_processed' });
            }

            const amountNaira = Number(data.amount);
            const currency = (data.currency || 'NGN').toUpperCase();

            if (currency !== 'NGN' || !Number.isFinite(amountNaira) || amountNaira <= 0) {
                return NextResponse.json({ status: 'invalid_amount' }, { status: 400 });
            }

            // Backup confirmation for appointment bookings if user closed browser before redirect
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

                let durationMinutes = Number(metadata.duration_minutes || appointment.duration_minutes || 0);
                if (!durationMinutes && appointment.service_id) {
                    const { data: svc } = await (supabaseAdmin as any)
                        .from('provider_services')
                        .select('duration_minutes')
                        .eq('id', appointment.service_id)
                        .maybeSingle();
                    durationMinutes = Number(svc?.duration_minutes || 0);
                }
                if (!durationMinutes || durationMinutes <= 0) durationMinutes = 20;

                await (supabaseAdmin as any)
                    .from('appointments')
                    .update({
                        status: 'confirmed',
                        payment_status: 'paid',
                        updated_at: new Date().toISOString(),
                    })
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

                const consultationPayload: Record<string, any> = {
                    id: appointment.id,
                    user_id: appointment.user_id,
                    doctor_id: appointment.doctor_id,
                    consultation_type: (appointment.type || 'video').toLowerCase(),
                    status: 'active',
                    price: expectedPrice || amountNaira,
                    commission_amount: Number(appointment.platform_commission_ngn || 0),
                    doctor_amount: Number(appointment.provider_earnings_ngn || 0),
                    duration_minutes: durationMinutes,
                };

                const { error: upsertErr } = await (supabaseAdmin as any)
                    .from('consultations')
                    .upsert(consultationPayload, { onConflict: 'id' });

                if (upsertErr && /duration_minutes/i.test(upsertErr.message || '')) {
                    delete consultationPayload.duration_minutes;
                    await (supabaseAdmin as any)
                        .from('consultations')
                        .upsert(consultationPayload, { onConflict: 'id' });
                }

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
                // 1. Insert transaction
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

                // 2. Increment wallet balance using RPC
                // @ts-ignore
                const { error: rpcError } = await supabaseAdmin.rpc('increment_wallet_balance', {
                    user_uuid: user_id,
                    amount_to_add: amountNaira,
                });

                if (rpcError) throw rpcError;
            }
        }

        return NextResponse.json({ status: 'success' });

    } catch (error: any) {
        console.error('Flutterwave webhook error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
