import { supabaseAdmin } from '@/lib/supabase';
import { formatAppointmentDateTime } from '@/utils/dateUtils';

export interface KnowledgeBaseOptions {
  maxCalls?: number;
  maxChars?: number;
  excludeAppointmentId?: string;
}

function parseSummaryObject(raw: any): string {
  if (!raw) return '';
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (obj && typeof obj === 'object') {
      const parts: string[] = [];
      if (obj.case_summary) parts.push(`Summary: ${obj.case_summary}`);
      if (obj.possible_diagnosis) parts.push(`Possible diagnosis: ${obj.possible_diagnosis}`);
      if (obj.consultation_description) parts.push(`Details: ${obj.consultation_description}`);
      if (parts.length > 0) return parts.join(' | ');
    }
  } catch {
    // Plain text fallback
  }
  return String(raw).trim();
}

/**
 * Builds a concise, patient-scoped knowledge block from completed/active VIDEO and AUDIO
 * consultation transcripts, AI summaries, doctor clinical notes, and AI copilot records.
 * Strictly scoped to `patientId` to prevent cross-patient data leakage.
 */
export async function getPatientTranscriptKnowledge(
  patientId: string,
  options: KnowledgeBaseOptions = {}
): Promise<string> {
  if (!patientId) return '';

  const maxCalls = options.maxCalls ?? 5;
  const maxChars = options.maxChars ?? 4500;
  const excludeId = options.excludeAppointmentId || null;

  try {
    const [{ data: calls }, { data: copilotRecords }, { data: uploadedResults }] = await Promise.all([
      (supabaseAdmin as any)
        .from('telemedicine_calls')
        .select('id, call_type, transcript, ai_summary, provider_notes, diagnosis_notes, duration, status, updated_at, created_at')
        .eq('patient_id', patientId)
        .order('updated_at', { ascending: false })
        .limit(maxCalls + (excludeId ? 1 : 0)),
      (supabaseAdmin as any)
        .from('ai_clinical_copilot_records')
        .select('appointment_id, transcript, extracted_symptoms, structured_summary, doctor_approved, updated_at')
        .eq('patient_id', patientId)
        .order('updated_at', { ascending: false })
        .limit(maxCalls),
      (supabaseAdmin as any)
        .from('uploaded_medical_results')
        .select('id, result_type, file_name, doctor_review_notes, status, created_at, referral_request:referral_requests(appointment_id, request_type, clinical_notes)')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    const filteredCalls = (Array.isArray(calls) ? calls : [])
      .filter((c: any) => (!excludeId || c.id !== excludeId))
      .filter((c: any) =>
        Boolean(
          (c.transcript && String(c.transcript).trim()) ||
            (c.ai_summary && String(c.ai_summary).trim()) ||
            (c.provider_notes && String(c.provider_notes).trim()) ||
            (c.diagnosis_notes && String(c.diagnosis_notes).trim())
        )
      )
      .slice(0, maxCalls);

    const filteredCopilot = (Array.isArray(copilotRecords) ? copilotRecords : []).filter(
      (r: any) => (!excludeId || r.appointment_id !== excludeId)
    );

    const copilotByApt = new Map<string, any>();
    for (const rec of filteredCopilot) {
      if (rec.appointment_id && !copilotByApt.has(rec.appointment_id)) {
        copilotByApt.set(rec.appointment_id, rec);
      }
    }

    if (filteredCalls.length === 0 && filteredCopilot.length === 0 && (!uploadedResults || uploadedResults.length === 0)) {
      return '';
    }

    // Attach appointment dates for clarity (single batched query)
    const ids = Array.from(
      new Set<string>([
        ...filteredCalls.map((c: any) => c.id),
        ...filteredCopilot.map((r: any) => r.appointment_id).filter(Boolean),
      ])
    );

    const aptDateMap = new Map<string, string>();
    if (ids.length > 0) {
      const { data: apts } = await (supabaseAdmin as any)
        .from('appointments')
        .select('id, date, type')
        .in('id', ids);
      for (const a of apts || []) {
        if (a?.id && a?.date) {
          aptDateMap.set(a.id, a.date);
        }
      }
    }

    const sections: string[] = [];
    let usedChars = 0;

    for (const call of filteredCalls) {
      if (usedChars >= maxChars) break;
      const modeLabel = (call.call_type || '').toUpperCase() === 'VIDEO' ? 'Video Consultation' : 'Audio Consultation';
      const rawDate = aptDateMap.get(call.id) || call.updated_at || call.created_at;
      const dateLabel = rawDate ? formatAppointmentDateTime(rawDate) : 'Recent session';
      const lines: string[] = [`- ${modeLabel} (${dateLabel}):`];

      const summaryText = parseSummaryObject(call.ai_summary);
      if (summaryText) {
        lines.push(`  AI Summary: ${summaryText.slice(0, 500)}`);
      }

      const doctorNotes = (call.provider_notes || call.diagnosis_notes || '').trim();
      if (doctorNotes) {
        lines.push(`  Doctor Notes/Diagnosis: ${doctorNotes.slice(0, 500)}`);
      }

      const copilot = copilotByApt.get(call.id);
      if (copilot && Array.isArray(copilot.extracted_symptoms) && copilot.extracted_symptoms.length > 0) {
        lines.push(`  Recorded Symptoms: ${copilot.extracted_symptoms.join(', ').slice(0, 250)}`);
      }

      const transcriptText = (call.transcript || copilot?.transcript || '').trim();
      if (transcriptText) {
        const remainingForTranscript = Math.max(250, Math.min(1200, maxChars - usedChars - lines.join('\n').length));
        const excerpt =
          transcriptText.length > remainingForTranscript
            ? `${transcriptText.slice(transcriptText.length - remainingForTranscript)}`
            : transcriptText;
        lines.push(`  Transcript:\n${excerpt}`);
      }

      const block = lines.join('\n');
      if (usedChars + block.length > maxChars && sections.length > 0) break;
      sections.push(block);
      usedChars += block.length;
    }

    // Include AI-analyzed uploaded care/lab results & doctor reviews
    const resultInsights: string[] = [];
    for (const rec of filteredCopilot) {
      const list = rec?.structured_summary?.uploaded_results;
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item?.summary) {
            resultInsights.push(
              `- Uploaded ${String(item.result_type || 'result').replace(/_/g, ' ')} (${item.file_name || 'Document'}): ${item.summary}${
                item.clinical_insight ? ` | Insight: ${item.clinical_insight}` : ''
              }`
            );
          }
        }
      }
    }
    for (const res of Array.isArray(uploadedResults) ? uploadedResults : []) {
      if (res?.doctor_review_notes) {
        resultInsights.push(
          `- Reviewed ${String(res.result_type || 'result').replace(/_/g, ' ')} (${res.file_name || 'Document'}): Doctor review: ${res.doctor_review_notes}`
        );
      }
    }

    if (resultInsights.length > 0 && usedChars < maxChars) {
      sections.push('UPLOADED CARE / LAB / SCAN RESULTS:\n' + resultInsights.slice(0, 6).join('\n'));
    }

    if (sections.length === 0) return '';

    return [
      'MEDLUD CONSULTATION TRANSCRIPT KNOWLEDGE BASE (this patient’s own video & audio consultations):',
      ...sections,
      'Use this history strictly as personalized context for this patient. Do not claim to diagnose or prescribe; encourage consulting a clinician for medical decisions or worsening symptoms.',
    ].join('\n');
  } catch (err) {
    console.warn('[ai-knowledge] Failed to load consultation transcript knowledge:', err);
    return '';
  }
}

/**
 * Fetches the current appointment's saved call transcript if one exists.
 */
export async function getAppointmentTranscript(appointmentId: string): Promise<string> {
  if (!appointmentId) return '';
  try {
    const { data } = await (supabaseAdmin as any)
      .from('telemedicine_calls')
      .select('transcript')
      .eq('id', appointmentId)
      .maybeSingle();
    return (data?.transcript || '').trim();
  } catch {
    return '';
  }
}
