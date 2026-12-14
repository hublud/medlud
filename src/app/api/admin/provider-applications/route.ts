import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import crypto from 'crypto';

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Medlud <onboarding@resend.dev>';

async function sendApprovalEmail(app: any, token: string) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const registrationUrl = `${baseUrl}/provider/complete-registration?token=${token}`;
  const isDoctor = app.role === 'doctor';
  const titlePrefix = isDoctor ? 'Dr. ' : '';
  const roleLabel = isDoctor ? 'Doctor' : 'Nurse';

  const subject = `Welcome to Medlud — Your ${roleLabel} Application Has Been Approved!`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
      <div style="padding: 24px; border-bottom: 3px solid #1B8E5A;">
        <h2 style="color: #1B8E5A; margin: 0;">Medlud</h2>
        <p style="color: #D4AF37; font-size: 12px; margin: 4px 0 0; font-weight: bold;">Empowering Healthcare Through Intelligence</p>
      </div>
      <div style="padding: 24px;">
        <p>Dear ${titlePrefix}${app.full_name},</p>
        <p><strong>Congratulations!</strong></p>
        <p>Your application to join Medlud as a verified healthcare professional has been reviewed and approved.</p>
        <p>You can now create your Medlud ${roleLabel.toLowerCase()} account and set up your digital practice.</p>
        <p>With Medlud, you can:</p>
        <ul>
          <li>Create your professional profile.</li>
          <li>Configure your consultation services.</li>
          <li>Set your consultation prices.</li>
          <li>Manage your availability.</li>
          <li>Receive appointments from your existing patients.</li>
          <li>Connect with new patients through the Medlud marketplace.</li>
          <li>Manage consultations and patient histories.</li>
          <li>Track your consultation earnings.</li>
        </ul>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${registrationUrl}" style="background-color: #1B8E5A; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block;">
            CREATE MY ${roleLabel.toUpperCase()} ACCOUNT
          </a>
        </div>
        <p>After creating your account, you will be guided through setting up your professional practice.</p>
        <p>Welcome to Medlud!</p>
        <p style="margin-top: 24px;"><strong>Medlud Team</strong><br/>Empowering Healthcare Through Intelligence.</p>
      </div>
    </div>
  `;

  try {
    if (!process.env.RESEND_API_KEY) {
      return { status: 'skipped', error: 'RESEND_API_KEY not configured' };
    }
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: app.email,
      subject,
      html,
    });
    if (error) return { status: 'failed', error: error.message };
    return { status: 'sent', error: null };
  } catch (err: any) {
    return { status: 'failed', error: err.message || 'Email dispatch failed' };
  }
}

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

    const apps = data || [];
    const userIds = apps.map((a: any) => a.user_id).filter(Boolean);
    let practiceMap: Record<string, any> = {};

    if (userIds.length > 0) {
      const { data: practices } = await (supabaseAdmin as any)
        .from('provider_practices')
        .select('provider_id, checklist_progress')
        .in('provider_id', userIds);

      (practices || []).forEach((p: any) => {
        practiceMap[p.provider_id] = p.checklist_progress?.settlement_account || null;
      });
    }

    const enriched = apps.map((a: any) => ({
      ...a,
      settlement_account: a.user_id ? practiceMap[a.user_id] || null : null,
    }));

    return NextResponse.json({ applications: enriched });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, status, admin_notes, approved_services, reviewed_by, resend_invitation } = body;

    if (!id || (!status && !resend_invitation)) {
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

    const nextStatus = status || app.status;
    const shouldInvite =
      (nextStatus === 'Approved' && app.status !== 'Approved' && !app.invitation_used_at) ||
      Boolean(resend_invitation);

    let inviteUpdates: Record<string, any> = {};
    if (shouldInvite) {
      // Automatically provision auth user & profile on approval if not already linked
      let linkedUserId = app.user_id;
      if (!linkedUserId) {
        const { data: userList } = await supabaseAdmin.auth.admin.listUsers();
        const existingUser = (userList?.users || []).find(
          (u) => u.email?.toLowerCase() === app.email.toLowerCase()
        );
        if (existingUser) {
          linkedUserId = existingUser.id;
        } else {
          const tempPassword = crypto.randomBytes(24).toString('hex');
          const { data: created } = await supabaseAdmin.auth.admin.createUser({
            email: app.email,
            password: tempPassword,
            email_confirm: true,
            user_metadata: { full_name: app.full_name, role: app.role },
          });
          if (created?.user) linkedUserId = created.user.id;
        }
      }

      if (linkedUserId) {
        await (supabaseAdmin as any).from('profiles').upsert(
          { id: linkedUserId, email: app.email, full_name: app.full_name, phone: app.phone, role: app.role },
          { onConflict: 'id' }
        );
        const slugBase = app.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        await (supabaseAdmin as any).from('provider_practices').upsert(
          {
            provider_id: linkedUserId,
            provider_type: app.role,
            slug: `${slugBase}-${linkedUserId.slice(0, 6)}`,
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

      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
      const emailResult = await sendApprovalEmail(app, token);

      inviteUpdates = {
        user_id: linkedUserId || app.user_id,
        invitation_token: token,
        invitation_expires_at: expiresAt,
        invitation_sent_at: new Date().toISOString(),
        email_status: emailResult.status,
        email_error: emailResult.error,
      };
    }

    const { data: updated, error: updateErr } = await (supabaseAdmin as any)
      .from('provider_applications')
      .update({
        status: nextStatus,
        admin_notes: admin_notes ?? app.admin_notes,
        approved_services: approved_services ?? app.approved_services,
        reviewed_by: reviewed_by || app.reviewed_by || null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        ...inviteUpdates,
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ application: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
