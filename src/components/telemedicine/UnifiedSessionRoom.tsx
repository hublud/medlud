'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAgora } from '@/hooks/useAgora';
import { LiveCallScreen } from './LiveCallScreen';
import { ConnectingScreen } from './ConnectingScreen';
import { ChatSessionRoom } from './ChatSessionRoom';
import { PostCallSummary } from './PostCallSummary';
import { Loader2, ArrowLeft, Clock, Bell, Video, Phone, MessageSquare, CheckCircle2, Play, AlertCircle, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { parseAppointmentDate, formatAppointmentDateTime } from '@/utils/dateUtils';

function formatCountdownHHMM(msRemaining: number): string {
    const totalMinutes = Math.max(0, Math.ceil(msRemaining / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

interface UnifiedSessionRoomProps {
    consultationId: string;
}

export const UnifiedSessionRoom: React.FC<UnifiedSessionRoomProps> = ({ consultationId }) => {
    const [consultation, setConsultation] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [viewState, setViewState] = useState<'CONNECTING' | 'LIVE' | 'SUMMARY' | 'CHAT'>('CONNECTING');
    const [agoraDetails, setAgoraDetails] = useState<{ token: string; appId: string; channelName: string; uid: number } | null>(null);
    const [agoraError, setAgoraError] = useState<string | null>(null);
    const [userRole, setUserRole] = useState<string | null>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [diagnosticDetails, setDiagnosticDetails] = useState<any>(null);
    const [fetchError, setFetchError] = useState<any>(null);
    const [paymentRequired, setPaymentRequired] = useState<boolean>(false);
    const [maxDurationMinutes, setMaxDurationMinutes] = useState<number>(20);
    const [appointmentInfo, setAppointmentInfo] = useState<any>(null);
    const [providerStarted, setProviderStarted] = useState<boolean>(false);
    const [patientAcceptedJoin, setPatientAcceptedJoin] = useState<boolean>(false);
    const [startingSession, setStartingSession] = useState<boolean>(false);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());
    const [wasWaitingForProvider, setWasWaitingForProvider] = useState<boolean>(false);
    
    const agora = useAgora(agoraDetails?.appId || null);

    // Tick every second for accurate countdown & 15-minute reminder banner
    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const isStaff = userRole && ['doctor', 'nurse', 'midwife', 'admin', 'partner', 'mental-health', 'nurse-assistant'].includes(userRole);
    const hasFacilityStaff = Boolean(currentUser?.facility_staff);
    const returnUrl = hasFacilityStaff
        ? '/saas/dashboard/telemedicine'
        : userRole === 'doctor'
        ? '/dashboard/doctor'
        : userRole === 'nurse' || userRole === 'midwife'
        ? '/dashboard/nurse'
        : isStaff
        ? '/dashboard/staff'
        : '/dashboard';

    useEffect(() => {
        const fetchConsultationAndRole = async () => {
            try {
                // Fetch user role
                let resolvedRole: string | null = null;
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data: profile } = await supabase
                        .from('profiles')
                        .select('role, full_name, email')
                        .eq('id', user.id)
                        .single();
                    if (profile) {
                        resolvedRole = profile.role;
                        setUserRole(profile.role);
                        setCurrentUser({ ...user, profile });
                    } else {
                        setCurrentUser(user);
                    }
                }

                // Check linked appointment for payment confirmation, schedule & doctor's service duration
                const { data: linkedAppointment } = await (supabase as any)
                    .from('appointments')
                    .select('id, status, payment_status, service_id, duration_minutes, date, type, doctor_id')
                    .eq('id', consultationId)
                    .maybeSingle();

                let alreadyStarted = true; // default true for legacy consultations without an appointment row
                if (linkedAppointment) {
                    setAppointmentInfo(linkedAppointment);
                    const aptStatus = (linkedAppointment.status || '').toLowerCase();
                    const payStatus = (linkedAppointment.payment_status || '').toLowerCase();
                    if (aptStatus === 'awaiting_payment' || payStatus === 'unpaid') {
                        setPaymentRequired(true);
                        setLoading(false);
                        return;
                    }
                    alreadyStarted = ['active', 'in_progress', 'completed'].includes(aptStatus);
                    setProviderStarted(alreadyStarted);
                    const staffRoles = ['doctor', 'nurse', 'midwife', 'admin', 'partner', 'mental-health', 'nurse-assistant'];
                    const viewerIsStaff = Boolean(resolvedRole && staffRoles.includes(resolvedRole));
                    if (alreadyStarted && !viewerIsStaff) {
                        setPatientAcceptedJoin(true);
                    } else if (!alreadyStarted && !viewerIsStaff) {
                        setWasWaitingForProvider(true);
                    }
                } else {
                    setProviderStarted(true);
                    setPatientAcceptedJoin(true);
                }

                // Fetch consultation
                const { data, error } = await supabase
                    .from('consultations')
                    .select('*')
                    .eq('id', consultationId)
                    .single();

                if (error) {
                    console.error('❌ [UnifiedSessionRoom] Error fetching consultation:', error);
                    setFetchError(error);

                    // Trigger server-side diagnostic lookup
                    try {
                        const res = await fetch(`/api/consultations/check?id=${consultationId}`);
                        const diag = await res.json();
                        setDiagnosticDetails(diag);
                    } catch (diagErr) {
                        console.error('Error fetching diagnostics:', diagErr);
                    }
                }

                if (data) {
                    // Resolve session duration from consultation -> appointment -> doctor's pricing list -> default 20 min
                    let resolvedDuration = Number((data as any).duration_minutes || linkedAppointment?.duration_minutes || 0);
                    if ((!resolvedDuration || resolvedDuration <= 0) && linkedAppointment?.service_id) {
                        const { data: svc } = await (supabase as any)
                            .from('provider_services')
                            .select('duration_minutes')
                            .eq('id', linkedAppointment.service_id)
                            .maybeSingle();
                        if (svc?.duration_minutes && Number(svc.duration_minutes) > 0) {
                            resolvedDuration = Number(svc.duration_minutes);
                        }
                    }
                    if (!resolvedDuration || resolvedDuration <= 0) resolvedDuration = 20;
                    setMaxDurationMinutes(resolvedDuration);

                    setConsultation(data);
                    if (alreadyStarted) {
                        if ((data.consultation_type || '').toLowerCase() === 'chat') {
                            setViewState('CHAT');
                        } else {
                            // For VIDEO or VOICE, initiate Agora token generation
                            initiateAgora(data);
                        }
                    }
                }
            } catch (err: any) {
                console.error('Error fetching session data:', err);
                setFetchError(err);
            } finally {
                setLoading(false);
            }
        };

        fetchConsultationAndRole();
    }, [consultationId]);

    // Real-time + fallback polling so patients see immediately when doctor/nurse starts the session
    useEffect(() => {
        if (!appointmentInfo?.id || providerStarted) return;

        const syncStatus = async () => {
            const { data } = await (supabase as any)
                .from('appointments')
                .select('id, status, payment_status, date, type, duration_minutes')
                .eq('id', appointmentInfo.id)
                .maybeSingle();
            if (data) {
                setAppointmentInfo((prev: any) => ({ ...prev, ...data }));
                const st = (data.status || '').toLowerCase();
                if (st === 'active' || st === 'in_progress') {
                    setProviderStarted(true);
                }
            }
        };

        const channel = supabase
            .channel(`session_start_${appointmentInfo.id}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'appointments', filter: `id=eq.${appointmentInfo.id}` },
                (payload) => {
                    const updated: any = payload.new;
                    if (!updated) return;
                    setAppointmentInfo((prev: any) => ({ ...prev, ...updated }));
                    const st = (updated.status || '').toLowerCase();
                    if (st === 'active' || st === 'in_progress') {
                        setProviderStarted(true);
                    }
                }
            )
            .subscribe();

        const poll = setInterval(syncStatus, 10000);

        return () => {
            supabase.removeChannel(channel);
            clearInterval(poll);
        };
    }, [appointmentInfo?.id, providerStarted]);

    const enterConsultationRoom = (cons: any) => {
        if (!cons) return;
        if (cons.consultation_type === 'chat' || cons.consultation_type === 'CHAT') {
            setViewState('CHAT');
        } else {
            initiateAgora(cons);
        }
    };

    const handleProviderStartSession = async () => {
        if (!consultation) return;
        setStartingSession(true);
        try {
            await Promise.all([
                supabase.from('consultations').update({ status: 'active' }).eq('id', consultationId),
                supabase.from('appointments').update({ status: 'ACTIVE', updated_at: new Date().toISOString() }).eq('id', consultationId),
            ]);
            setAppointmentInfo((prev: any) => (prev ? { ...prev, status: 'ACTIVE' } : prev));
            setProviderStarted(true);
            setPatientAcceptedJoin(true);
            enterConsultationRoom(consultation);
        } catch (err) {
            console.error('Failed to start session:', err);
        } finally {
            setStartingSession(false);
        }
    };

    const handlePatientJoinStartedSession = () => {
        if (!consultation) return;
        setPatientAcceptedJoin(true);
        enterConsultationRoom(consultation);
    };

    const initiateAgora = async (cons: any) => {
        try {
            setAgoraError(null);
            const channelName = cons.channel_name || `medlud-session-${cons.id}`;
            const randomUid = Math.floor(Math.random() * 1000000);

            const response = await fetch('/api/agora-token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ channelName, uid: randomUid })
            });
            const data = await response.json();

            if (!response.ok || !data.token) {
                throw new Error(data.details || data.error || 'Could not initialize call token.');
            }

            setAgoraDetails({
                token: data.token,
                appId: data.appId,
                channelName: channelName,
                uid: randomUid
            });
        } catch (error: any) {
            console.error('Failed to initiate Agora:', error);
            setAgoraError(error?.message || 'Unable to connect to the call server. Please try again.');
        }
    };

    const handleConnected = async () => {
        setViewState('LIVE');
        // Update both consultation and appointment status to active/ACTIVE
        await Promise.all([
            supabase.from('consultations').update({ status: 'active' }).eq('id', consultationId),
            supabase.from('appointments').update({ status: 'ACTIVE' }).eq('id', consultationId)
        ]);
    };

    const handleEndCall = async (transcript: string) => {
        await agora.leave();
        setViewState('SUMMARY');
        
        // Update both consultation and appointment status to completed/COMPLETED
        await Promise.all([
            supabase.from('consultations').update({ status: 'completed' }).eq('id', consultationId),
            supabase.from('appointments').update({ status: 'COMPLETED' }).eq('id', consultationId)
        ]);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh]">
                <Loader2 className="animate-spin text-primary mb-4" size={48} />
                <p className="text-text-secondary">Loading your consultation session...</p>
            </div>
        );
    }

    if (paymentRequired) {
        return (
            <div className="max-w-lg mx-auto my-10 bg-white rounded-2xl shadow-xl border border-amber-200 p-6 sm:p-8 text-center space-y-5">
                <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                    <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                </div>
                <div className="space-y-2">
                    <h2 className="text-xl font-bold text-text-primary">Payment Confirmation Required</h2>
                    <p className="text-sm text-text-secondary">
                        This consultation session will unlock as soon as payment is confirmed. Please complete payment from your appointment details page.
                    </p>
                </div>
                <div className="flex flex-col gap-3">
                    <Link href={`/dashboard/appointments/${consultationId}`} className="w-full">
                        <button className="w-full py-3 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl transition">
                            Go to Appointment &amp; Complete Payment
                        </button>
                    </Link>
                    <Link href={returnUrl} className="w-full">
                        <button className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-text-primary font-medium rounded-xl transition">
                            Back to Dashboard
                        </button>
                    </Link>
                </div>
            </div>
        );
    }

    if (!consultation) {
        const handleLogout = async () => {
            await supabase.auth.signOut();
            window.location.href = '/login';
        };

        const isPermissionDenied = fetchError && 
            (fetchError.code === 'PGRST116' || fetchError.status === 406 || fetchError.status === 403) && 
            diagnosticDetails?.exists;

        return (
            <div className="max-w-xl mx-auto my-12 bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="p-6 md:p-8">
                    <div className="flex items-center justify-center w-16 h-16 bg-red-100 dark:bg-red-950/30 rounded-full mx-auto mb-6">
                        <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    
                    <h2 className="text-2xl font-bold text-center text-zinc-900 dark:text-zinc-50 mb-3">
                        {isPermissionDenied ? 'Access Denied to Session' : 'Session Unavailable or Expired'}
                    </h2>
                    
                    <p className="text-center text-zinc-500 dark:text-zinc-400 text-sm mb-6 leading-relaxed">
                        {isPermissionDenied 
                            ? "This telemedicine session exists, but your currently logged-in account does not have permission to access it."
                            : "This consultation session may have expired, been completed, or the session link is no longer active."}
                    </p>

                    {/* Diagnostic Panels */}
                    <div className="space-y-4 mb-8 text-sm">
                        {/* Logged in User Card */}
                        <div className="bg-zinc-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-xs font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block mb-2">
                                Currently Logged In
                            </span>
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                                        {currentUser?.profile?.full_name || 'Guest User'}
                                    </p>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                        {currentUser?.email || 'No email associated'}
                                    </p>
                                </div>
                                <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 uppercase">
                                    {currentUser?.profile?.role || 'Guest'}
                                </span>
                            </div>
                        </div>

                        {/* Assigned Participants Card (if exists) */}
                        {diagnosticDetails?.exists && (
                            <div className="bg-zinc-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-xs font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block mb-3">
                                    Assigned Session Participants
                                </span>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-xs text-zinc-400 dark:text-zinc-500">Patient (Required)</p>
                                        <p className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                            {diagnosticDetails.patientName}
                                        </p>
                                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                                            {diagnosticDetails.patientEmail}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-zinc-400 dark:text-zinc-500">Doctor (Required)</p>
                                        <p className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                            {diagnosticDetails.doctorName}
                                        </p>
                                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                                            {diagnosticDetails.doctorEmail}
                                        </p>
                                    </div>
                                </div>
                                <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-between text-xs text-zinc-500 dark:text-zinc-400">
                                    <span>Type: <span className="font-medium text-zinc-800 dark:text-zinc-200 uppercase">{diagnosticDetails.consultationType}</span></span>
                                    <span>Status: <span className="font-medium text-zinc-800 dark:text-zinc-200 uppercase">{diagnosticDetails.status}</span></span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col gap-3">
                        {isPermissionDenied && (
                            <button
                                onClick={handleLogout}
                                className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition duration-150 shadow-sm"
                            >
                                Sign Out & Log In with Correct Account
                            </button>
                        )}
                        <Link href={returnUrl} className="w-full">
                            <button className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-medium rounded-xl border border-zinc-200 dark:border-zinc-700 transition duration-150">
                                Return to Telemedicine Dashboard
                            </button>
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // Waiting Room / Countdown / Doctor-Start vs Patient-Join Gate
    if (appointmentInfo && consultation) {
        const parsedScheduled = parseAppointmentDate(appointmentInfo.date);
        const scheduledMs = parsedScheduled ? parsedScheduled.getTime() : null;
        const hasValidSchedule = scheduledMs !== null && !Number.isNaN(scheduledMs);
        const remainingMs = hasValidSchedule ? scheduledMs - nowMs : 0;
        const isBeforeTime = hasValidSchedule && remainingMs > 0;
        const isWithin15Mins = hasValidSchedule && remainingMs > 0 && remainingMs <= 15 * 60 * 1000;
        const sessionType = (consultation.consultation_type || appointmentInfo.type || 'video').toLowerCase();
        const typeLabel =
            sessionType === 'video' ? 'Video Consultation' :
            sessionType === 'audio' || sessionType === 'voice' ? 'Voice Consultation' :
            'Chat Consultation';
        const formattedSchedule = hasValidSchedule
            ? formatAppointmentDateTime(appointmentInfo.date, { includeWeekday: true, includeTimezone: true })
            : 'Scheduled';

        const TypeIcon = sessionType === 'video' ? Video : sessionType === 'chat' ? MessageSquare : Phone;

        // 1. Doctor / Nurse has NOT started the session yet
        if (!providerStarted && isStaff) {
            return (
                <div className="max-w-lg mx-auto my-8 bg-white rounded-3xl shadow-xl border border-border p-6 sm:p-8 text-center space-y-6">
                    <div className="w-16 h-16 bg-emerald-50 text-primary rounded-2xl flex items-center justify-center mx-auto">
                        <TypeIcon size={30} />
                    </div>

                    {isWithin15Mins && (
                        <div className="flex items-center justify-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold">
                            <Bell size={16} className="shrink-0" />
                            <span>Reminder: Your session starts in less than 15 minutes!</span>
                        </div>
                    )}

                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider">
                            <Clock size={12} /> {isBeforeTime ? 'Scheduled Session' : 'Ready to Start'}
                        </span>
                        <h2 className="text-2xl font-extrabold text-text-primary">
                            {isBeforeTime
                                ? `Session will begin in (${formatCountdownHHMM(remainingMs)})`
                                : 'Ready to start this session?'}
                        </h2>
                        <p className="text-sm text-text-secondary">
                            The patient will be able to join automatically once you start the session.
                        </p>
                    </div>

                    <div className="bg-gray-50 rounded-2xl border border-border p-4 text-left text-sm space-y-2">
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Type</span>
                            <span className="font-semibold text-text-primary">{typeLabel}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Date &amp; Time</span>
                            <span className="font-semibold text-text-primary text-right">{formattedSchedule}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Duration</span>
                            <span className="font-semibold text-text-primary">{maxDurationMinutes} minutes</span>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <button
                            onClick={handleProviderStartSession}
                            disabled={startingSession}
                            className="w-full py-3.5 bg-primary hover:bg-primary/90 disabled:opacity-60 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-md shadow-primary/20"
                        >
                            {startingSession ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
                            {startingSession ? 'Starting Session...' : isBeforeTime ? 'Start Session Now' : 'Start Session'}
                        </button>
                        <Link href={returnUrl} className="w-full">
                            <button className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-text-primary font-medium rounded-xl transition text-sm">
                                Back to Dashboard
                            </button>
                        </Link>
                    </div>
                </div>
            );
        }

        // 2. Patient joined BEFORE provider started the session
        if (!providerStarted && !isStaff) {
            return (
                <div className="max-w-lg mx-auto my-8 bg-white rounded-3xl shadow-xl border border-border p-6 sm:p-8 text-center space-y-6">
                    <div className="w-16 h-16 bg-emerald-50 text-primary rounded-2xl flex items-center justify-center mx-auto">
                        <Clock size={30} className={isBeforeTime ? '' : 'animate-pulse'} />
                    </div>

                    {isWithin15Mins && (
                        <div className="flex items-center justify-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold">
                            <Bell size={16} className="shrink-0" />
                            <span>Reminder: Your session begins in less than 15 minutes!</span>
                        </div>
                    )}

                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider">
                            {isBeforeTime ? 'Upcoming Session' : 'Waiting Room'}
                        </span>
                        <h2 className="text-2xl font-extrabold text-text-primary">
                            {isBeforeTime
                                ? `Session will begin in (${formatCountdownHHMM(remainingMs)})`
                                : 'Waiting for your doctor / nurse to start the session'}
                        </h2>
                        <p className="text-sm text-text-secondary">
                            {isBeforeTime
                                ? 'Please stay on this page or return at your appointment time. Your doctor / nurse will start the session and you can join right away.'
                                : 'It is time for your consultation! Your doctor / nurse will start the session shortly — this page updates automatically.'}
                        </p>
                    </div>

                    <div className="bg-gray-50 rounded-2xl border border-border p-4 text-left text-sm space-y-2">
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Type</span>
                            <span className="font-semibold text-text-primary">{typeLabel}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Date &amp; Time</span>
                            <span className="font-semibold text-text-primary text-right">{formattedSchedule}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Duration</span>
                            <span className="font-semibold text-text-primary">{maxDurationMinutes} minutes</span>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <Link href={`/dashboard/appointments/${consultationId}`} className="w-full">
                            <button className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-text-primary font-semibold rounded-xl transition text-sm">
                                View Appointment Details
                            </button>
                        </Link>
                        <Link href={returnUrl} className="w-full inline-flex items-center justify-center gap-1.5 text-sm text-text-secondary hover:text-primary transition">
                            <ArrowLeft size={14} /> Back to Dashboard
                        </Link>
                    </div>
                </div>
            );
        }

        // 3. Provider JUST started the session while patient was waiting -> let patient click Join Session
        if (providerStarted && !isStaff && wasWaitingForProvider && !patientAcceptedJoin) {
            return (
                <div className="max-w-lg mx-auto my-8 bg-white rounded-3xl shadow-xl border border-emerald-200 p-6 sm:p-8 text-center space-y-6">
                    <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
                        <CheckCircle2 size={32} />
                    </div>
                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase tracking-wider">
                            Session Live
                        </span>
                        <h2 className="text-2xl font-extrabold text-text-primary">
                            Your doctor / nurse has started the session!
                        </h2>
                        <p className="text-sm text-text-secondary">
                            Click below to join your {typeLabel.toLowerCase()} ({maxDurationMinutes} minutes).
                        </p>
                    </div>
                    <button
                        onClick={handlePatientJoinStartedSession}
                        className="w-full py-3.5 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-md shadow-primary/20"
                    >
                        <TypeIcon size={18} /> Join Session Now
                    </button>
                </div>
            );
        }
    }

    if (viewState === 'CHAT') {
        return <ChatSessionRoom consultationId={consultationId} maxDurationMinutes={maxDurationMinutes} />;
    }

    if (viewState === 'SUMMARY') {
        return (
            <PostCallSummary 
                callId={consultationId} // Usually mapped to call_id, but here we use consultationId context
                onReturnHome={() => window.location.href = returnUrl} 
            />
        );
    }

    if (viewState === 'CONNECTING' && agoraDetails) {
        return (
            <ConnectingScreen
                onCancel={() => window.location.href = returnUrl}
                onConnected={handleConnected}
                channelName={agoraDetails.channelName}
                token={agoraDetails.token}
                uid={agoraDetails.uid}
                type={consultation.consultation_type === 'video' || consultation.consultation_type === 'VIDEO' ? 'VIDEO' : 'VOICE'}
                agora={agora}
            />
        );
    }

    if (viewState === 'LIVE') {
        return (
            <LiveCallScreen
                type={consultation.consultation_type === 'video' || consultation.consultation_type === 'VIDEO' ? 'VIDEO' : 'VOICE'}
                onEndCall={handleEndCall}
                agora={agora}
                maxDurationMinutes={maxDurationMinutes}
            />
        );
    }

    if (agoraError) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-5 px-4">
                <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center border border-red-200">
                    <AlertCircle size={32} />
                </div>
                <div className="space-y-2 max-w-md">
                    <h2 className="text-xl font-bold text-text-primary">Could Not Start Call Room</h2>
                    <p className="text-sm text-text-secondary">{agoraError}</p>
                </div>
                <div className="flex flex-wrap gap-3 justify-center">
                    <button
                        onClick={() => initiateAgora(consultation)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl transition"
                    >
                        <RefreshCw size={16} /> Retry
                    </button>
                    <Link href={returnUrl}>
                        <button className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-primary font-medium rounded-xl transition">
                            Back to Dashboard
                        </button>
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <Loader2 className="animate-spin text-primary mb-4" size={48} />
            <p className="text-text-secondary">Preparing your {consultation.consultation_type} session...</p>
        </div>
    );
};
