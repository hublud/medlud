import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const role = searchParams.get('role');

    let query = (supabaseAdmin as any)
      .from('provider_applications')
      .select('*')
      .order('created_at', { ascending: false });

    if (status) query = query.eq('status', status);
    if (role) query = query.eq('role', role);

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ applications: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, status, admin_notes, approved_services, reviewed_by } = body;

    if (!id || !status) {
      return NextResponse.json({ error: 'Application ID and status are required' }, { status: 400 });
    }

    const { data: app, error: fetchErr } = await (supabaseAdmin as any)
      .from('provider_applications')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !app) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }

    const { data: updated, error: updateErr } = await (supabaseAdmin as any)
      .from('provider_applications')
      .update({
        status,
        admin_notes: admin_notes ?? app.admin_notes,
        approved_services: approved_services ?? app.approved_services,
        reviewed_by: reviewed_by || null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // If Approved and user_id exists, provision or verify their provider_practice
    if (status === 'Approved' && app.user_id) {
      const slugBase = app.full_name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const slug = `${slugBase}-${app.user_id.slice(0, 6)}`;

      await (supabaseAdmin as any)
        .from('provider_practices')
        .upsert(
          {
            provider_id: app.user_id,
            provider_type: app.role,
            slug,
            full_name: app.full_name,
            speciality: app.speciality,
            qualifications: app.qualifications,
            years_of_experience: app.years_of_experience,
            biography: app.biography,
            profile_photo_url: app.profile_photo_url,
            regulatory_number: app.registration_number,
            is_verified: true,
          },
          { onConflict: 'provider_id' }
        );
    }

    return NextResponse.json({ application: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
