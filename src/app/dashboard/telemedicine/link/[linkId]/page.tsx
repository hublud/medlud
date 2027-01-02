'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAgora } from '@/hooks/useAgora';
import { ConnectingScreen } from '@/components/telemedicine/ConnectingScreen';
import { LiveCallScreen } from '@/components/telemedicine/LiveCallScreen';
import { PostCallSummary } from '@/components/telemedicine/PostCallSummary';
import { Loader2, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';

export default function DoctorLinkSessionPage() {
    const params = useParams();
    const linkId = Array.isArray(params.linkId) ? params.linkId[0] : (params.linkId as string);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [linkData, setLinkData] = useState<any>(null);
    const [appointmentId, setAppointmentId] = useState<string | null>(null);
    const [viewState, setViewState] = useState<'CONNECTING' | 'LIVE' | 'SUMMARY'>('CONNECTING');
    const [agoraDetails, setAgoraDetails] = useState<{
        token: string;
        appId: string;
        channelName: string;
        uid: number;
    } | null>(null);
    const [agoraError, setAgoraError] = useState<string | null>(null);
    const initDoneRef = useRef(false);

    const agora = useAgora(agoraDetails?.appId || null);

    const initiateAgora = useCallback(async (id: string) => {
        try {
            setAgoraError(null);
            const channelName = `medlud-link-${id}`;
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
        } catch (err: any) {
            console.error('Failed to initiate Agora for link:', err);
            setAgoraError(err?.message || 'Unable to connect to the call server.');
        }
    }, []);

    useEffect(() => {
        if (!linkId || initDoneRef.current) return;
        initDoneRef.current = true;

        const run = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    setError('Please sign in as the provider to start this session.');
                    setLoading(false);
                    return;
                }

                const res = await fetch(`/api/consultation-links?id=${encodeURIComponent(linkId)}`, {
                    cache: 'no-store',
                });
                const data = await res.json();
                if (!res.ok || !data?.link) {
                    setError(data?.error || 'Consultation link not found.');
                    setLoading(false);
                    return;
                }

                const lnk = data.link;
                if (lnk.provider_id !== user.id) {
                    setError('Only the provider who created this link can start this session.');
                    setLoading(false);
                    return;
                }

                if (lnk.expires_at && new Date(lnk.expires_at).getTime() <= Date.now()) {
                    setError('This consultation link has expired.');
                    setLoading(false);
                    return;
                }

                setLinkData(lnk);
                if (lnk.appointment_id) {
                    setAppointmentId(lnk.appointment_id);
                }

                await initiateAgora(lnk.id);
            } catch (err: any) {
                setError(err?.message || 'Could not load consultation link.');
            } finally {
                setLoading(false);
            }
        };

        run();
    }, [linkId, initiateAgora]);

    // Poll every 4s while waiting for patient payment so appointmentId links automatically
    useEffect(() => {
        if (!linkId || appointmentId || viewState === 'SUMMARY') return;

        const timer = setInterval(async () => {
            try {
                const res = await fetch(`/api/consultation-links?id=${encodeURIComponent(linkId)}`, {
                    cache: 'no-store',
                });
                const data = await res.json();
                if (data?.link?.appointment_id) {
                    setAppointmentId(data.link.appointment_id);
                    setLinkData(data.link);
                }
            } catch {
                // ignore transient poll errors
            }
        }, 4000);

        return () => clearInterval(timer);
    }, [linkId, appointmentId, viewState]);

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
            if (!appointmentId || !lines || lines.length === 0) return false;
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
                        id: appointmentId,
                        lines,
                        durationSeconds: Number.isFinite(durationSeconds)
                            ? Math.round(durationSeconds)
                            : undefined,
                    }),
                });
                return res.ok;
            } catch {
                return false;
            }
        },
        [appointmentId]
    );

    const handleEndCall = useCallback(
        async (transcript?: string, durationSeconds?: number) => {
            await agora.leave();
            setViewState('SUMMARY');
            if (!appointmentId) return;
            try {
                const { data: { session: authSession } } = await supabase.auth.getSession();
                await fetch('/api/consultations/end', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
                    },
                    body: JSON.stringify({
                        id: appointmentId,
                        transcript: transcript?.trim() || '',
                        durationSeconds: Number.isFinite(durationSeconds) ? Math.round(durationSeconds!) : undefined,
                    }),
                });
            } catch (err) {
                console.error('Failed to end session on server:', err);
            }
        },
        [agora, appointmentId]
    );

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
                <Loader2 className="animate-spin text-primary" size={48} />
                <p className="text-text-secondary font-medium">Starting your consultation room...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="max-w-lg mx-auto my-10 bg-white rounded-2xl shadow-xl border border-red-200 p-6 sm:p-8 text-center space-y-5">
                <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto">
                    <AlertCircle size={32} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-xl font-bold text-text-primary">Cannot Start Link Session</h2>
                    <p className="text-sm text-text-secondary">{error}</p>
                </div>
                <Link href="/dashboard/doctor/consultation-links" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                    <ArrowLeft size={14} /> Back to Consultation Links
                </Link>
            </div>
        );
    }

    if (viewState === 'SUMMARY') {
        return (
            <PostCallSummary
                callId={appointmentId || ''}
                onReturnHome={() => {
                    window.location.href = '/dashboard/doctor/consultation-links';
                }}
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
                        onClick={() => initiateAgora(linkId)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl transition"
                    >
                        <RefreshCw size={16} /> Retry
                    </button>
                    <Link href="/dashboard/doctor/consultation-links">
                        <button className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-primary font-medium rounded-xl transition">
                            Back to Links
                        </button>
                    </Link>
                </div>
            </div>
        );
    }

    const callType = (linkData?.consultation_type || '').toLowerCase() === 'video' ? 'VIDEO' : 'VOICE';

    if (viewState === 'CONNECTING' && agoraDetails) {
        return (
            <ConnectingScreen
                onCancel={() => {
                    window.location.href = '/dashboard/doctor/consultation-links';
                }}
                onConnected={handleConnected}
                channelName={agoraDetails.channelName}
                token={agoraDetails.token}
                uid={agoraDetails.uid}
                type={callType}
                agora={agora}
            />
        );
    }

    if (viewState === 'LIVE') {
        return (
            <LiveCallScreen
                type={callType}
                onEndCall={handleEndCall}
                onAutoSaveTranscript={appointmentId ? handleAutoSaveTranscript : undefined}
                agora={agora}
                maxDurationMinutes={Number(linkData?.duration_minutes) > 0 ? Number(linkData.duration_minutes) : 20}
                isProvider={true}
                counterpartyName={appointmentId ? 'your patient' : 'patient to pay & connect'}
            />
        );
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <Loader2 className="animate-spin text-primary mb-4" size={48} />
            <p className="text-text-secondary">Preparing your consultation room...</p>
        </div>
    );
}
