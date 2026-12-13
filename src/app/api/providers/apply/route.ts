import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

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
        status,
      })
      .select()
      .single();

    if (error) {
      console.error('Provider application insert error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ application: data, message: 'Application submitted successfully.' }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
