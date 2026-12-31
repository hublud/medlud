import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, MoreVertical, ShieldAlert, User, Clock } from 'lucide-react';

interface LiveCallScreenProps {
    type: string;
    onEndCall: (transcript: string) => void;
    agora: any;
    maxDurationMinutes?: number;
    isProvider?: boolean;
    counterpartyName?: string;
}

export const LiveCallScreen: React.FC<LiveCallScreenProps> = ({
    type,
    onEndCall,
    agora,
    maxDurationMinutes = 20,
    isProvider = false,
    counterpartyName,
}) => {
    const [isMuted, setIsMuted] = useState(false);
    const [isVideoEnabled, setIsVideoEnabled] = useState(type.toUpperCase() === 'VIDEO');
    const [duration, setDuration] = useState(0);
    const [transcript, setTranscript] = useState('');
    const recognitionRef = useRef<any>(null);
    const transcriptRef = useRef('');
    const endedRef = useRef(false);

    const localVideoRef = useRef<HTMLDivElement>(null);
    const remoteVideoRef = useRef<HTMLDivElement>(null);

    const maxSeconds = Math.max(60, Math.round((Number(maxDurationMinutes) || 20) * 60));
    const remainingSeconds = Math.max(0, maxSeconds - duration);
    const isWarning = remainingSeconds <= 300 && remainingSeconds > 60;
    const isCritical = remainingSeconds <= 60;

    useEffect(() => {
        transcriptRef.current = transcript;
    }, [transcript]);

    // Call timer (enforces duration set by doctor in rate card)
    useEffect(() => {
        const timer = setInterval(() => {
            setDuration((prev) => {
                const next = prev + 1;
                if (next >= maxSeconds && !endedRef.current) {
                    endedRef.current = true;
                    onEndCall(transcriptRef.current.trim());
                }
                return next;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [maxSeconds, onEndCall]);

    // Speech Recognition (guarded so unsupported browsers or denied mic don't crash the call)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            if (SpeechRecognition) {
                try {
                    const recognition = new SpeechRecognition();
                    recognition.continuous = true;
                    recognition.interimResults = false;
                    recognition.lang = 'en-US';

                    recognition.onresult = (event: any) => {
                        let currentTranscript = '';
                        for (let i = event.resultIndex; i < event.results.length; i++) {
                            currentTranscript += event.results[i][0].transcript + ' ';
                        }
                        setTranscript((prev) => prev + currentTranscript);
                    };

                    recognition.onerror = () => {
                        // Silently ignore recognition errors so call stays active
                    };

                    recognition.start();
                    recognitionRef.current = recognition;
                } catch {
                    // Ignore browsers that block concurrent recognition
                }
            }
        }
        return () => {
            if (recognitionRef.current) {
                try { recognitionRef.current.stop(); } catch {}
            }
        };
    }, []);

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
                <div className="text-white/70 text-xs font-mono hidden sm:block">
                    {formatTime(duration)} / {formatTime(maxSeconds)}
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
                                onEndCall(transcriptRef.current.trim());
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
