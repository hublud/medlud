'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAgora } from '@/hooks/useAgora';
import { LiveCallScreen } from './LiveCallScreen';
import { ConnectingScreen } from './ConnectingScreen';
import { ChatSessionRoom } from './ChatSessionRoom';
import { PostCallSummary } from './PostCallSummary';
import {
    Loader2,
    ArrowLeft,
    Clock,
    Bell,
    Video,
    Phone,
    MessageSquare,
    CheckCircle2,
    Play,
    AlertCircle,
    RefreshCw,
    Calendar,
} from 'lucide-react';
import Link from 'next/link';
import { parseAppointmentDate, formatAppointmentDateTime } from '@/utils/dateUtils';

function formatCountdownHHMM(msRemaining: number): string {
    const totalMinutes = Math.max(0, Math.ceil(msRemaining / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function formatReadableRemaining(msRemaining: number): string {
    const totalMinutes = Math.max(0, Math.ceil(msRemaining / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours === 0) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
    if (minutes === 0) return `${hours} hour${hours === 1 ? '' : 's'}`;
    return `${hours} hour${hours === 1 ? '' : 's'} ${minutes} minute${minutes === 1 ? '' : 's'}`;
}

interface UnifiedSessionRoomProps {
    consultationId: string;
}

export const UnifiedSessionRoom: React.FC<UnifiedSessionRoomProps> = ({ consultationId }) => {
    const [consultation, setConsultation] = useState<any>(null);
    const [appointmentInfo, setAppointmentInfo] = useState<any>(null);
    const [doctorProfile, setDoctorProfile] = useState<any>(null);
    const [patientProfile, setPatientProfile] = useState<any>(null);
    const [isProvider, setIsProvider] = useState<boolean>(false);
    const [userRole, setUserRole] = useState<string | null>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);

    const [loading, setLoading] = useState(true);
    const [verifyingPayment, setVerifyingPayment] = useState(false);
    const [paymentBanner, setPaymentBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [paymentRequired, setPaymentRequired] = useState<boolean>(false);
    const [forbiddenDetails, setForbiddenDetails] = useState<any>(null);
    const [maxDurationMinutes, setMaxDurationMinutes] = useState<number>(20);

    const [viewState, setViewState] = useState<'CONNECTING' | 'LIVE' | 'SUMMARY' | 'CHAT'>('CONNECTING');
    const [agoraDetails, setAgoraDetails] = useState<{ token: string; appId: string; channelName: string; uid: number } | null>(null);
    const [agoraError, setAgoraError] = useState<string | null>(null);

    const [providerStarted, setProviderStarted] = useState<boolean>(false);
    const [patientAcceptedJoin, setPatientAcceptedJoin] = useState<boolean>(false);
    const [startingSession, setStartingSession] = useState<boolean>(false);
    const [startError, setStartError] = useState<string | null>(null);
    const [showRescheduleForm, setShowRescheduleForm] = useState<boolean>(false);
    const [rescheduleDateTime, setRescheduleDateTime] = useState<string>('');
    const [rescheduleNote, setRescheduleNote] = useState<string>('');
    const [rescheduling, setRescheduling] = useState<boolean>(false);
    const [rescheduleFeedback, setRescheduleFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [wasWaitingForProvider, setWasWaitingForProvider] = useState<boolean>(false);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());
    const initDoneRef = useRef(false);

    const agora = useAgora(agoraDetails?.appId || null);

    // Tick every second for accurate countdown & 15-minute reminder banner
    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const staffRoles = ['doctor', 'nurse', 'midwife', 'admin', 'partner', 'mental-health', 'nurse-assistant'];
    const isStaff = isProvider || Boolean(userRole && staffRoles.includes(userRole));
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

    const initiateAgora = useCallback(async (cons: any) => {
        try {
            setAgoraError(null);
            const channelName =
      cons.channel_name ||
      (appointmentInfo?.consultation_link_id
        ? `medlud-link-${appointmentInfo.consultation_link_id}`
        : `medlud-session-${cons.id}`);
            const randomUid = Math.floor(Math.random() * 1000000);

            const response = await fetch('/api/agora-token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ channelName, uid: randomUid }),
            });
            const data = await response.json();

            if (!response.ok || !data.token) {
                throw new Error(data.details || data.error || 'Could not initialize call token.');
            }

            setAgoraDetails({
                token: data.token,
                appId: data.appId,
                channelName,
                uid: randomUid,
            });
        } catch (error: any) {
            console.error('Failed to initiate Agora:', error);
            setAgoraError(error?.message || 'Unable to connect to the call server. Please try again.');
        }
    }, []);

    const enterConsultationRoom = useCallback(
        (cons: any) => {
            if (!cons) return;
            if ((cons.consultation_type || '').toLowerCase() === 'chat') {
                setViewState('CHAT');
            } else {
                initiateAgora(cons);
            }
        },
        [initiateAgora]
    );

    const loadSessionFromServer = useCallback(async () => {
        const { data: { session: authSession } } = await supabase.auth.getSession();
        if (authSession?.user) {
            setCurrentUser(authSession.user);
        }

        const res = await fetch(`/api/consultations/session?id=${encodeURIComponent(consultationId)}`, {
            headers: authSession?.access_token
                ? { Authorization: `Bearer ${authSession.access_token}` }
                : {},
            cache: 'no-store',
        });

        const data = await res.json();

        if (res.status === 403 && data?.forbidden) {
            setForbiddenDetails(data.participants || null);
            return null;
        }

        if (!res.ok || !data?.exists) {
            return null;
        }

        setUserRole(data.viewerRole || null);
        setIsProvider(Boolean(data.isProvider));
        setDoctorProfile(data.doctor || null);
        setPatientProfile(data.patient || null);
        setAppointmentInfo(data.appointment || null);
        setMaxDurationMinutes(Number(data.durationMinutes) > 0 ? Number(data.durationMinutes) : 20);
        setPaymentRequired(Boolean(data.paymentRequired));
        setConsultation(data.consultation || null);

        return data;
    }, [consultationId]);

    // Initial load: verify Paystack return query params first (if any), then fetch session from server
    useEffect(() => {
        if (initDoneRef.current) return;
        initDoneRef.current = true;

        const run = async () => {
            try {
                // 1. If redirected straight from Paystack checkout, verify payment before loading the session
                if (typeof window !== 'undefined') {
                    const urlParams = new URLSearchParams(window.location.search);
                    const txRef =
                        urlParams.get('trxref') ||
                        urlParams.get('reference') ||
                        urlParams.get('tx_ref');
                    const paymentFlag = urlParams.get('payment');

                    if (paymentFlag === 'confirmed') {
                        setPaymentBanner({
                            type: 'success',
                            text: 'Payment confirmed! Your consultation session is booked and ready below.',
                        });
                        window.history.replaceState(
                            {},
                            '',
                            `/dashboard/telemedicine/session/${consultationId}`
                        );
                    } else if (paymentFlag === 'error') {
                        setPaymentBanner({
                            type: 'error',
                            text: 'We could not confirm your payment yet. If you were debited, wait a moment and refresh.',
                        });
                    } else if (txRef && (paymentFlag === 'verify' || urlParams.has('trxref') || urlParams.has('reference'))) {
                        setVerifyingPayment(true);
                        try {
                            const verifyRes = await fetch('/api/payments/verify', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ reference: txRef }),
                            });
                            const verifyData = await verifyRes.json();
                            if (!verifyRes.ok) {
                                setPaymentBanner({
                                    type: 'error',
                                    text:
                                        verifyData?.error ||
                                        'We could not confirm your payment yet. If you were debited, wait a moment and refresh.',
                                });
                            } else {
                                setPaymentBanner({
                                    type: 'success',
                                    text: 'Payment confirmed! Your consultation session is booked and ready below.',
                                });
                                window.history.replaceState(
                                    {},
                                    '',
                                    `/dashboard/telemedicine/session/${consultationId}`
                                );
                            }
                        } catch {
                            setPaymentBanner({
                                type: 'error',
                                text: 'Network error while confirming payment. Please refresh this page.',
                            });
                        } finally {
                            setVerifyingPayment(false);
                        }
                    }
                }

                // 2. Load session through RLS-proof authenticated endpoint
                const data = await loadSessionFromServer();
                if (!data || data.paymentRequired || !data.consultation) {
                    return;
                }

                const aptStatus = (data.appointment?.status || '').toLowerCase();
                const consStatus = (data.consultation?.status || '').toLowerCase();

                if (aptStatus === 'completed' || consStatus === 'completed') {
                    setViewState('SUMMARY');
                    setProviderStarted(true);
                    setPatientAcceptedJoin(true);
                    return;
                }

                const alreadyStarted = data.appointment
                    ? ['active', 'in_progress'].includes(aptStatus) || consStatus === 'in-progress'
                    : true;

                setProviderStarted(alreadyStarted);

                if (alreadyStarted) {
                    setPatientAcceptedJoin(true);
                    enterConsultationRoom(data.consultation);
                } else if (!data.isProvider) {
                    setWasWaitingForProvider(true);
                }
            } catch (err) {
                console.error('[UnifiedSessionRoom] Load error:', err);
            } finally {
                setLoading(false);
            }
        };

        run();
    }, [consultationId, loadSessionFromServer, enterConsultationRoom]);

    // Real-time + 5-second fallback polling so waiting patients unlock immediately when doctor/nurse starts
    useEffect(() => {
        if (!appointmentInfo?.id || providerStarted || paymentRequired) return;

        const syncStatus = async () => {
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                const res = await fetch(
                    `/api/consultations/session?id=${encodeURIComponent(appointmentInfo.id)}`,
                    {
                        headers: authSession?.access_token
                            ? { Authorization: `Bearer ${authSession.access_token}` }
                            : {},
                        cache: 'no-store',
                    }
                );
                if (!res.ok) return;
                const data = await res.json();
                if (data?.appointment) {
                    setAppointmentInfo(data.appointment);
                    const st = (data.appointment.status || '').toLowerCase();
                    if (st === 'active' || st === 'in_progress') {
                        setConsultation(data.consultation || consultation);
                        setProviderStarted(true);
                    } else if (st === 'completed') {
                        setViewState('SUMMARY');
                        setProviderStarted(true);
                    }
                }
            } catch {
                // ignore transient poll failures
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
                        syncStatus();
                    } else if (st === 'completed') {
                        setViewState('SUMMARY');
                        setProviderStarted(true);
                    }
                }
            )
            .subscribe();

        const poll = setInterval(syncStatus, 5000);

        return () => {
            supabase.removeChannel(channel);
            clearInterval(poll);
        };
    }, [appointmentInfo?.id, providerStarted, paymentRequired, consultation]);

    const handleProviderStartSession = async () => {
        if (!consultation) return;
        setStartingSession(true);
        setStartError(null);
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const res = await fetch('/api/consultations/start', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
                },
                body: JSON.stringify({ id: consultationId }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || 'Could not start the session.');
            }
            if (data.appointment) setAppointmentInfo(data.appointment);
            const updatedCons = data.consultation || consultation;
            setConsultation(updatedCons);
            setProviderStarted(true);
            setPatientAcceptedJoin(true);
            enterConsultationRoom(updatedCons);
        } catch (err: any) {
            console.error('Failed to start session:', err);
            setStartError(err?.message || 'Could not start session. Please try again.');
        } finally {
            setStartingSession(false);
        }
    };

    const handlePatientJoinStartedSession = () => {
        if (!consultation) return;
        setPatientAcceptedJoin(true);
        enterConsultationRoom(consultation);
    };

    const handleRescheduleSession = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!rescheduleDateTime) {
            setRescheduleFeedback({ type: 'error', text: 'Please select a new date and time.' });
            return;
        }
        setRescheduling(true);
        setRescheduleFeedback(null);
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const res = await fetch('/api/consultations/reschedule', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
                },
                body: JSON.stringify({
                    id: consultationId,
                    newDate: rescheduleDateTime,
                    note: rescheduleNote,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || 'Could not reschedule session.');
            }
            if (data.appointment) {
                setAppointmentInfo(data.appointment);
            }
            setShowRescheduleForm(false);
            setRescheduleNote('');
            setRescheduleFeedback({
                type: 'success',
                text: data.emailSent
                    ? 'Session rescheduled! The patient has been notified by email and in-app notification.'
                    : 'Session rescheduled and updated on the patient’s account.',
            });
        } catch (err: any) {
            setRescheduleFeedback({
                type: 'error',
                text: err?.message || 'Could not reschedule session.',
            });
        } finally {
            setRescheduling(false);
        }
    };

    const handleConnected = useCallback(() => {
        setViewState('LIVE');
    }, []);

    const handleAutoSaveTranscript = useCallback(
        async ({
            lines,
            durationSeconds,
            keepalive,
        }: {
            lines: string[];
            durationSeconds: number;
            keepalive?: boolean;
        }): Promise<boolean> => {
            if (!lines || lines.length === 0) return false;
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                const token = authSession?.access_token;
                if (!token) return false;

                const res = await fetch('/api/consultations/transcript', {
                    method: 'POST',
                    keepalive: Boolean(keepalive),
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        id: consultationId,
                        lines,
                        durationSeconds: Number.isFinite(durationSeconds)
                            ? Math.round(durationSeconds)
                            : undefined,
                    }),
                });
                return res.ok;
            } catch (err) {
                console.warn('Auto-save transcript failed:', err);
                return false;
            }
        },
        [consultationId]
    );

    const handleEndCall = useCallback(
        async (transcript?: string, durationSeconds?: number) => {
            await agora.leave();
            setViewState('SUMMARY');
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                await fetch('/api/consultations/end', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
                    },
                    body: JSON.stringify({
                        id: consultationId,
                        transcript: transcript?.trim() || '',
                        durationSeconds: Number.isFinite(durationSeconds) ? Math.round(durationSeconds!) : undefined,
                    }),
                });
            } catch (err) {
                console.error('Failed to end session on server:', err);
            }
        },
        [agora, consultationId]
    );

    const doctorDisplayName = doctorProfile?.full_name
        ? (/^dr\.?\s|^nurse\s/i.test(doctorProfile.full_name)
            ? doctorProfile.full_name
            : doctorProfile.role === 'doctor'
            ? `Dr. ${doctorProfile.full_name}`
            : doctorProfile.full_name)
        : 'your doctor / nurse';

    const patientDisplayName = patientProfile?.full_name || 'your patient';

    if (loading || verifyingPayment) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
                <Loader2 className="animate-spin text-primary" size={48} />
                <p className="text-text-secondary font-medium">
                    {verifyingPayment
                        ? 'Confirming your Paystack payment...'
                        : 'Loading your consultation session...'}
                </p>
            </div>
        );
    }

    if (paymentRequired) {
        return (
            <div className="max-w-lg mx-auto my-10 bg-white rounded-2xl shadow-xl border border-amber-200 p-6 sm:p-8 text-center space-y-5">
                {paymentBanner && (
                    <div
                        className={`rounded-xl p-3 text-xs sm:text-sm font-medium border ${
                            paymentBanner.type === 'error'
                                ? 'bg-red-50 border-red-200 text-red-700'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                    >
                        {paymentBanner.text}
                    </div>
                )}
                <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                    <AlertCircle size={32} />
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

        return (
            <div className="max-w-xl mx-auto my-12 bg-white rounded-2xl shadow-xl border border-border overflow-hidden p-6 md:p-8">
                <div className="flex items-center justify-center w-16 h-16 bg-red-100 rounded-full mx-auto mb-6">
                    <AlertCircle className="w-8 h-8 text-red-600" />
                </div>
                <h2 className="text-2xl font-bold text-center text-text-primary mb-3">
                    {forbiddenDetails ? 'Access Denied to Session' : 'Session Unavailable or Expired'}
                </h2>
                <p className="text-center text-text-secondary text-sm mb-6 leading-relaxed">
                    {forbiddenDetails
                        ? 'This telemedicine session exists, but your currently logged-in account does not have permission to access it.'
                        : 'This consultation session may have expired, been cancelled, or the link is no longer active.'}
                </p>

                {forbiddenDetails && (
                    <div className="bg-gray-50 p-4 rounded-xl border border-border mb-6 text-sm grid grid-cols-2 gap-4">
                        <div>
                            <p className="text-xs text-text-secondary">Patient</p>
                            <p className="font-semibold text-text-primary truncate">{forbiddenDetails.patientName}</p>
                        </div>
                        <div>
                            <p className="text-xs text-text-secondary">Provider</p>
                            <p className="font-semibold text-text-primary truncate">{forbiddenDetails.doctorName}</p>
                        </div>
                    </div>
                )}

                <div className="flex flex-col gap-3">
                    {forbiddenDetails && (
                        <button
                            onClick={handleLogout}
                            className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition"
                        >
                            Sign Out &amp; Log In with Correct Account
                        </button>
                    )}
                    <Link href={returnUrl} className="w-full">
                        <button className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-text-primary font-medium rounded-xl transition">
                            Return to Dashboard
                        </button>
                    </Link>
                </div>
            </div>
        );
    }

    // Waiting Room / Countdown / Doctor-Start vs Patient-Join Gate
    if (appointmentInfo && consultation && viewState !== 'SUMMARY') {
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
                <div className="max-w-lg mx-3 sm:mx-auto my-6 sm:my-8 bg-white rounded-3xl shadow-xl border border-border p-5 sm:p-8 text-center space-y-5 sm:space-y-6">
                    <div className="w-16 h-16 bg-emerald-50 text-primary rounded-2xl flex items-center justify-center mx-auto">
                        <TypeIcon size={30} />
                    </div>

                    {isWithin15Mins && (
                        <div className="flex items-center justify-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold">
                            <Bell size={16} className="shrink-0" />
                            <span>Reminder: Your session starts in less than 15 minutes!</span>
                        </div>
                    )}

                    {startError && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
                            {startError}
                        </div>
                    )}

                    {rescheduleFeedback && (
                        <div
                            className={`p-3 rounded-xl text-xs sm:text-sm border ${
                                rescheduleFeedback.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                        >
                            {rescheduleFeedback.text}
                        </div>
                    )}

                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider">
                            <Clock size={12} /> {isBeforeTime ? 'Scheduled Session' : 'Ready to Start'}
                        </span>
                        <h2 className="text-2xl font-extrabold text-text-primary">
                            {isBeforeTime
                                ? `Session starts in ${formatCountdownHHMM(remainingMs)}`
                                : 'Ready to start this session?'}
                        </h2>
                        <p className="text-sm text-text-secondary">
                            {isBeforeTime
                                ? `Scheduled for ${formatReadableRemaining(remainingMs)} from now. You can start it now or at the scheduled time — ${patientDisplayName} will be able to join automatically.`
                                : `Click Start Session below to open the room. ${patientDisplayName} will immediately see the Join Session button.`}
                        </p>
                    </div>

                    <div className="bg-gray-50 rounded-2xl border border-border p-4 text-left text-sm space-y-2">
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Patient</span>
                            <span className="font-semibold text-text-primary text-right">{patientDisplayName}</span>
                        </div>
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
                        <button
                            type="button"
                            onClick={() => {
                                setRescheduleFeedback(null);
                                setShowRescheduleForm((prev) => !prev);
                            }}
                            className="w-full py-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm"
                        >
                            <Calendar size={16} />
                            {showRescheduleForm ? 'Close Reschedule' : 'Reschedule Session'}
                        </button>
                        {showRescheduleForm && (
                            <form
                                onSubmit={handleRescheduleSession}
                                className="bg-gray-50 border border-border rounded-2xl p-4 text-left space-y-3"
                            >
                                <div>
                                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                                        New Date &amp; Time (WAT) *
                                    </label>
                                    <input
                                        type="datetime-local"
                                        required
                                        value={rescheduleDateTime}
                                        onChange={(e) => setRescheduleDateTime(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-border text-sm bg-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                                        Note to Patient (Optional)
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={rescheduleNote}
                                        onChange={(e) => setRescheduleNote(e.target.value)}
                                        placeholder="Briefly explain why you are rescheduling..."
                                        className="w-full px-3 py-2 rounded-xl border border-border text-sm bg-white"
                                    />
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowRescheduleForm(false)}
                                        className="flex-1 py-2.5 bg-white border border-border text-text-secondary font-medium rounded-xl text-xs hover:bg-gray-100"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={rescheduling}
                                        className="flex-[2] py-2.5 bg-primary hover:bg-primary/90 disabled:opacity-60 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                                    >
                                        {rescheduling ? <Loader2 size={14} className="animate-spin" /> : null}
                                        {rescheduling ? 'Updating...' : 'Confirm & Notify Patient'}
                                    </button>
                                </div>
                            </form>
                        )}
                        <Link href={returnUrl} className="w-full">
                            <button className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-text-primary font-medium rounded-xl transition text-sm">
                                Back to Dashboard
                            </button>
                        </Link>
                    </div>
                </div>
            );
        }

        // 2. Patient joined BEFORE doctor / nurse started the session
        if (!providerStarted && !isStaff) {
            return (
                <div className="max-w-lg mx-3 sm:mx-auto my-6 sm:my-8 bg-white rounded-3xl shadow-xl border border-border p-5 sm:p-8 text-center space-y-5 sm:space-y-6">
                    {paymentBanner && (
                        <div
                            className={`rounded-xl p-3 text-xs sm:text-sm font-medium border flex items-center justify-center gap-2 ${
                                paymentBanner.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                        >
                            {paymentBanner.type === 'success' && <CheckCircle2 size={16} className="shrink-0" />}
                            <span>{paymentBanner.text}</span>
                        </div>
                    )}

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
                            {isBeforeTime ? 'Session Confirmed' : 'Waiting Room'}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary">
                            {isBeforeTime
                                ? `This session hasn't started yet — it will start in ${formatCountdownHHMM(remainingMs)}`
                                : `Waiting for ${doctorDisplayName} to start the session`}
                        </h2>
                        <p className="text-sm text-text-secondary">
                            {isBeforeTime
                                ? `Time remaining: ${formatReadableRemaining(remainingMs)}. Once ${doctorDisplayName} starts the session at the scheduled time, the Join Session button below will unlock automatically.`
                                : `It's time for your consultation! Stay on this page — as soon as ${doctorDisplayName} clicks Start Session, you'll be able to join right away.`}
                        </p>
                    </div>

                    <div className="bg-gray-50 rounded-2xl border border-border p-4 text-left text-sm space-y-2">
                        <div className="flex justify-between gap-3">
                            <span className="text-text-secondary">Provider</span>
                            <span className="font-semibold text-text-primary text-right">{doctorDisplayName}</span>
                        </div>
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
                            disabled
                            className="w-full py-3.5 bg-gray-200 text-gray-500 font-bold rounded-xl cursor-not-allowed flex items-center justify-center gap-2 text-sm"
                        >
                            <Clock size={16} />
                            {isBeforeTime
                                ? `Join Session (Starts in ${formatCountdownHHMM(remainingMs)})`
                                : 'Join Session (Waiting for Provider to Start...)'}
                        </button>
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

        // 3. Provider JUST started the session while patient was waiting -> prominent Join Session button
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
                            {doctorDisplayName} has started the session!
                        </h2>
                        <p className="text-sm text-text-secondary">
                            Click below to join your {typeLabel.toLowerCase()} ({maxDurationMinutes} minutes).
                        </p>
                    </div>
                    <button
                        onClick={handlePatientJoinStartedSession}
                        className="w-full py-3.5 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-md shadow-primary/20"
                    >
                        <TypeIcon size={18} /> Join Session
                    </button>
                </div>
            );
        }
    }

    if (viewState === 'CHAT') {
        return (
            <ChatSessionRoom
                consultationId={consultationId}
                maxDurationMinutes={maxDurationMinutes}
                initialSession={consultation}
                initialDoctor={doctorProfile}
                initialPatient={patientProfile}
                isProvider={isStaff}
            />
        );
    }

    if (viewState === 'SUMMARY') {
        return (
            <PostCallSummary
                callId={consultationId}
                onReturnHome={() => {
                    window.location.href = returnUrl;
                }}
            />
        );
    }

    if (viewState === 'CONNECTING' && agoraDetails) {
        return (
            <ConnectingScreen
                onCancel={() => {
                    window.location.href = returnUrl;
                }}
                onConnected={handleConnected}
                channelName={agoraDetails.channelName}
                token={agoraDetails.token}
                uid={agoraDetails.uid}
                type={(consultation.consultation_type || '').toLowerCase() === 'video' ? 'VIDEO' : 'VOICE'}
                agora={agora}
            />
        );
    }

    if (viewState === 'LIVE') {
        return (
            <LiveCallScreen
                type={(consultation.consultation_type || '').toLowerCase() === 'video' ? 'VIDEO' : 'VOICE'}
                onEndCall={handleEndCall}
                onAutoSaveTranscript={handleAutoSaveTranscript}
                agora={agora}
                maxDurationMinutes={maxDurationMinutes}
                isProvider={isStaff}
                counterpartyName={isStaff ? patientDisplayName : doctorDisplayName}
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
