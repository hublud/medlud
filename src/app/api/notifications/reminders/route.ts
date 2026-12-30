import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { broadcastNewConsultation, notifyUpcomingAppointmentReminder } from '@/lib/notifications';

export async function GET(req: Request) {
    try {
        // Authenticate cron requests via CRON_SECRET or SUPABASE_SERVICE_ROLE_KEY when configured
        const authHeader = req.headers.get('Authorization');
        const cronSecret = process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (process.env.NODE_ENV === 'production' && cronSecret && authHeader !== `Bearer ${cronSecret}`) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const now = Date.now();
        const thirtyMinutesAgo = new Date(now - 30 * 60 * 1000).toISOString();

        // 1. Find unclaimed consultations older than 30 minutes
        const { data: cases, error } = await supabaseAdmin
            .from('consultations')
            .select('id, specialty_type')
            .is('doctor_id', null)
            .eq('status', 'active')
            .lt('created_at', thirtyMinutesAgo);

        if (error) throw error;

        const remindedIds: string[] = [];
        if (cases && cases.length > 0) {
            for (const c of cases) {
                await broadcastNewConsultation(c.id);
                remindedIds.push(c.id);
            }
        }

        // 2. Send 10–15 minute email reminders for confirmed/scheduled & paid appointments
        // Window is 10 minutes wide (9–19 min ahead) to align with the */10 * * * * cron schedule
        const windowStart = new Date(now + 9 * 60 * 1000).toISOString();
        const windowEnd = new Date(now + 19 * 60 * 1000).toISOString();

        const { data: upcomingAppointments } = await (supabaseAdmin as any)
            .from('appointments')
            .select('id')
            .in('status', ['confirmed', 'CONFIRMED', 'scheduled', 'SCHEDULED'])
            .eq('payment_status', 'paid')
            .gte('date', windowStart)
            .lte('date', windowEnd);

        const upcomingRemindedIds: string[] = [];
        if (upcomingAppointments && upcomingAppointments.length > 0) {
            for (const apt of upcomingAppointments) {
                await notifyUpcomingAppointmentReminder(apt.id);
                upcomingRemindedIds.push(apt.id);
            }
        }

        return NextResponse.json({
            success: true,
            reminded_count: remindedIds.length,
            ids: remindedIds,
            upcoming_reminded_count: upcomingRemindedIds.length,
            upcoming_ids: upcomingRemindedIds,
        });

    } catch (error: any) {
        console.error('Reminder cron error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
