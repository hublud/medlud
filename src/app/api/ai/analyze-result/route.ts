import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { getOpenAI } from '@/lib/openai';
import { mergeTranscript } from '@/lib/transcript-helpers';

function isImageFile(fileUrl: string, fileName?: string | null, mimeType?: string | null): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith('image/')) return true;
  const target = `${fileName || ''} ${fileUrl || ''}`.toLowerCase();
  return /\.(png|jpe?g|webp|gif)(\?|$|\s)/.test(target);
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const currentUserId = auth.user.id;

    const body = await req.json();
    const {
      resultId,
      appointmentId,
      patientId,
      fileUrl,
      fileName,
      mimeType,
      resultType = 'lab_result',
      patientNotes = '',
      referralNotes = '',
    } = body || {};

    if (!patientId || !fileUrl) {
      return NextResponse.json({ error: 'patientId and fileUrl are required' }, { status: 400 });
    }

    const { data: callerProfile } = await (supabaseAdmin as any)
      .from('profiles')
      .select('role')
      .eq('id', currentUserId)
      .maybeSingle();

    const callerRole = callerProfile?.role || auth.role || 'patient';
    const isAdmin = callerRole === 'admin';
    const isClinicalStaff = ['doctor', 'nurse', 'midwife', 'mental-health', 'nurse-assistant'].includes(callerRole);
    if (currentUserId !== patientId && !isAdmin && !isClinicalStaff) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let resolvedDoctorId: string | null = null;
    if (appointmentId) {
      const { data: apt } = await (supabaseAdmin as any)
        .from('appointments')
        .select('doctor_id')
        .eq('id', appointmentId)
        .maybeSingle();
      resolvedDoctorId = apt?.doctor_id || null;
    }

    const typeLabel = String(resultType).replace(/_/g, ' ').toUpperCase();
    let extracted = {
      summary: `Patient uploaded ${typeLabel} (${fileName || 'document'}).`,
      key_findings: [] as string[],
      abnormal_flags: [] as string[],
      clinical_insight: patientNotes
        ? `Patient noted: ${String(patientNotes).trim()}`
        : 'Document uploaded and queued for clinician review.',
    };

    if (process.env.OPENAI_API_KEY) {
      try {
        const isImg = isImageFile(fileUrl, fileName, mimeType);
        const promptText = `Analyze this uploaded patient medical document (${typeLabel}).
File Name: ${fileName || 'Unknown'}
Doctor's Referral Request Notes: ${referralNotes || 'None'}
Patient's Notes: ${patientNotes || 'None'}

Return strictly JSON with:
{
  "summary": "2-4 sentence clear summary of the lab/scan/hospital findings or document details",
  "key_findings": ["finding or test value 1", "finding 2"],
  "abnormal_flags": ["any abnormal or critical marker if visible, else empty array"],
  "clinical_insight": "1-2 sentence clinical takeaway for the reviewing doctor (decision support only, never issue final diagnosis)"
}`;

        const userContent: any = isImg
          ? [
              { type: 'text', text: promptText },
              { type: 'image_url', image_url: { url: fileUrl } },
            ]
          : promptText;

        const completion = await getOpenAI().chat.completions.create({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are Medlud Clinical AI. Extract objective findings from uploaded lab/imaging/hospital results to update the case knowledge base and support clinician review.',
            },
            { role: 'user', content: userContent },
          ],
          temperature: 0.2,
        });

        const parsed = JSON.parse(completion.choices[0]?.message?.content || '{}');
        extracted = {
          summary: parsed.summary || extracted.summary,
          key_findings: Array.isArray(parsed.key_findings) ? parsed.key_findings : [],
          abnormal_flags: Array.isArray(parsed.abnormal_flags) ? parsed.abnormal_flags : [],
          clinical_insight: parsed.clinical_insight || extracted.clinical_insight,
        };
      } catch (aiErr) {
        console.warn('[ai/analyze-result] OpenAI extraction fallback:', aiErr);
      }
    }

    const knowledgeLine = [
      `[Uploaded ${typeLabel}: ${fileName || 'Document'}]`,
      `Summary: ${extracted.summary}`,
      extracted.key_findings.length > 0 ? `Findings: ${extracted.key_findings.join('; ')}` : '',
      extracted.abnormal_flags.length > 0 ? `Flags: ${extracted.abnormal_flags.join('; ')}` : '',
      `Clinical Insight: ${extracted.clinical_insight}`,
    ]
      .filter(Boolean)
      .join(' | ');

    // Update ai_clinical_copilot_records case knowledge base
    const nowIso = new Date().toISOString();
    const { data: existingCopilot } = appointmentId
      ? await (supabaseAdmin as any)
          .from('ai_clinical_copilot_records')
          .select('*')
          .eq('appointment_id', appointmentId)
          .maybeSingle()
      : { data: null };

    const resultEntry = {
      result_id: resultId || null,
      result_type: resultType,
      file_name: fileName || 'Document',
      file_url: fileUrl,
      summary: extracted.summary,
      key_findings: extracted.key_findings,
      abnormal_flags: extracted.abnormal_flags,
      clinical_insight: extracted.clinical_insight,
      analyzed_at: nowIso,
    };

    if (existingCopilot?.id) {
      const existingSummary =
        existingCopilot.structured_summary && typeof existingCopilot.structured_summary === 'object'
          ? existingCopilot.structured_summary
          : {};
      const prevResults = Array.isArray(existingSummary.uploaded_results)
        ? existingSummary.uploaded_results
        : [];
      const prevSymptoms = Array.isArray(existingCopilot.extracted_symptoms)
        ? existingCopilot.extracted_symptoms
        : [];
      const prevMarkers = Array.isArray(existingCopilot.clinical_markers)
        ? existingCopilot.clinical_markers
        : [];
      const newMarkers = extracted.abnormal_flags.map((flag) => ({
        marker: flag,
        severity: 'Moderate',
        source: 'uploaded_result',
      }));

      await (supabaseAdmin as any)
        .from('ai_clinical_copilot_records')
        .update({
          transcript: mergeTranscript(existingCopilot.transcript, knowledgeLine),
          extracted_symptoms: Array.from(new Set([...prevSymptoms, ...extracted.key_findings])).slice(0, 20),
          clinical_markers: [...prevMarkers, ...newMarkers].slice(0, 20),
          structured_summary: {
            ...existingSummary,
            uploaded_results: [...prevResults, resultEntry],
          },
          updated_at: nowIso,
        })
        .eq('id', existingCopilot.id);
    } else if (appointmentId && resolvedDoctorId) {
      await (supabaseAdmin as any)
        .from('ai_clinical_copilot_records')
        .insert({
          appointment_id: appointmentId,
          patient_id: patientId,
          doctor_id: resolvedDoctorId,
          transcript: knowledgeLine,
          extracted_symptoms: extracted.key_findings.slice(0, 20),
          clinical_markers: extracted.abnormal_flags.map((flag) => ({
            marker: flag,
            severity: 'Moderate',
            source: 'uploaded_result',
          })),
          suggested_questions: [],
          structured_summary: {
            chief_complaint: extracted.summary,
            uploaded_results: [resultEntry],
            source_attribution: 'AI-extracted from patient uploaded care result',
          },
          doctor_approved: false,
        });
    }

    return NextResponse.json({
      success: true,
      analysis: extracted,
    });
  } catch (err: any) {
    console.error('[ai/analyze-result] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
