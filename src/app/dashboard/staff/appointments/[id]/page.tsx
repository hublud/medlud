'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Save, CheckCircle, Clock, User, AlertTriangle, FileText, Loader2, Sparkles, ListTodo } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { AISummaryCard } from '@/components/staff/AISummaryCard';
import { PrescriptionBuilder } from '@/components/staff/PrescriptionBuilder';
import { DoctorChat } from '@/components/staff/DoctorChat';
import { TransferCaseModal } from '@/components/staff/TransferCaseModal';
import { FacilityReferralFlow } from '@/components/staff/FacilityReferralFlow';
import { ReviewResultModal } from '@/components/staff/ReviewResultModal';
import { EscalateTelemedicineModal } from '@/components/staff/EscalateTelemedicineModal';
import { Appointment, Prescription, ChatMessage } from '@/types/appointment';
import { supabase } from '@/lib/supabase';
import {
    notifyPatientOfAppointmentEvent,
    notifyPatientOfNewMessage,
    notifyPatientOfPrescription
} from '@/utils/notifications';
import { notifyNewResponse, notifyPatientOfClaimedCase } from '@/lib/notifications';

export default function CaseReviewPage() {
    const params = useParams();
    const router = useRouter();
    const [appointment, setAppointment] = useState<Appointment | null>(null);
    const [loading, setLoading] = useState(true);
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
    const [doctorNotes, setDoctorNotes] = useState('');
    const [telemedicineCall, setTelemedicineCall] = useState<any>(null);
    const [reportFeedback, setReportFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [savingDraft, setSavingDraft] = useState(false);
    const [sendingReport, setSendingReport] = useState(false);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);
    const dummyUserRef = useRef<string | null>(null); // To store current user ID

    // Referral and Uploaded Results states
    const [clinicalTab, setClinicalTab] = useState<'PRESCRIPTION' | 'REFERRAL'>('PRESCRIPTION');
    
    // Follow-up states
    const [followUpType, setFollowUpType] = useState<'medication' | 'lab' | 'referral' | 'symptom' | 'pregnancy' | 'chronic_disease'>('symptom');
    const [followUpInterval, setFollowUpInterval] = useState<number>(3);
    const [followUpQuestions, setFollowUpQuestions] = useState<string>(
        'How are you feeling today compared to your consultation date?\nAre you experiencing any side effects?\nHave your symptoms improved?'
    );
    const [followUpChecklist, setFollowUpChecklist] = useState<string>('Check symptoms, Log wellness score');
    const [isAiLoading, setIsAiLoading] = useState(false);

    const [pendingResults, setPendingResults] = useState<any[]>([]);
    const [allUploadedResults, setAllUploadedResults] = useState<any[]>([]);
    const [copilotRecord, setCopilotRecord] = useState<any>(null);
    const [selectedResult, setSelectedResult] = useState<any>(null);
    const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

    useEffect(() => {
        if (params.id) {
            fetchCaseDetails(params.id as string);

            // Subscribe to new messages, live call transcripts, uploaded results & AI copilot updates
            const channel = supabase
                .channel(`appointment_chat:${params.id}`)
                .on(
                    'postgres_changes',
                    { event: 'INSERT', schema: 'public', table: 'messages', filter: `appointment_id=eq.${params.id}` },
                    (payload) => {
                        const newMsg = payload.new as ChatMessage;
                        setChatMessages(prev => {
                            if (prev.find(m => m.id === newMsg.id)) return prev;
                            // Clean up any optimistic version of this same message
                            const filtered = prev.filter(m => !(m.id.startsWith('temp-') && m.content === newMsg.content));
                            return [...filtered, newMsg];
                        });
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'telemedicine_calls', filter: `id=eq.${params.id}` },
                    (payload) => {
                        if (payload.new) {
                            setTelemedicineCall(payload.new);
                        }
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'ai_clinical_copilot_records', filter: `appointment_id=eq.${params.id}` },
                    (payload) => {
                        if (payload.new) {
                            setCopilotRecord(payload.new);
                        }
                    }
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'uploaded_medical_results' },
                    () => {
                        fetchPendingResults();
                    }
                )
                .subscribe();

            return () => {
                supabase.removeChannel(channel);
            };
        }
    }, [params.id]);

    // Polling fallback
    useEffect(() => {
        if (!params.id) return;
        
        const interval = setInterval(() => {
            fetchCaseDetails(params.id as string, true);
        }, 30000); // Poll every 30 seconds

        return () => clearInterval(interval);
    }, [params.id]);

    useEffect(() => {
        if (appointment?.user_id) {
            fetchPendingResults();
        }
    }, [appointment?.user_id]);

    const fetchPendingResults = async () => {
        if (!appointment?.user_id) return;
        const { data } = await (supabase as any)
            .from('uploaded_medical_results')
            .select(`
                *,
                patient:profiles(full_name),
                referral_request:referral_requests(request_type, clinical_notes)
            `)
            .eq('patient_id', appointment.user_id)
            .order('created_at', { ascending: false });

        const rows = data || [];
        setAllUploadedResults(rows);
        setPendingResults(rows.filter((r: any) => r.status === 'pending_review'));
    };

    const handleGetAiFollowUpRecommendations = async () => {
        if (!appointment) return;
        setIsAiLoading(true);
        try {
            const isPregnant = (appointment.patient as any)?.gender === 'female' && (appointment.patient as any)?.is_pregnant;
            const res = await fetch('/api/ai/follow-up-recommendations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    diagnosisNotes: doctorNotes,
                    treatmentInstructions: prescriptions.map(p => `${p.medication} ${p.dosage} ${p.frequency}`).join(', '),
                    symptoms: appointment.symptoms || appointment.description,
                    transcript: telemedicineCall?.transcript || undefined,
                    appointmentId: appointment.id,
                    patientId: appointment.user_id,
                    isPregnant,
                    knownConditions: (appointment.patient as any)?.known_conditions || ''
                })
            });
            const data = await res.json();
            if (data.success && data.data) {
                const rec = data.data;
                setFollowUpType(rec.followUpType || 'symptom');
                setFollowUpInterval(rec.intervalDays || 3);
                setFollowUpQuestions(rec.questions?.join('\n') || '');
                setFollowUpChecklist(rec.checklist?.join(', ') || '');
            } else {
                alert('Could not retrieve AI recommendations. Using defaults.');
            }
        } catch (e) {
            console.error('AI follow-up error:', e);
            alert('Could not retrieve AI recommendations. Using defaults.');
        } finally {
            setIsAiLoading(false);
        }
    };

    const fetchCaseDetails = async (id: string, isSilent = false) => {
        try {
            if (!isSilent) setLoading(true);
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            dummyUserRef.current = user?.id || null;
            if (user?.app_metadata?.role === 'admin') {
                setIsAdmin(true);
            }

            // Fetch Appointment - simplified query to avoid join issues
            const { data: aptData, error: aptError } = await supabase
                .from('appointments')
                .select('*')
                .eq('id', id)
                .single();

            if (aptError) {
                console.error('Error fetching case details (apt):', JSON.stringify(aptError, null, 2));
                throw aptError;
            }

            // Fetch Patient Profile separately
            let appointmentWithPatient = { ...aptData };
            if (aptData.user_id) {
                const { data: patientData, error: patientError } = await supabase
                    .from('profiles')
                    .select('full_name, date_of_birth, blood_group, gender')
                    .eq('id', aptData.user_id)
                    .single();

                if (patientData) {
                    (appointmentWithPatient as any).patient = patientData as any;
                }
                if (patientError) {
                    console.error('Patient profile fetch error:', JSON.stringify(patientError, null, 2));
                }
            }

            setAppointment(appointmentWithPatient as any);

            // Hydrate saved clinical notes, prescriptions & call transcript on first load (don't overwrite edits during silent polling)
            if (!isSilent && aptData.doctor_response) {
                setDoctorNotes(aptData.doctor_response);
            }

            if (!isSilent) {
                const { data: rxData } = await supabase
                    .from('prescriptions')
                    .select('*')
                    .eq('appointment_id', id);
                if (rxData && rxData.length > 0) {
                    setPrescriptions(rxData as any);
                }
            }

            const { data: callData } = await (supabase as any)
                .from('telemedicine_calls')
                .select('id, transcript, ai_summary, provider_notes, diagnosis_notes, duration, status')
                .eq('id', id)
                .maybeSingle();
            if (callData) {
                setTelemedicineCall(callData);
                if (!isSilent && !aptData.doctor_response && (callData.provider_notes || callData.diagnosis_notes)) {
                    setDoctorNotes(callData.provider_notes || callData.diagnosis_notes);
                }
            }

            const { data: copilotData } = await (supabase as any)
                .from('ai_clinical_copilot_records')
                .select('*')
                .eq('appointment_id', id)
                .maybeSingle();
            if (copilotData) {
                setCopilotRecord(copilotData);
            }

            // Fetch Messages
            const { data: msgData, error: msgError } = await supabase
                .from('messages')
                .select('*')
                .eq('appointment_id', id)
                .order('created_at', { ascending: true });

            if (msgError) console.error('Messages fetch error:', JSON.stringify(msgError, null, 2));
            setChatMessages(msgData as any || []);

        } catch (error: any) {
            console.error('Unexpected error in fetchCaseDetails:', JSON.stringify(error, null, 2));
        } finally {
            setLoading(false);
        }
    };

    const handleSendMessage = async (content: string) => {
        if (!dummyUserRef.current || !appointment) return;

        const optimisticMsg: ChatMessage = {
            id: `temp-${Date.now()}`,
            appointment_id: appointment.id,
            sender_id: dummyUserRef.current,
            role: 'DOCTOR',
            content: content,
            created_at: new Date().toISOString()
        };

        setChatMessages(prev => [...prev, optimisticMsg]);

        try {
            const { error } = await supabase
                .from('messages')
                .insert({
                    appointment_id: appointment.id,
                    sender_id: dummyUserRef.current,
                    role: 'DOCTOR',
                    content: content
                });

            if (error) {
                setChatMessages(prev => prev.filter(m => m.id !== optimisticMsg.id));
                throw error;
            }

            // Notify Patient of new message (Database & In-app)
            const { data: doctor } = await supabase.from('profiles').select('full_name').eq('id', dummyUserRef.current).single();
            await notifyPatientOfNewMessage(appointment.id, doctor?.full_name || 'Doctor', content);

            // Trigger Email Notification (Server Action)
            notifyNewResponse(appointment.id, 'DOCTOR', content);

        } catch (error: any) {
            console.error('Error sending message:', JSON.stringify(error, null, 2));
            alert('Failed to send message');
        }
    };

    const handleTransferCase = async (staffId: string) => {
        if (!appointment) return;

        try {
            const { error } = await supabase
                .from('appointments')
                .update({
                    doctor_id: staffId,
                    status: 'PENDING' // Ensure it's back to pending if it was in review
                })
                .eq('id', appointment.id);

            if (error) throw error;

            // Notify Patient of referral/transfer
            const { data: staff } = await supabase.from('profiles').select('full_name').eq('id', staffId).single();
            await notifyPatientOfAppointmentEvent(appointment.id, 'REASSIGNED', { doctorName: staff?.full_name || undefined });

            router.push('/dashboard/staff');
        } catch (err: any) {
            console.error('Transfer error:', JSON.stringify(err, null, 2));
            throw err;
        }
    };

    const [saving, setSaving] = useState(false);

    const handleSaveReport = async (completeAndNotify: boolean) => {
        if (!appointment) return;

        setReportFeedback(null);
        if (completeAndNotify) setSendingReport(true);
        else setSavingDraft(true);

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch('/api/consultations/save-report', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
                },
                body: JSON.stringify({
                    appointmentId: appointment.id,
                    doctorNotes,
                    prescriptions,
                    completeAndNotify,
                    followUp: completeAndNotify
                        ? {
                              enabled: true,
                              type: followUpType,
                              intervalDays: followUpInterval,
                              questions: followUpQuestions,
                              checklist: followUpChecklist,
                          }
                        : undefined,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || 'Could not save report.');
            }

            if (Array.isArray(data.prescriptions) && data.prescriptions.length > 0) {
                setPrescriptions(data.prescriptions);
            }

            if (completeAndNotify) {
                setAppointment((prev) => (prev ? { ...prev, status: 'COMPLETED', doctor_response: doctorNotes } : prev));
                setReportFeedback({
                    type: 'success',
                    text: data.emailSent
                        ? 'Clinical notes & prescriptions saved! The patient has been emailed with instructions to view their report.'
                        : 'Clinical notes & prescriptions saved and marked completed on the patient’s account.',
                });
            } else {
                setReportFeedback({
                    type: 'success',
                    text: 'Clinical notes & prescriptions saved.',
                });
            }
        } catch (error: any) {
            console.error('Error saving report:', error);
            setReportFeedback({
                type: 'error',
                text: error?.message || 'Failed to save clinical notes and prescriptions.',
            });
        } finally {
            setSavingDraft(false);
            setSendingReport(false);
        }
    };

    const handleCompleteCase = async () => handleSaveReport(true);

    const getPatientName = () => {
        if (appointment?.patient) {
            return `${appointment.patient.first_name} ${appointment.patient.last_name}`;
        }
        return 'Unknown';
    };

    const calculateAge = (dob: string | undefined): string => {
        if (!dob) return '--';
        try {
            const birthDate = new Date(dob);
            const today = new Date();
            let age = today.getFullYear() - birthDate.getFullYear();
            const m = today.getMonth() - birthDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
                age--;
            }
            return age.toString();
        } catch (e) {
            return '--';
        }
    };

    const handleClaimCase = async () => {
        if (!dummyUserRef.current || !appointment) return;

        try {
            const { error } = await supabase
                .from('appointments')
                .update({ doctor_id: dummyUserRef.current })
                .eq('id', appointment.id)
                .is('doctor_id', null);

            if (error) {
                alert('This case has already been claimed by another doctor.');
            } else {
                // Notify Patient (Internal)
                const { data: doctor } = await supabase.from('profiles').select('full_name').eq('id', dummyUserRef.current).single();
                await notifyPatientOfAppointmentEvent(appointment.id, 'REASSIGNED', {
                    doctorName: doctor?.full_name || undefined
                });

                // Trigger Email Notification (Server Action)
                notifyPatientOfClaimedCase(appointment.id);

                fetchCaseDetails(appointment.id);
            }
        } catch (err: any) {
            console.error('Claim error:', JSON.stringify(err, null, 2));
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="animate-spin text-emerald-600" size={32} />
            </div>
        );
    }

    if (!appointment) return <div className="p-8 text-center text-red-500">Appointment not found</div>;

    return (
        <div className="min-h-screen bg-gray-50/50 pb-20 animate-in fade-in duration-500">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
                        <Link href="/dashboard/staff" className="shrink-0">
                            <Button variant="outline" size="sm" className="rounded-full w-10 h-10 p-0 flex items-center justify-center">
                                <ArrowLeft size={18} />
                            </Button>
                        </Link>
                        <div className="min-w-0">
                            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex flex-wrap items-center gap-2 break-words">
                                {appointment.title}
                                <span className="text-xs sm:text-sm font-medium px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 border border-orange-200 uppercase">
                                    {appointment.priority} PRIORITY
                                </span>
                            </h1>
                            <p className="text-gray-500 text-xs sm:text-sm flex flex-wrap items-center gap-1.5 mt-1">
                                <User size={14} className="shrink-0" /> {getPatientName()} • Case ID: #{appointment.id.slice(0, 8)}...
                            </p>
                        </div>
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto">
                        <Link href={`/dashboard/staff/emr/${appointment.user_id}`} className="w-full sm:w-auto">
                            <Button variant="outline" size="sm" className="w-full sm:w-auto text-emerald-600 hover:bg-emerald-50 border-emerald-100 font-bold transition-all justify-center">
                                <FileText size={16} className="mr-1.5" /> View EMR Profile
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* Pending Medical Results Alert Banner */}
                {pendingResults.length > 0 && (
                    <div className="bg-gradient-to-br from-amber-50 to-orange-100/50 border border-amber-200 rounded-3xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in slide-in-from-top-2 duration-300">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 bg-amber-100 text-amber-800 rounded-xl flex items-center justify-center shrink-0">
                                <FileText size={20} />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-900 text-sm">New Medical Results Awaiting Clinical Review</h3>
                                <p className="text-xs text-slate-600 mt-0.5">Patient has uploaded {pendingResults.length} new test result(s) from external or partnered visits.</p>
                            </div>
                        </div>
                        <Button 
                            size="sm" 
                            className="bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold"
                            onClick={() => {
                                setSelectedResult(pendingResults[0]);
                                setIsReviewModalOpen(true);
                            }}
                        >
                            Review Document
                        </Button>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Left Column: Patient Info & Chat */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Patient Summary Card */}
                        <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
                            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                                <FileText size={20} className="text-emerald-600" /> Case Details
                            </h2>
                            <p className="text-gray-700 leading-relaxed mb-4">
                                {appointment.description || appointment.symptoms}
                            </p>
                            <div className="flex flex-wrap gap-2 mb-4">
                                {appointment.symptoms?.split(',').map((s, i) => (
                                    <span key={i} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium">
                                        {s.trim()}
                                    </span>
                                ))}
                            </div>
                            <div className="grid grid-cols-2 gap-4 text-sm border-t border-gray-100 pt-4">
                                <div>
                                    <span className="block text-gray-400 text-xs uppercase tracking-wider">Patient Age</span>
                                    <span className="font-semibold text-gray-900">{calculateAge((appointment.patient as any)?.date_of_birth)}</span>
                                </div>
                                <div>
                                    <span className="block text-gray-400 text-xs uppercase tracking-wider">Blood Group</span>
                                    <span className="font-semibold text-gray-900">{(appointment.patient as any)?.blood_group || '--'}</span>
                                </div>
                            </div>
                        </div>

                        {/* Consultation Chat (Chat only) or Call Session & Transcript (Video/Audio/Voice) */}
                        {['video', 'audio', 'voice', 'call'].includes((appointment.type || '').toLowerCase()) ? (
                            <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <h3 className="text-base font-bold text-gray-900">
                                        {(appointment.type || '').toLowerCase() === 'video' ? 'Video' : 'Audio'} Consultation Session &amp; Transcript
                                    </h3>
                                    <Link href={`/dashboard/telemedicine/session/${appointment.id}`} className="w-full sm:w-auto">
                                        <Button size="sm" className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white">
                                            {['active', 'in_progress'].includes((appointment.status || '').toLowerCase())
                                                ? `Join ${(appointment.type || '').toLowerCase() === 'video' ? 'Video' : 'Audio'} Call`
                                                : `Start ${(appointment.type || '').toLowerCase() === 'video' ? 'Video' : 'Audio'} Session`}
                                        </Button>
                                    </Link>
                                </div>
                                <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-sm space-y-1">
                                    <div className="text-xs font-bold text-gray-500 uppercase">Patient&apos;s Booking Reason</div>
                                    <p className="text-gray-800">{appointment.symptoms || appointment.description || 'No initial reason provided.'}</p>
                                </div>
                                <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-sm space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2">
                                            Call Transcript
                                            {telemedicineCall?.status === 'active' && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold normal-case">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                    Live auto-saving
                                                </span>
                                            )}
                                        </span>
                                        {telemedicineCall?.duration ? (
                                            <span className="text-[11px] font-medium text-gray-500">
                                                Duration: {Math.floor(telemedicineCall.duration / 60)}m {telemedicineCall.duration % 60}s
                                            </span>
                                        ) : null}
                                    </div>
                                    {telemedicineCall?.transcript ? (
                                        <p className="text-gray-800 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto bg-white p-3 rounded-lg border border-gray-200/70">
                                            {telemedicineCall.transcript}
                                        </p>
                                    ) : chatMessages.length > 0 ? (
                                        <p className="text-gray-700 text-xs leading-relaxed whitespace-pre-wrap">
                                            {chatMessages.map((m) => `${m.role}: ${m.content}`).join('\n')}
                                        </p>
                                    ) : (
                                        <p className="text-gray-500 text-xs">
                                            Call transcript auto-saves here during and after live audio/video sessions when microphone speech recognition is enabled (Chrome/Edge recommended).
                                        </p>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <DoctorChat messages={chatMessages} onSendMessage={handleSendMessage} />
                        )}

                        {/* Uploaded Patient Care Results & AI Findings */}
                        {allUploadedResults.length > 0 && (
                            <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                        <FileText size={18} className="text-emerald-600" />
                                        Uploaded Care Results ({allUploadedResults.length})
                                    </h3>
                                </div>
                                <div className="space-y-3">
                                    {allUploadedResults.map((res: any) => {
                                        const aiEntry = Array.isArray(copilotRecord?.structured_summary?.uploaded_results)
                                            ? copilotRecord.structured_summary.uploaded_results.find(
                                                  (u: any) => u.result_id === res.id || u.file_name === res.file_name
                                              )
                                            : null;
                                        return (
                                            <div key={res.id} className="p-4 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                                            {String(res.result_type || 'result').replace(/_/g, ' ')}
                                                        </span>
                                                        <span
                                                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                                                res.status === 'reviewed'
                                                                    ? 'bg-emerald-100 text-emerald-800'
                                                                    : 'bg-amber-100 text-amber-800'
                                                            }`}
                                                        >
                                                            {res.status === 'reviewed' ? 'Reviewed' : 'Pending Review'}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <a
                                                            href={res.file_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="text-xs font-semibold text-emerald-700 hover:underline"
                                                        >
                                                            Open File
                                                        </a>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-xs font-bold"
                                                            onClick={() => {
                                                                setSelectedResult(res);
                                                                setIsReviewModalOpen(true);
                                                            }}
                                                        >
                                                            {res.status === 'reviewed' ? 'View Review' : 'Review Document'}
                                                        </Button>
                                                    </div>
                                                </div>
                                                <p className="text-xs font-semibold text-gray-800 truncate">
                                                    {res.file_name || 'Uploaded Medical Result'}
                                                </p>
                                                {aiEntry?.summary && (
                                                    <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-950 space-y-1">
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1">
                                                            <Sparkles size={11} /> AI Result Summary
                                                        </p>
                                                        <p className="leading-relaxed">{aiEntry.summary}</p>
                                                    </div>
                                                )}
                                                {res.doctor_review_notes && (
                                                    <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-100 p-2.5 rounded-lg">
                                                        <strong>Doctor Review:</strong> {res.doctor_review_notes}
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right Column: AI Analysis & Tools */}
                    <div className="space-y-6">
                        {/* AI Summary */}
                        <AISummaryCard
                            consultationText={`${appointment.description || appointment.symptoms || ''} ${telemedicineCall?.transcript || ''} ${copilotRecord?.transcript || ''} ${chatMessages.map(m => m.content).join(' ')}`}
                        />

                        {/* Clinical Actions */}
                        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
                            <div className="flex border-b border-slate-100 mb-4 pb-2">
                                <button
                                    onClick={() => setClinicalTab('PRESCRIPTION')}
                                    className={`flex-1 text-center py-2 text-xs font-bold transition-all border-b-2 ${clinicalTab === 'PRESCRIPTION' ? 'border-emerald-600 text-emerald-600' : 'border-transparent text-slate-400'}`}
                                >
                                    Prescription Builder
                                </button>
                                <button
                                    onClick={() => setClinicalTab('REFERRAL')}
                                    className={`flex-1 text-center py-2 text-xs font-bold transition-all border-b-2 ${clinicalTab === 'REFERRAL' ? 'border-emerald-600 text-emerald-600' : 'border-transparent text-slate-400'}`}
                                >
                                    Referrals & Lab Requests
                                </button>
                            </div>

                            {clinicalTab === 'PRESCRIPTION' ? (
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm font-medium text-gray-700 mb-1 block">Clinical Notes / Diagnosis</label>
                                        <textarea
                                            className="w-full border border-gray-200 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                                            rows={4}
                                            placeholder="Enter your diagnosis and internal notes..."
                                            value={doctorNotes}
                                            onChange={(e) => setDoctorNotes(e.target.value)}
                                        ></textarea>
                                    </div>

                                    <PrescriptionBuilder
                                        value={prescriptions}
                                        onChange={setPrescriptions}
                                        appointmentId={appointment.id}
                                    />

                                    {reportFeedback && (
                                        <div
                                            className={`p-3 rounded-xl text-xs font-medium border flex items-start gap-2 ${
                                                reportFeedback.type === 'success'
                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                    : 'bg-red-50 border-red-200 text-red-700'
                                            }`}
                                        >
                                            {reportFeedback.type === 'success' ? (
                                                <CheckCircle size={15} className="shrink-0 mt-0.5 text-emerald-600" />
                                            ) : (
                                                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-500" />
                                            )}
                                            <span>{reportFeedback.text}</span>
                                        </div>
                                    )}

                                    <div className="pt-3 border-t border-gray-100 flex flex-col gap-2.5">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => handleSaveReport(false)}
                                            disabled={savingDraft || sendingReport}
                                            className="w-full rounded-xl flex items-center justify-center gap-2 font-semibold"
                                        >
                                            {savingDraft ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                                            {savingDraft ? 'Saving...' : 'Save Notes & Prescription'}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="primary"
                                            onClick={() => handleSaveReport(true)}
                                            disabled={savingDraft || sendingReport}
                                            className="w-full rounded-xl flex items-center justify-center gap-2 font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                                        >
                                            {sendingReport ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle size={15} />}
                                            {sendingReport ? 'Saving & Notifying Patient...' : 'Save & Send Report to Patient'}
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <FacilityReferralFlow
                                    patientId={appointment.user_id!}
                                    doctorId={dummyUserRef.current!}
                                    appointmentId={appointment.id}
                                    onSuccess={() => setClinicalTab('PRESCRIPTION')}
                                />
                            )}
                        </div>

                        {/* Smart Follow-Up Scheduler Card */}
                        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-4">
                            <h3 className="text-sm font-bold text-gray-900 flex items-center justify-between">
                                <span className="flex items-center gap-2">
                                    <ListTodo size={18} className="text-emerald-600" />
                                    Smart Follow-Up Planner
                                </span>
                                <button
                                    type="button"
                                    onClick={handleGetAiFollowUpRecommendations}
                                    disabled={isAiLoading}
                                    className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 px-2 py-1 rounded-lg flex items-center gap-1 transition-all disabled:opacity-60 cursor-pointer"
                                >
                                    <Sparkles size={12} className={isAiLoading ? 'animate-pulse' : ''} />
                                    {isAiLoading ? 'Analyzing...' : 'AI Suggest'}
                                </button>
                            </h3>
                            
                            <div className="space-y-3">
                                <div>
                                    <label className="text-xs font-bold text-slate-700 block mb-1">Follow-Up Type</label>
                                    <select
                                        value={followUpType}
                                        onChange={(e) => setFollowUpType(e.target.value as any)}
                                        className="w-full text-xs border border-gray-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                    >
                                        <option value="symptom">Symptom Follow-Up</option>
                                        <option value="medication">Medication Follow-Up</option>
                                        <option value="lab">Lab Follow-Up</option>
                                        <option value="referral">Referral Follow-Up</option>
                                        <option value="pregnancy">Maternal/Pregnancy Follow-Up</option>
                                        <option value="chronic_disease">Chronic Disease Follow-Up</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-700 block mb-1">Interval (Days from now)</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={60}
                                        value={followUpInterval}
                                        onChange={(e) => setFollowUpInterval(parseInt(e.target.value) || 3)}
                                        className="w-full text-xs border border-gray-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                    />
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-700 block mb-1">Checklist Items (Comma-separated)</label>
                                    <input
                                        type="text"
                                        value={followUpChecklist}
                                        onChange={(e) => setFollowUpChecklist(e.target.value)}
                                        placeholder="e.g. Confirm meds, Log vitals"
                                        className="w-full text-xs border border-gray-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                    />
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-700 block mb-1">Questions (One per line)</label>
                                    <textarea
                                        value={followUpQuestions}
                                        onChange={(e) => setFollowUpQuestions(e.target.value)}
                                        rows={3}
                                        className="w-full text-xs border border-gray-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                        placeholder="Enter check-up questions..."
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <TransferCaseModal
                isOpen={isTransferModalOpen}
                onClose={() => setIsTransferModalOpen(false)}
                onTransfer={handleTransferCase}
                currentDoctorId={dummyUserRef.current || undefined}
            />

            <EscalateTelemedicineModal
                isOpen={isEscalateModalOpen}
                onClose={() => setIsEscalateModalOpen(false)}
                patientId={appointment.user_id!}
                patientName={getPatientName()}
                patientEmail={(appointment.patient as any)?.email}
                doctorId={dummyUserRef.current!}
                doctorName={appointment.doctor?.full_name || 'Doctor'}
                onSuccess={() => {
                    fetchCaseDetails(appointment.id);
                }}
            />

            {selectedResult && (
                <ReviewResultModal
                    isOpen={isReviewModalOpen}
                    onClose={() => setIsReviewModalOpen(false)}
                    result={selectedResult}
                    doctorId={dummyUserRef.current!}
                    appointmentId={appointment.id}
                    onSuccess={() => {
                        fetchPendingResults();
                        fetchCaseDetails(appointment.id);
                    }}
                />
            )}
        </div>
    );
}
