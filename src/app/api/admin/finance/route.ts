import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET() {
  try {
    const { data: appts, error } = await (supabaseAdmin as any)
      .from('appointments')
      .select('*')
      .in('payment_status', ['paid', 'settled'])
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows = appts || [];
    const doctorIds = Array.from(new Set(rows.map((r: any) => r.doctor_id).filter(Boolean)));
    let practiceMap: Record<string, any> = {};

    if (doctorIds.length > 0) {
      const { data: practices } = await (supabaseAdmin as any)
        .from('provider_practices')
        .select('provider_id, full_name, checklist_progress')
        .in('provider_id', doctorIds);

      (practices || []).forEach((p: any) => {
        practiceMap[p.provider_id] = {
          full_name: p.full_name,
          settlement_account: p.checklist_progress?.settlement_account || null,
        };
      });
    }

    const enriched = rows.map((r: any) => ({
      ...r,
      doctor_name: practiceMap[r.doctor_id]?.full_name || 'Doctor',
      settlement_account: practiceMap[r.doctor_id]?.settlement_account || null,
    }));

    return NextResponse.json({ transactions: enriched });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, settled } = await req.json();
    if (!id) return NextResponse.json({ error: 'Appointment id is required' }, { status: 400 });

    const { data, error } = await (supabaseAdmin as any)
      .from('appointments')
      .update({ payment_status: settled ? 'settled' : 'paid' })
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ transaction: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
