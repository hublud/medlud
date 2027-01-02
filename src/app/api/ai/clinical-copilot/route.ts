import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getOpenAI } from '@/lib/openai';
import { getAppointmentTranscript, getPatientTranscriptKnowledge } from '@/lib/ai-knowledge';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { appointment_id, patient_id, doctor_id, transcript, messages } = body;

    if (!appointment_id || !patient_id || !doctor_id) {
      return NextResponse.json({ error: 'appointment_id, patient_id, and doctor_id are required' }, { status: 400 });
    }

    const savedCallTranscript = transcript || (await getAppointmentTranscript(appointment_id));
    const priorKnowledge = await getPatientTranscriptKnowledge(patient_id, {
      excludeAppointmentId: appointment_id,
      maxCalls: 3,
      maxChars: 2000,
    });

    const combinedText =
      savedCallTranscript ||
      (Array.isArray(messages) ? messages.map((m: any) => `${m.role}: ${m.content}`).join('\n') : '');
    const analysisInput = priorKnowledge
      ? `${combinedText}\n\n${priorKnowledge}`
      : combinedText;

    let aiResult: any = {
      extracted_symptoms: [],
      clinical_markers: [],
      suggested_questions: [],
      structured_summary: {
        chief_complaint: 'Consultation recorded',
        assessment_notes: 'AI analysis unavailable; please document manually.',
        source_attribution: 'AI-generated draft (requires doctor approval)',
      },
    };

    if (process.env.OPENAI_API_KEY && combinedText.trim().length > 0) {
      try {
        const completion = await getOpenAI().chat.completions.create({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are Medlud AI Clinical Copilot. Analyze the authorised consultation transcript/messages. Return JSON with: extracted_symptoms (string[]), clinical_markers ({ marker: string, severity: "Critical"|"High"|"Moderate"|"Informational", source: "patient_reported"|"ai_inferred" }[]), suggested_questions (string[]), structured_summary ({ chief_complaint: string, history_of_present_illness: string, key_observations: string, follow_up_notes: string }). Never issue final diagnoses or prescriptions.',
            },
            { role: 'user', content: analysisInput },
          ],
        });
        const parsed = JSON.parse(completion.choices[0]?.message?.content || '{}');
        aiResult = { ...aiResult, ...parsed };
      } catch (aiErr) {
        console.error('AI Clinical Copilot fallback triggered:', aiErr);
      }
    }

    const { data, error } = await (supabaseAdmin as any)
      .from('ai_clinical_copilot_records')
      .insert({
        appointment_id,
        patient_id,
        doctor_id,
        transcript: combinedText || null,
        extracted_symptoms: aiResult.extracted_symptoms,
        clinical_markers: aiResult.clinical_markers,
        suggested_questions: aiResult.suggested_questions,
        structured_summary: aiResult.structured_summary,
        doctor_approved: false,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ record: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, doctor_approved, structured_summary } = body;

    if (!id) return NextResponse.json({ error: 'Record id is required' }, { status: 400 });

    const { data, error } = await (supabaseAdmin as any)
      .from('ai_clinical_copilot_records')
      .update({
        doctor_approved: Boolean(doctor_approved),
        structured_summary: structured_summary || undefined,
        approved_at: doctor_approved ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ record: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
