import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';

function isAllowedOrigin(origin: string, fallbackAppUrl?: string): boolean {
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

function getSafeRedirectUrl(appUrl: string, redirectPath?: string | null, fallback = '/dashboard/wallet?payment=success') {
    if (redirectPath && redirectPath.startsWith('/') && !redirectPath.startsWith('//')) {
        return `${appUrl}${redirectPath}`;
    }
    return `${appUrl}${fallback}`;
}

export async function POST(req: Request) {
    try {
        const auth = await getAuthenticatedUser(req);
        const body = await req.json();
        const { email, amount, metadata, purpose, redirect_path } = body;

        const normalizedPurpose =
            purpose === 'consultation' ? 'appointment_payment' : (purpose || 'wallet_funding');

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
            return NextResponse.json({ error: 'Paystack payment gateway not configured' }, { status: 500 });
        }

        const reqOrigin =
            req.headers.get('origin') ||
            (req.headers.get('x-forwarded-host')
                ? `${req.headers.get('x-forwarded-proto') || 'https'}://${req.headers.get('x-forwarded-host')}`
                : null);
        const envAppUrl = process.env.NEXT_PUBLIC_APP_URL;
        const appUrl = (
            reqOrigin && isAllowedOrigin(reqOrigin, envAppUrl)
                ? reqOrigin
                : envAppUrl || 'http://localhost:3000'
        ).replace(/\/$/, '');
        let finalAmount = Number(amount);
        let finalEmail = email || auth.user?.email || '';
        let finalUserId = auth.user?.id || metadata?.user_id || null;
        let finalMeta: Record<string, any> = {
            ...(metadata || {}),
            purpose: normalizedPurpose,
        };
        let redirectUrl = getSafeRedirectUrl(appUrl, redirect_path);

        // Server-side amount & ownership validation for appointment bookings
        if (normalizedPurpose === 'appointment_payment' && metadata?.appointment_id) {
            if (!auth.user) {
                return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
            }

            const authHeader = req.headers.get('authorization');
            const dbClient = authHeader
                ? createClient(
                      process.env.NEXT_PUBLIC_SUPABASE_URL!,
                      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
                      { global: { headers: { Authorization: authHeader } } }
                  )
                : supabase;

            const { data: appointment, error: aptErr } = await (dbClient as any)
                .from('appointments')
                .select('id, user_id, doctor_id, service_id, agreed_price_ngn, payment_status, status')
                .eq('id', metadata.appointment_id)
                .maybeSingle();

            if (aptErr || !appointment) {
                return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
            }

            if (appointment.user_id !== auth.user.id) {
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }

            if (appointment.payment_status === 'paid' && appointment.status === 'confirmed') {
                return NextResponse.json({ error: 'Appointment is already paid' }, { status: 400 });
            }

            const serverPrice = Number(appointment.agreed_price_ngn);
            if (!Number.isFinite(serverPrice) || serverPrice <= 0) {
                return NextResponse.json({ error: 'Invalid appointment price' }, { status: 400 });
            }

            let durationMinutes = Number(metadata?.duration_minutes) || 20;
            if (appointment.service_id) {
                const { data: svc } = await (dbClient as any)
                    .from('provider_services')
                    .select('duration_minutes')
                    .eq('id', appointment.service_id)
                    .maybeSingle();
                if (svc?.duration_minutes && Number(svc.duration_minutes) > 0) {
                    durationMinutes = Number(svc.duration_minutes);
                }
            }

            finalAmount = serverPrice;
            finalEmail = auth.user.email || finalEmail;
            finalUserId = auth.user.id;
            finalMeta = {
                ...finalMeta,
                user_id: finalUserId,
                appointment_id: appointment.id,
                provider_id: appointment.doctor_id,
                service_id: appointment.service_id,
                duration_minutes: durationMinutes,
                purpose: 'appointment_payment',
            };
            redirectUrl = getSafeRedirectUrl(
                appUrl,
                redirect_path || `/dashboard/telemedicine/session/${appointment.id}?payment=verify`
            );
        } else if (finalUserId) {
            finalMeta.user_id = finalUserId;
        }

        if (!finalEmail || !Number.isFinite(finalAmount) || finalAmount <= 0) {
            return NextResponse.json({ error: 'Valid email and positive amount are required' }, { status: 400 });
        }

        // Generate a unique transaction reference
        const reference = `medlud_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

        const response = await fetch('https://api.paystack.co/transaction/initialize', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${secret}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                reference,
                email: finalEmail,
                amount: Math.round(finalAmount * 100), // Paystack expects kobo
                currency: 'NGN',
                callback_url: redirectUrl,
                metadata: finalMeta,
            }),
        });

        const data = await response.json();

        if (!data.status) {
            return NextResponse.json({ error: data.message || 'Paystack initialization failed' }, { status: 400 });
        }

        return NextResponse.json({
            authorization_url: data.data.authorization_url,
            link: data.data.authorization_url,
            reference: data.data.reference,
            access_code: data.data.access_code,
        });

    } catch (error: any) {
        console.error('Payment initialization error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
