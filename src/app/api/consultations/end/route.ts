import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { getOpenAI } from '@/lib/openai';
import {
  isCallConsultationType,
  mergeTranscript,
  toCallTypeEnum,
} from '@/lib/transcript-helpers';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const { id, reason, transcript, durationSeconds } = body || {};
    if (!id) {
      return NextResponse.json({ error: 'Session id is required' }, { status: 400 });
    }

    const [{ data: appointment }, { data: consultation }, { data: profile }] =
      await Promise.all([
        (supabaseAdmin as any)
          .from('appointments')
          .select('id, user_id, doctor_id, type, status')
          .eq('id', id)
          .maybeSingle(),
        (supabaseAdmin as any)
          .from('consultations')
          .select('id, user_id, doctor_id, consultation_type, status')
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

    const patientId = appointment?.user_id || consultation?.user_id || null;
    const providerId = appointment?.doctor_id || consultation?.doctor_id || null;
    const isAdmin = (profile?.role || auth.role) === 'admin';
    const isParticipant = auth.user.id === patientId || auth.user.id === providerId;

    if (!isParticipant && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const nextConsultStatus = reason === 'expired' ? 'expired' : 'completed';
    const rawType = (consultation?.consultation_type || appointment?.type || 'video').toLowerCase();
    const isCallType = isCallConsultationType(rawType);
    const cleanedTranscript = typeof transcript === 'string' ? transcript.trim() : '';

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

    // Save call transcript & optional AI call summary to telemedicine_calls
    if (isCallType && patientId) {
      tasks.push(
        (async () => {
          const { data: existingCall } = await (supabaseAdmin as any)
            .from('telemedicine_calls')
            .select('id, transcript, ai_summary, duration')
            .eq('id', id)
            .maybeSingle();

          const existingTranscript = (existingCall?.transcript || '').trim();
          const mergedTranscript = mergeTranscript(existingTranscript, cleanedTranscript);

          let aiSummary = existingCall?.ai_summary || null;
          let parsedSummary: any = null;
          if (mergedTranscript && mergedTranscript.length >= 20 && process.env.OPENAI_API_KEY) {
            try {
              const completion = await getOpenAI().chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                  {
                    role: 'system',
                    content:
                      'You are a medical AI assistant analyzing a Medlud video or audio consultation transcript. Return strictly JSON with keys: "case_summary" (string), "possible_diagnosis" (string), "consultation_description" (string), "extracted_symptoms" (string[]), "clinical_markers" (array of { "marker": string, "severity": "Critical"|"High"|"Moderate"|"Informational", "source": "patient_reported"|"ai_inferred" }), and "suggested_questions" (string[]). Never issue final diagnoses or prescriptions.',
                  },
                  { role: 'user', content: `Transcript:\n"${mergedTranscript.slice(0, 12000)}"` },
                ],
                response_format: { type: 'json_object' },
                temperature: 0.3,
              });
              const resultText = completion.choices[0]?.message?.content;
              if (resultText) {
                parsedSummary = JSON.parse(resultText);
                aiSummary = JSON.stringify({
                  case_summary: parsedSummary.case_summary || '',
                  possible_diagnosis: parsedSummary.possible_diagnosis || '',
                  consultation_description: parsedSummary.consultation_description || '',
                });
              }
            } catch (aiErr) {
              console.warn('[consultations/end] AI summary generation skipped:', aiErr);
            }
          }

          const callPayload: Record<string, any> = {
            id,
            patient_id: patientId,
            provider_id: providerId,
            channel_name: `medlud-session-${id}`,
            call_type: toCallTypeEnum(rawType),
            status: 'completed',
            duration:
              Number.isFinite(durationSeconds) && durationSeconds > 0
                ? Math.max(Math.round(durationSeconds), Number(existingCall?.duration || 0))
                : existingCall?.duration || null,
            transcript: mergedTranscript || null,
            ai_summary: aiSummary,
            updated_at: nowIso,
          };

          const { error: upsertErr } = await (supabaseAdmin as any)
            .from('telemedicine_calls')
            .upsert(callPayload, { onConflict: 'id' });

          if (upsertErr && /transcript/i.test(upsertErr.message || '')) {
            delete callPayload.transcript;
            await (supabaseAdmin as any)
              .from('telemedicine_calls')
              .upsert(callPayload, { onConflict: 'id' });
          } else if (upsertErr) {
            console.error('[consultations/end] telemedicine_calls upsert failed:', upsertErr);
          }

          if (aiSummary && appointment) {
            await (supabaseAdmin as any)
              .from('appointments')
              .update({ ai_summary: aiSummary })
              .eq('id', id);
          }

          // Persist structured AI knowledge record for both VIDEO and AUDIO consultations
          if (mergedTranscript && providerId && appointment) {
            try {
              const { data: existingCopilot } = await (supabaseAdmin as any)
                .from('ai_clinical_copilot_records')
                .select('id')
                .eq('appointment_id', id)
                .maybeSingle();

              const copilotPayload: Record<string, any> = {
                appointment_id: id,
                patient_id: patientId,
                doctor_id: providerId,
                transcript: mergedTranscript,
                extracted_symptoms: Array.isArray(parsedSummary?.extracted_symptoms)
                  ? parsedSummary.extracted_symptoms
                  : [],
                clinical_markers: Array.isArray(parsedSummary?.clinical_markers)
                  ? parsedSummary.clinical_markers
                  : [],
                suggested_questions: Array.isArray(parsedSummary?.suggested_questions)
                  ? parsedSummary.suggested_questions
                  : [],
                structured_summary: {
                  call_type: toCallTypeEnum(rawType),
                  chief_complaint: parsedSummary?.case_summary || 'Consultation recorded',
                  history_of_present_illness: parsedSummary?.consultation_description || '',
                  possible_diagnosis: parsedSummary?.possible_diagnosis || '',
                  source_attribution: 'AI-generated draft from live call transcript (requires doctor approval)',
                },
                updated_at: nowIso,
              };

              if (existingCopilot?.id) {
                await (supabaseAdmin as any)
                  .from('ai_clinical_copilot_records')
                  .update(copilotPayload)
                  .eq('id', existingCopilot.id);
              } else {
                await (supabaseAdmin as any)
                  .from('ai_clinical_copilot_records')
                  .insert({ ...copilotPayload, doctor_approved: false });
              }
            } catch (copilotErr) {
              console.warn('[consultations/end] ai_clinical_copilot_records sync skipped:', copilotErr);
            }
          }
        })()
      );
    }

    await Promise.allSettled(tasks);

    return NextResponse.json({
      success: true,
      status: nextConsultStatus,
      transcriptSaved: Boolean(cleanedTranscript),
    });
  } catch (err: any) {
    console.error('[consultations/end] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
