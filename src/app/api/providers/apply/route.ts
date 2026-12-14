import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import crypto from 'crypto';

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Medlud <onboarding@resend.dev>';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      role,
      full_name,
      phone,
      email,
      date_of_birth,
      qualifications,
      institution_attended,
      speciality,
      years_of_experience,
      regulatory_body,
      registration_number,
      practising_licence_number,
      biography,
      profile_photo_url,
      supporting_documents,
      status = 'Submitted',
    } = body;

    if (!role || !['doctor', 'nurse'].includes(role)) {
      return NextResponse.json({ error: 'Invalid provider role' }, { status: 400 });
    }
    if (!full_name || !phone || !email || !qualifications || !institution_attended || !speciality || !registration_number) {
      return NextResponse.json({ error: 'Please fill in all required fields.' }, { status: 400 });
    }

    const application_reference = `MED-APP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const { data, error } = await (supabaseAdmin as any)
      .from('provider_applications')
      .insert({
        role,
        full_name,
        phone,
        email,
        date_of_birth: date_of_birth || null,
        qualifications,
        institution_attended,
        speciality,
        years_of_experience: Number(years_of_experience) || 0,
        regulatory_body: regulatory_body || (role === 'doctor' ? 'MDCN' : 'NMCN'),
        registration_number,
        practising_licence_number: practising_licence_number || null,
        biography: biography || null,
        profile_photo_url: profile_photo_url || null,
        supporting_documents: supporting_documents || [],
        application_reference,
        status,
      })
      .select()
      .single();

    if (error) {
      console.error('Provider application insert error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (status === 'Submitted' && process.env.RESEND_API_KEY) {
      const roleLabel = role === 'doctor' ? 'Doctor' : 'Nurse';
      const prefix = role === 'doctor' ? 'Dr. ' : '';
      await resend.emails.send({
        from: FROM_EMAIL,
        to: email,
        subject: `Medlud Has Received Your ${roleLabel} Application`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
            <p>Dear ${prefix}${full_name},</p>
            <p>Thank you for applying to join Medlud as a healthcare professional.</p>
            <p>We have successfully received your application and supporting documents.</p>
            <p>Our verification team will review your professional information and credentials. You will receive another email once a decision has been made.</p>
            <p><strong>Application Reference:</strong> ${application_reference}<br/>
            <strong>Application Status:</strong> Under Review.</p>
            <p>Thank you for your interest in joining Medlud.</p>
            <p><strong>Medlud Team</strong><br/>Empowering Healthcare Through Intelligence.</p>
          </div>
        `,
      }).catch((e) => console.error('Application received email error:', e));
    }

    return NextResponse.json({ application: data, message: 'Application submitted successfully.' }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
