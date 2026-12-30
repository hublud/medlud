import React, { useEffect, useState } from 'react';
import { Loader2, X, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ConnectingScreenProps {
    onCancel: () => void;
    onConnected: () => void;
    channelName: string;
    token: string;
    uid: number;
    type: 'VIDEO' | 'VOICE';
    agora: any;
}

export const ConnectingScreen: React.FC<ConnectingScreenProps> = ({
    onCancel,
    onConnected,
    channelName,
    token,
    uid,
    type,
    agora
}) => {
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const hasJoined = React.useRef(false);

    useEffect(() => {
        if (!token || !channelName || agora.joinState || hasJoined.current) return;

        const startCall = async () => {
            try {
                hasJoined.current = true;
                setError(null);
                await agora.join(channelName, token, uid, type);
                onConnected();
            } catch (err: any) {
                console.error('Failed to join Agora channel:', err);
                setError(
                    err?.message ||
                        'Failed to connect to the call server. Please check your camera/microphone permissions and internet connection.'
                );
            }
        };

        startCall();
    }, [token, channelName, uid, type, agora, onConnected, attempt]);

    const handleRetry = () => {
        hasJoined.current = false;
        setError(null);
        setAttempt((a) => a + 1);
    };

    const handleCancel = async () => {
        try {
            if (agora?.leave) await agora.leave();
        } catch {
            // ignore leave error during cancel
        }
        onCancel();
    };

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-4 animate-in fade-in duration-300">
                <div className="bg-red-50 p-5 rounded-full border-2 border-red-200 text-red-600">
                    <AlertCircle size={40} />
                </div>
                <div className="space-y-2 max-w-md">
                    <h2 className="text-xl font-bold text-text-primary">Unable to Connect to Session</h2>
                    <p className="text-sm text-text-secondary leading-relaxed">{error}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                    <Button variant="primary" onClick={handleRetry} className="inline-flex items-center gap-2">
                        <RefreshCw size={16} /> Try Again
                    </Button>
                    <Button
                        variant="outline"
                        onClick={handleCancel}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                    >
                        <X size={16} className="mr-1.5" /> Leave
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-8 animate-in fade-in duration-500">
            <div className="relative">
                <div className="absolute inset-0 bg-primary/20 rounded-full animate-ping" />
                <div className="relative bg-white p-6 rounded-full shadow-lg border-2 border-primary/20">
                    <Loader2 size={48} className="text-primary animate-spin" />
                </div>
            </div>

            <div className="space-y-2 max-w-md">
                <h2 className="text-2xl font-bold text-text-primary">Connecting...</h2>
                <p className="text-text-secondary">
                    Please wait while we connect you to your consultation session. Make sure camera and microphone permissions are allowed.
                </p>
            </div>

            <Button variant="outline" onClick={handleCancel} className="text-red-500 hover:text-red-600 hover:bg-red-50 border-red-200">
                <X size={18} className="mr-2" />
                Cancel Request
            </Button>
        </div>
    );
};
