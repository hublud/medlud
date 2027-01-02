import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, MoreVertical, ShieldAlert, User, Clock, FileText } from 'lucide-react';
import { formatTranscriptSegment } from '@/lib/transcript-helpers';

interface LiveCallScreenProps {
    type: string;
    onEndCall: (transcript: string, durationSeconds: number) => void;
    onAutoSaveTranscript?: (payload: {
        lines: string[];
        durationSeconds: number;
        keepalive?: boolean;
    }) => Promise<boolean>;
    agora: any;
    maxDurationMinutes?: number;
    isProvider?: boolean;
    counterpartyName?: string;
}

export const LiveCallScreen: React.FC<LiveCallScreenProps> = ({
    type,
    onEndCall,
    onAutoSaveTranscript,
    agora,
    maxDurationMinutes = 20,
    isProvider = false,
    counterpartyName,
}) => {
    const [isMuted, setIsMuted] = useState(false);
    const [isVideoEnabled, setIsVideoEnabled] = useState(type.toUpperCase() === 'VIDEO');
    const [duration, setDuration] = useState(0);
    const [transcriptStatus, setTranscriptStatus] = useState<'listening' | 'saving' | 'saved' | 'unsupported'>('listening');
    const recognitionRef = useRef<any>(null);
    const segmentsRef = useRef<string[]>([]);
    const lastSavedCountRef = useRef(0);
    const interimTranscriptRef = useRef('');
    const savingInFlightRef = useRef(false);
    const durationRef = useRef(0);
    const endedRef = useRef(false);
    const mountedRef = useRef(true);
    const onAutoSaveRef = useRef(onAutoSaveTranscript);

    const localVideoRef = useRef<HTMLDivElement>(null);
    const remoteVideoRef = useRef<HTMLDivElement>(null);

    const maxSeconds = Math.max(60, Math.round((Number(maxDurationMinutes) || 20) * 60));
    const remainingSeconds = Math.max(0, maxSeconds - duration);
    const isWarning = remainingSeconds <= 300 && remainingSeconds > 60;
    const isCritical = remainingSeconds <= 60;
    const speakerLabel: 'Doctor' | 'Patient' = isProvider ? 'Doctor' : 'Patient';

    useEffect(() => {
        onAutoSaveRef.current = onAutoSaveTranscript;
    }, [onAutoSaveTranscript]);

    const getFormattedTranscript = () => {
        const lines = [...segmentsRef.current];
        const trailing = interimTranscriptRef.current.replace(/\s+/g, ' ').trim();
        if (trailing) {
            const line = formatTranscriptSegment({
                seconds: durationRef.current,
                speaker: speakerLabel,
                text: trailing,
            });
            if (line) lines.push(line);
        }
        return lines.join('\n').trim();
    };

    const flushTranscriptAutoSave = async (options?: { includeInterim?: boolean; keepalive?: boolean }) => {
        const saveFn = onAutoSaveRef.current;
        if (!saveFn) return;
        if (savingInFlightRef.current && !options?.keepalive) return;

        const unsentFinal = segmentsRef.current.slice(lastSavedCountRef.current);
        const batch = [...unsentFinal];

        if (options?.includeInterim) {
            const trailing = interimTranscriptRef.current.replace(/\s+/g, ' ').trim();
            if (trailing) {
                const line = formatTranscriptSegment({
                    seconds: durationRef.current,
                    speaker: speakerLabel,
                    text: trailing,
                });
                if (line) batch.push(line);
            }
        }

        if (batch.length === 0) return;

        const savedTargetCount = segmentsRef.current.length;
        savingInFlightRef.current = true;
        if (mountedRef.current && !options?.keepalive) setTranscriptStatus('saving');

        try {
            const ok = await saveFn({
                lines: batch,
                durationSeconds: durationRef.current,
                keepalive: options?.keepalive,
            });
            if (ok) {
                lastSavedCountRef.current = Math.max(lastSavedCountRef.current, savedTargetCount);
                if (mountedRef.current && !options?.keepalive) setTranscriptStatus('saved');
            } else if (mountedRef.current && !options?.keepalive) {
                setTranscriptStatus('listening');
            }
        } catch {
            if (mountedRef.current && !options?.keepalive) setTranscriptStatus('listening');
        } finally {
            savingInFlightRef.current = false;
        }
    };

    useEffect(() => {
        durationRef.current = duration;
    }, [duration]);

    // Call timer (enforces duration set by doctor in rate card)
    useEffect(() => {
        const timer = setInterval(() => {
            setDuration((prev) => {
                const next = prev + 1;
                durationRef.current = next;
                if (next >= maxSeconds && !endedRef.current) {
                    endedRef.current = true;
                    onEndCall(getFormattedTranscript(), next);
                }
                return next;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [maxSeconds, onEndCall]);

    // Periodic auto-save every 8s + flush when tab closes or goes hidden (works for both VIDEO & AUDIO)
    useEffect(() => {
        if (!onAutoSaveTranscript) return;

        const autoSaveInterval = setInterval(() => {
            if (!endedRef.current) {
                flushTranscriptAutoSave();
            }
        }, 8000);

        const handlePageHide = () => {
            if (!endedRef.current) {
                flushTranscriptAutoSave({ includeInterim: true, keepalive: true });
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden' && !endedRef.current) {
                flushTranscriptAutoSave({ includeInterim: true, keepalive: true });
            }
        };

        window.addEventListener('pagehide', handlePageHide);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearInterval(autoSaveInterval);
            window.removeEventListener('pagehide', handlePageHide);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (!endedRef.current) {
                flushTranscriptAutoSave({ includeInterim: true, keepalive: true });
            }
        };
    }, [onAutoSaveTranscript]);

    // Speech Recognition with auto-restart so Chrome doesn't drop transcription after pauses
    useEffect(() => {
        mountedRef.current = true;
        if (typeof window !== 'undefined') {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            if (!SpeechRecognition) {
                setTranscriptStatus('unsupported');
            } else {
                const pushFinalChunk = (text: string) => {
                    const line = formatTranscriptSegment({
                        seconds: durationRef.current,
                        speaker: speakerLabel,
                        text,
                    });
                    if (line) {
                        segmentsRef.current.push(line);
                    }
                };

                const startRecognition = () => {
                    if (!mountedRef.current || endedRef.current) return;
                    try {
                        const recognition = new SpeechRecognition();
                        recognition.continuous = true;
                        recognition.interimResults = true;
                        recognition.lang = 'en-US';

                        recognition.onresult = (event: any) => {
                            let interim = '';
                            for (let i = event.resultIndex; i < event.results.length; i++) {
                                const chunk = event.results[i][0]?.transcript || '';
                                if (event.results[i].isFinal) {
                                    pushFinalChunk(chunk);
                                } else {
                                    interim += `${chunk} `;
                                }
                            }
                            interimTranscriptRef.current = interim;
                        };

                        recognition.onerror = (event: any) => {
                            // Stop restarting only if permission was denied
                            if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
                                recognitionRef.current = null;
                                if (mountedRef.current) setTranscriptStatus('unsupported');
                            }
                        };

                        recognition.onend = () => {
                            // Flush any trailing interim text before restarting
                            if (interimTranscriptRef.current.trim()) {
                                pushFinalChunk(interimTranscriptRef.current);
                                interimTranscriptRef.current = '';
                            }
                            if (mountedRef.current && !endedRef.current && recognitionRef.current === recognition) {
                                setTimeout(startRecognition, 300);
                            }
                        };

                        recognitionRef.current = recognition;
                        recognition.start();
                    } catch {
                        // Ignore browsers that block concurrent recognition
                    }
                };

                startRecognition();
            }
        }
        return () => {
            mountedRef.current = false;
            if (recognitionRef.current) {
                try {
                    const rec = recognitionRef.current;
                    recognitionRef.current = null;
                    rec.stop();
                } catch {}
            }
        };
    }, [speakerLabel]);

    // Local Video Rendering
    useEffect(() => {
        if (agora.localVideoTrack && localVideoRef.current && isVideoEnabled) {
            try {
                agora.localVideoTrack.play(localVideoRef.current);
            } catch {
                // ignore play errors
            }
        }
    }, [agora.localVideoTrack, isVideoEnabled]);

    // Remote Video & Audio Rendering
    useEffect(() => {
        const remoteUser = agora.remoteUsers[0];
        if (!remoteUser) return;
        if (remoteUser.videoTrack && remoteVideoRef.current && !remoteUser.videoTrack.isPlaying) {
            try {
                remoteUser.videoTrack.play(remoteVideoRef.current);
            } catch {
                // ignore play errors
            }
        }
        if (remoteUser.audioTrack && !remoteUser.audioTrack.isPlaying) {
            try {
                remoteUser.audioTrack.play();
            } catch {
                // browser autoplay block handled silently
            }
        }
    }, [agora.remoteUsers]);

    const toggleMute = () => {
        if (agora.localAudioTrack) {
            const newState = !isMuted;
            agora.localAudioTrack.setEnabled(!newState);
            setIsMuted(newState);
        }
    };

    const toggleVideo = () => {
        if (agora.localVideoTrack) {
            const newState = !isVideoEnabled;
            agora.localVideoTrack.setEnabled(newState);
            setIsVideoEnabled(newState);
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const waitingText = counterpartyName
        ? `Waiting for ${counterpartyName}...`
        : isProvider
        ? 'Waiting for patient to join...'
        : 'Waiting for doctor / nurse...';

    return (
        <div className="flex flex-col h-[calc(100dvh-5rem)] sm:h-[calc(100vh-140px)] bg-black rounded-2xl overflow-hidden relative animate-in fade-in duration-500">
            {/* Top Status & Countdown Bar */}
            <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full text-white text-xs font-medium flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${agora.remoteUsers.length > 0 ? 'bg-green-500 animate-pulse' : 'bg-amber-400 animate-pulse'}`} />
                    <span className="truncate">{agora.remoteUsers.length > 0 ? 'Connected' : 'Waiting...'}</span>
                </div>
                <div
                    className={`backdrop-blur-md px-3 py-1.5 rounded-full text-xs font-mono font-bold flex items-center gap-1.5 ${
                        isCritical
                            ? 'bg-red-600/90 text-white animate-pulse'
                            : isWarning
                            ? 'bg-amber-500/90 text-white'
                            : 'bg-black/60 text-white'
                    }`}
                >
                    <Clock size={13} />
                    <span>{formatTime(remainingSeconds)} left</span>
                </div>
            </div>

            {isCritical && (
                <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 bg-red-600 text-white text-xs font-semibold px-4 py-1.5 rounded-full shadow-lg whitespace-nowrap">
                    Session ends in {remainingSeconds}s
                </div>
            )}

            {/* Main Content Areas */}
            <div className="flex-1 relative bg-gray-900 flex items-center justify-center">
                <div className="w-full h-full bg-gray-800 flex items-center justify-center relative overflow-hidden">
                    {agora.remoteUsers.length > 0 && agora.remoteUsers[0].videoTrack ? (
                        <div ref={remoteVideoRef} className="w-full h-full" />
                    ) : (
                        <div className="flex flex-col items-center space-y-4 px-4">
                            <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
                                <div className="w-18 h-18 sm:w-24 sm:h-24 rounded-full bg-primary/40 flex items-center justify-center text-white">
                                    <User size={40} />
                                </div>
                            </div>
                            <div className="text-center">
                                <h3 className="text-white text-lg sm:text-xl font-bold">
                                    {agora.remoteUsers.length > 0 ? (counterpartyName || 'Connected (Audio Only)') : waitingText}
                                </h3>
                                <p className="text-white/50 text-xs mt-1">
                                    {maxDurationMinutes}-minute consultation • {formatTime(duration)} elapsed
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Self View (Video only) */}
                {type.toUpperCase() === 'VIDEO' && isVideoEnabled && (
                    <div className="absolute bottom-4 right-3 w-24 h-36 sm:w-32 sm:h-48 bg-gray-800 rounded-xl border-2 border-white/20 overflow-hidden shadow-lg z-10">
                        <div ref={localVideoRef} className="w-full h-full" />
                        {!agora.localVideoTrack && (
                            <div className="w-full h-full flex items-center justify-center text-white/50 text-[10px] text-center p-2">
                                Camera loading...
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Controls Bar */}
            <div className="min-h-[76px] py-2 pb-safe bg-gray-900/95 backdrop-blur-md flex items-center justify-between px-4 sm:px-6 border-t border-white/10">
                <div className="hidden sm:flex items-center gap-3">
                    <div className="text-white/70 text-xs font-mono">
                        {formatTime(duration)} / {formatTime(maxSeconds)}
                    </div>
                    <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ${
                            transcriptStatus === 'unsupported'
                                ? 'bg-amber-900/50 text-amber-200 border border-amber-500/40'
                                : 'bg-white/10 text-emerald-200 border border-emerald-500/30'
                        }`}
                    >
                        <FileText size={11} />
                        <span>
                            {transcriptStatus === 'saving'
                                ? 'Saving transcript...'
                                : transcriptStatus === 'saved'
                                ? 'Transcript auto-saved'
                                : transcriptStatus === 'unsupported'
                                ? 'Auto-transcript unavailable'
                                : 'Auto-transcript active'}
                        </span>
                    </div>
                </div>

                <div className="flex items-center justify-center gap-3 sm:gap-4 flex-1 sm:flex-none">
                    <button
                        onClick={toggleMute}
                        className={`p-3.5 sm:p-4 rounded-full transition-colors ${isMuted ? 'bg-red-500 text-white' : 'bg-white/10 text-white hover:bg-white/20'}`}
                        title={isMuted ? 'Unmute' : 'Mute'}
                    >
                        {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
                    </button>

                    {type.toUpperCase() === 'VIDEO' && (
                        <button
                            onClick={toggleVideo}
                            className={`p-3.5 sm:p-4 rounded-full transition-colors ${!isVideoEnabled ? 'bg-red-500 text-white' : 'bg-white/10 text-white hover:bg-white/20'}`}
                            title={isVideoEnabled ? 'Turn Camera Off' : 'Turn Camera On'}
                        >
                            {isVideoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
                        </button>
                    )}

                    <button
                        onClick={() => {
                            if (!endedRef.current) {
                                endedRef.current = true;
                                onEndCall(getFormattedTranscript(), durationRef.current);
                            }
                        }}
                        className="p-3.5 sm:p-4 rounded-full bg-red-600 text-white hover:bg-red-700 transition-colors shadow-lg hover:shadow-red-900/20"
                        title="End Call"
                    >
                        <PhoneOff size={22} />
                    </button>
                </div>

                <div className="hidden sm:flex items-center gap-2">
                    <button className="p-2 text-white/60 hover:text-white rounded-full hover:bg-white/10" title="Emergency">
                        <ShieldAlert size={20} className="text-red-500" />
                    </button>
                    <button className="p-2 text-white/60 hover:text-white rounded-full hover:bg-white/10">
                        <MoreVertical size={20} />
                    </button>
                </div>
            </div>
        </div>
    );
};
