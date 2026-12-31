'use client';

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { ArrowLeft, Send, Clock, AlertCircle, Video, Loader2, Info, Hospital, Upload, X as CloseIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { calculateAge } from '@/utils/dateUtils';
import { FacilityReferralFlow } from '@/components/staff/FacilityReferralFlow';
import { UploadResultModal } from '@/components/appointments/UploadResultModal';

interface ChatSessionRoomProps {
    consultationId: string;
    maxDurationMinutes?: number;
    initialSession?: any;
    initialDoctor?: any;
    initialPatient?: any;
    isProvider?: boolean;
}

export const ChatSessionRoom: React.FC<ChatSessionRoomProps> = ({
    consultationId,
    maxDurationMinutes,
    initialSession,
    initialDoctor,
    initialPatient,
    isProvider: isProviderProp,
}) => {
    const { user } = useAuth();
    const router = useRouter();
    const [session, setSession] = useState<any>(initialSession || null);
    const [doctorProfile, setDoctorProfile] = useState<any>(initialDoctor || null);
    const [patientProfile, setPatientProfile] = useState<any>(initialPatient || null);
    const [messages, setMessages] = useState<any[]>([]);
    const [inputText, setInputText] = useState('');
    const [sendError, setSendError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [isEscalating, setIsEscalating] = useState(false);
    const [timeRemaining, setTimeRemaining] = useState<number>(0);
    const [messageCount, setMessageCount] = useState<number>(0);
    const [settings, setSettings] = useState<any>(null);
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const [isReferModalOpen, setIsReferModalOpen] = useState(false);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

    useEffect(() => {
        let active = true;

        async function initSession() {
            try {
                const { data: platformSettings } = await supabase.from('platform_settings').select('*').maybeSingle();
                if (active && platformSettings) setSettings(platformSettings);

                let currentSession = initialSession || null;
                let currentDoctor = initialDoctor || null;
                let currentPatient = initialPatient || null;

                if (!currentSession || !currentDoctor || !currentPatient) {
                    const { data: { session: authSession } } = await supabase.auth.getSession();
                    const res = await fetch(`/api/consultations/session?id=${encodeURIComponent(consultationId)}`, {
                        headers: authSession?.access_token
                            ? { Authorization: `Bearer ${authSession.access_token}` }
                            : {},
                        cache: 'no-store',
                    });
                    if (res.ok) {
                        const data = await res.json();
                        currentSession = data.consultation || currentSession;
                        currentDoctor = data.doctor || currentDoctor;
                        currentPatient = data.patient || currentPatient;
                    }
                }

                if (active) {
                    setSession(currentSession);
                    setDoctorProfile(currentDoctor);
                    setPatientProfile(currentPatient);
                }

                // Load existing messages
                const { data: initialMessages } = await supabase
                    .from('session_messages')
                    .select('*')
                    .eq('consultation_id', consultationId)
                    .order('created_at', { ascending: true });

                if (active && initialMessages) {
                    setMessages(initialMessages);
                    setMessageCount(
                        currentSession?.user_id
                            ? initialMessages.filter((m: any) => m.sender_id === currentSession.user_id).length
                            : 0
                    );
                }
            } catch (err) {
                console.error('[ChatSessionRoom] Init error:', err);
            } finally {
                if (active) setLoading(false);
            }
        }

        initSession();

        // Realtime subscription for messages (with deduplication)
        const channel = supabase
            .channel(`consultation_${consultationId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'session_messages',
                filter: `consultation_id=eq.${consultationId}`
            }, (payload) => {
                const newMsg: any = payload.new;
                setMessages((prev) => {
                    if (newMsg?.id && prev.some((m) => m.id === newMsg.id)) return prev;
                    return [...prev, newMsg];
                });
            })
            .subscribe();

        // Realtime subscription for consultation updates (escalation / end)
        const sessionChannel = supabase
            .channel(`session_update_${consultationId}`)
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'consultations',
                filter: `id=eq.${consultationId}`
            }, (payload) => {
                const updated: any = payload.new;
                setSession((prev: any) => ({ ...(prev || {}), ...updated }));
                if ((updated?.consultation_type || '').toLowerCase() === 'video') {
                    window.location.reload();
                }
            })
            .subscribe();

        return () => {
            active = false;
            supabase.removeChannel(channel);
            supabase.removeChannel(sessionChannel);
        };
    }, [consultationId, initialSession, initialDoctor, initialPatient, router]);

    useEffect(() => {
        const durationMins =
            (maxDurationMinutes && maxDurationMinutes > 0 ? maxDurationMinutes : 0) ||
            Number(session?.duration_minutes || 0) ||
            Number(settings?.chat_session_duration_minutes || 0) ||
            20;

        const isRunning = session?.status === 'in-progress' || session?.status === 'active';
        if (session?.started_at && isRunning) {
            const durationMs = durationMins * 60 * 1000;
            const endTime = new Date(session.started_at).getTime() + durationMs;

            const updateTimer = () => {
                const now = Date.now();
                const diff = Math.max(0, endTime - now);
                setTimeRemaining(diff);

                if (diff === 0) {
                    handleSessionExpire();
                }
            };

            updateTimer();
            const interval = setInterval(updateTimer, 1000);
            return () => clearInterval(interval);
        }
    }, [session?.started_at, session?.status, session?.duration_minutes, settings, maxDurationMinutes]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSessionExpire = async () => {
        if (!session || session.status === 'expired' || session.status === 'completed') return;
        try {
            const { data: { session: authSession } } = await supabase.auth.getSession();
            await fetch('/api/consultations/end', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
                },
                body: JSON.stringify({ id: consultationId, reason: 'expired' }),
            });
        } catch (err) {
            console.error('[ChatSessionRoom] Expire error:', err);
        }
        setSession((prev: any) => (prev ? { ...prev, status: 'expired' } : prev));
    };

    const sendMessage = async () => {
        const text = inputText.trim();
        const isAllowedStatus = session?.status === 'in-progress' || session?.status === 'active';
        if (!text || !isAllowedStatus || !user?.id) return;

        setSendError(null);

        if (user.id === session?.user_id && settings?.chat_message_limit && messageCount >= settings.chat_message_limit) {
            handleSessionExpire();
            return;
        }

        const { data: inserted, error } = await supabase
            .from('session_messages')
            .insert({
                consultation_id: consultationId,
                sender_id: user.id,
                content: text,
            })
            .select()
            .single();

        if (error) {
            console.error('[ChatSessionRoom] Failed to send message:', error);
            setSendError(error.message || 'Could not send message. Please try again.');
            return;
        }

        setInputText('');
        if (inserted) {
            setMessages((prev) => (prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]));
        }
        if (user.id === session?.user_id) {
            setMessageCount((prev) => prev + 1);
        }

        const isPatientSender = user.id === session?.user_id;
        const snippet = text.length > 100 ? text.substring(0, 97) + '...' : text;
        const recipientEmail = isPatientSender ? doctorProfile?.email : patientProfile?.email;
        const senderName = isPatientSender
            ? (patientProfile?.full_name || 'Your Patient')
            : (doctorProfile?.full_name || 'Your Doctor');

        if (recipientEmail) {
            fetch('/api/notifications/email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    recipientEmail,
                    senderName,
                    consultationId,
                    messageSnippet: snippet,
                }),
            }).catch((err) => console.error('Failed to trigger email notification:', err));
        }
    };

    const handleEscalateToVideo = async () => {
        if (isPatient || isEscalating) return;

        setIsEscalating(true);
        try {
            const { error } = await supabase
                .from('consultations')
                .update({ consultation_type: 'video' })
                .eq('id', consultationId);

            if (error) throw error;
            window.location.reload();
        } catch (err) {
            console.error('Failed to escalate:', err);
            alert('Failed to escalate to video call.');
        } finally {
            setIsEscalating(false);
        }
    };

    if (loading) return <div className="p-8 text-center flex-1">Loading Session...</div>;

    const isExpired = session?.status === 'expired' || session?.status === 'completed';
    const formatTime = (ms: number) => {
        const min = Math.floor(ms / 60000);
        const sec = Math.floor((ms % 60000) / 1000);
        return `${min}:${sec.toString().padStart(2, '0')}`;
    };

    const isPatient = isProviderProp !== undefined ? !isProviderProp : user?.id === session?.user_id;
    const doctorDisplayName = doctorProfile?.full_name
        ? (/^dr\.?\s|^nurse\s/i.test(doctorProfile.full_name)
            ? doctorProfile.full_name
            : doctorProfile.role === 'doctor'
            ? `Dr. ${doctorProfile.full_name}`
            : doctorProfile.full_name)
        : 'Specialist Consultation';
    const otherPartyName = isPatient
        ? doctorDisplayName
        : (patientProfile?.full_name || 'Patient');

    return (
        <div className="flex flex-col h-[calc(100vh-80px)] bg-slate-50 rounded-2xl overflow-hidden border border-border">
            {/* Header */}
            <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-10 gap-2">
                <div className="flex items-center gap-3 min-w-0">
                    <Link href={isPatient ? '/dashboard' : '/dashboard/doctor'} className="p-2 hover:bg-slate-100 rounded-full shrink-0">
                        <ArrowLeft size={20} className="text-slate-600" />
                    </Link>
                    <div className="min-w-0">
                        <h2 className="font-bold text-slate-800 truncate">{otherPartyName}</h2>
                        <p className="text-xs text-slate-500 capitalize">
                            {session?.consultation_type || 'chat'} Session • {session?.status || 'active'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 text-sm font-medium shrink-0">
                    {(session?.status === 'in-progress' || session?.status === 'active') && session?.started_at && (
                        <div className="flex items-center gap-1.5 text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full text-xs">
                            <Clock size={14} />
                            <span>{formatTime(timeRemaining)}</span>
                        </div>
                    )}
                    {isPatient && settings?.chat_message_limit && !isExpired && (
                        <div className="hidden sm:flex items-center gap-1.5 text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-full text-xs">
                            <span>{messageCount} / {settings.chat_message_limit} Messages</span>
                        </div>
                    )}

                    {!isPatient && !isExpired && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setIsInfoOpen(true)}
                                className="p-2 text-slate-500 hover:text-primary hover:bg-slate-100 rounded-full transition-colors relative"
                                title="Patient Medical Info"
                            >
                                <Info size={18} />
                                {(patientProfile?.known_conditions || patientProfile?.allergies) && (
                                    <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
                                )}
                            </button>
                            <button
                                onClick={() => setIsReferModalOpen(true)}
                                className="hidden sm:flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-full transition-all text-xs font-bold"
                                title="Issue Referral / Requisition"
                            >
                                <Hospital size={13} />
                                Refer
                            </button>
                            <button
                                onClick={handleEscalateToVideo}
                                disabled={isEscalating}
                                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full transition-all text-xs font-bold"
                            >
                                {isEscalating ? <Loader2 size={13} className="animate-spin" /> : <Video size={13} />}
                                Video
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Patient Info Drawer (Provider Only) */}
            {isInfoOpen && !isPatient && (
                <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-300">
                    <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" onClick={() => setIsInfoOpen(false)} />
                    <div className="relative w-full max-w-sm bg-white h-full shadow-2xl p-6 overflow-y-auto">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-xl font-bold text-slate-800">Patient Medical Info</h2>
                            <button onClick={() => setIsInfoOpen(false)} className="p-2 hover:bg-slate-100 rounded-full">
                                <CloseIcon size={20} className="text-slate-500" />
                            </button>
                        </div>

                        <div className="space-y-6">
                            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-slate-500 font-semibold uppercase mb-1">Full Name</p>
                                    <p className="font-bold text-slate-800">{patientProfile?.full_name || 'N/A'}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 font-semibold uppercase mb-1">Age</p>
                                    <p className="font-extrabold text-emerald-600 text-lg">
                                        {calculateAge(patientProfile?.date_of_birth) || 'N/A'} yrs
                                    </p>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-sm font-bold text-slate-800 mb-2">Known Conditions</h3>
                                {patientProfile?.known_conditions ? (
                                    <div className="flex flex-wrap gap-2">
                                        {String(patientProfile.known_conditions).split(',').map((item: string, i: number) => (
                                            <span key={i} className="px-3 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-lg border border-amber-100">
                                                {item.trim()}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-sm text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-dashed text-center">No conditions reported</p>
                                )}
                            </div>

                            <div>
                                <h3 className="text-sm font-bold text-slate-800 mb-2">Allergies</h3>
                                {patientProfile?.allergies ? (
                                    <div className="flex flex-wrap gap-2">
                                        {String(patientProfile.allergies).split(',').map((item: string, i: number) => (
                                            <span key={i} className="px-3 py-1 bg-red-50 text-red-700 text-xs font-bold rounded-lg border border-red-100">
                                                {item.trim()}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-sm text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-dashed text-center">No allergies reported</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && (
                    <div className="text-center text-sm text-slate-400 py-12">
                        Session is live. Send a message below to begin your consultation.
                    </div>
                )}
                {messages.map((msg, idx) => {
                    const isMe = msg.sender_id === user?.id;
                    return (
                        <div key={msg.id || idx} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                                isMe
                                    ? 'bg-emerald-600 text-white rounded-br-none'
                                    : 'bg-white border text-slate-800 rounded-bl-none'
                            }`}>
                                {msg.content}
                            </div>
                        </div>
                    );
                })}
                <div ref={messagesEndRef} />
            </div>

            {isExpired && (
                <div className="bg-amber-50 border-t border-amber-200 p-4 text-center">
                    <AlertCircle className="mx-auto text-amber-600 mb-2" size={24} />
                    <h3 className="font-bold text-amber-800">Session Ended</h3>
                    <p className="text-sm text-amber-700 mt-1">This consultation session has reached its limit and is now closed.</p>
                </div>
            )}

            {!isExpired && (
                <div className="bg-white border-t p-3 sm:p-4 space-y-2">
                    {sendError && (
                        <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                            {sendError}
                        </div>
                    )}
                    <div className="flex items-center gap-2 max-w-4xl mx-auto">
                        {isPatient && (
                            <button
                                type="button"
                                onClick={() => setIsUploadModalOpen(true)}
                                className="p-3 bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-primary rounded-xl transition-colors shrink-0"
                                title="Upload Clinical Results"
                            >
                                <Upload size={20} />
                            </button>
                        )}
                        <input
                            type="text"
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                            placeholder="Type your message..."
                            className="flex-1 bg-slate-100 border-transparent focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-xl px-4 py-3 text-sm transition-colors"
                        />
                        <button
                            onClick={sendMessage}
                            disabled={!inputText.trim()}
                            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white p-3 rounded-xl transition-colors shrink-0"
                        >
                            <Send size={20} />
                        </button>
                    </div>
                </div>
            )}

            {isReferModalOpen && session?.user_id && user?.id && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl relative p-6">
                        <button
                            onClick={() => setIsReferModalOpen(false)}
                            className="absolute top-6 right-6 p-1.5 hover:bg-slate-100 rounded-full text-slate-500"
                        >
                            <CloseIcon size={18} />
                        </button>
                        <FacilityReferralFlow
                            patientId={session.user_id}
                            doctorId={user.id}
                            callId={consultationId}
                            onSuccess={() => setIsReferModalOpen(false)}
                        />
                    </div>
                </div>
            )}

            {isUploadModalOpen && user?.id && (
                <UploadResultModal
                    isOpen={isUploadModalOpen}
                    onClose={() => setIsUploadModalOpen(false)}
                    patientId={user.id}
                    callId={consultationId}
                    onSuccess={() => setIsUploadModalOpen(false)}
                />
            )}
        </div>
    );
};
