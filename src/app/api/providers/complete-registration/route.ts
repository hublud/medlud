import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.json({ error: 'Invitation token is required' }, { status: 400 });
    }

    const { data: app, error } = await (supabaseAdmin as any)
      .from('provider_applications')
      .select('id, full_name, email, phone, role, speciality, qualifications, status, invitation_expires_at, invitation_used_at')
      .eq('invitation_token', token)
      .maybeSingle();

    if (error || !app) {
      return NextResponse.json({ error: 'Invalid or unknown invitation link' }, { status: 404 });
    }

    if (app.invitation_used_at || app.status === 'Account Created') {
      return NextResponse.json({ error: 'This invitation has already been used. Please log in.' }, { status: 400 });
    }

    if (app.invitation_expires_at && new Date(app.invitation_expires_at) < new Date()) {
      return NextResponse.json({ error: 'This invitation link has expired. Please contact Medlud support to resend it.' }, { status: 410 });
    }

    return NextResponse.json({
      application: {
        id: app.id,
        full_name: app.full_name,
        email: app.email,
        phone: app.phone,
        role: app.role,
        speciality: app.speciality,
        qualifications: app.qualifications,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, password } = body;

    if (!token || !password || password.length < 8) {
      return NextResponse.json({ error: 'Valid token and password (min 8 characters) are required' }, { status: 400 });
    }

    const { data: app, error: fetchErr } = await (supabaseAdmin as any)
      .from('provider_applications')
      .select('*')
      .eq('invitation_token', token)
      .maybeSingle();

    if (fetchErr || !app) {
      return NextResponse.json({ error: 'Invalid invitation token' }, { status: 404 });
    }

    if (app.invitation_used_at || app.status === 'Account Created') {
      return NextResponse.json({ error: 'This invitation has already been used' }, { status: 400 });
    }

    if (app.invitation_expires_at && new Date(app.invitation_expires_at) < new Date()) {
      return NextResponse.json({ error: 'Invitation link has expired' }, { status: 410 });
    }

    // Check if user already exists by email
    const { data: userList } = await supabaseAdmin.auth.admin.listUsers();
    let authUser = (userList?.users || []).find((u) => u.email?.toLowerCase() === app.email.toLowerCase());

    if (authUser) {
      await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
        password,
        email_confirm: true,
        user_metadata: {
          ...(authUser.user_metadata || {}),
          full_name: app.full_name,
          role: app.role,
        },
      });
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: app.email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: app.full_name,
          role: app.role,
        },
      });
      if (createErr || !created.user) {
        return NextResponse.json({ error: createErr?.message || 'Failed to create account' }, { status: 500 });
      }
      authUser = created.user;
    }

    // Upsert profile with approved provider role
    await (supabaseAdmin as any).from('profiles').upsert(
      {
        id: authUser.id,
        email: app.email,
        full_name: app.full_name,
        phone: app.phone,
        role: app.role,
      },
      { onConflict: 'id' }
    );

    // Provision verified provider_practices record
    const slugBase = app.full_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${slugBase}-${authUser.id.slice(0, 6)}`;

    await (supabaseAdmin as any).from('provider_practices').upsert(
      {
        provider_id: authUser.id,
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

    // Mark invitation as used and link user_id
    await (supabaseAdmin as any)
      .from('provider_applications')
      .update({
        user_id: authUser.id,
        status: 'Account Created',
        invitation_used_at: new Date().toISOString(),
        account_created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', app.id);

    return NextResponse.json({
      success: true,
      role: app.role,
      email: app.email,
      redirectTo: app.role === 'nurse' ? '/dashboard/nurse' : '/dashboard/doctor',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
