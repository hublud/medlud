import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const { id, reason } = body || {};
    if (!id) {
      return NextResponse.json({ error: 'Session id is required' }, { status: 400 });
    }

    const [{ data: appointment }, { data: consultation }, { data: profile }] =
      await Promise.all([
        (supabaseAdmin as any)
          .from('appointments')
          .select('id, user_id, doctor_id, status')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('consultations')
          .select('id, user_id, doctor_id, status')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('profiles')
          .select('role')
          .eq('id', auth.user.id)
          .maybeSingle(),
      ]);

    if (!appointment && !consultation) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const isAdmin = (profile?.role || auth.role) === 'admin';
    const isParticipant =
      auth.user.id === (appointment?.user_id || consultation?.user_id) ||
      auth.user.id === (appointment?.doctor_id || consultation?.doctor_id);

    if (!isParticipant && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const nextConsultStatus = reason === 'expired' ? 'expired' : 'completed';

    const tasks: Promise<any>[] = [];
    if (consultation) {
      tasks.push(
        (async () => {
          const payload: Record<string, any> = {
            status: nextConsultStatus,
            ended_at: nowIso,
          };
          const { error } = await (supabaseAdmin as any)
            .from('consultations')
            .update(payload)
            .eq('id', id);
          if (error && /ended_at/i.test(error.message || '')) {
            await (supabaseAdmin as any)
              .from('consultations')
              .update({ status: nextConsultStatus })
              .eq('id', id);
          }
        })()
      );
    }

    if (appointment) {
      tasks.push(
        (supabaseAdmin as any)
          .from('appointments')
          .update({
            status: 'COMPLETED',
            updated_at: nowIso,
          })
          .eq('id', id)
      );
    }

    await Promise.allSettled(tasks);

    return NextResponse.json({ success: true, status: nextConsultStatus });
  } catch (err: any) {
    console.error('[consultations/end] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
