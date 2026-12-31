import { useState, useEffect, useCallback, useRef } from 'react';
import AgoraRTC, {
    IAgoraRTCClient,
    ICameraVideoTrack,
    IMicrophoneAudioTrack,
    IAgoraRTCRemoteUser
} from 'agora-rtc-sdk-ng';

export const useAgora = (appId: string | null) => {
    const clientRef = useRef<IAgoraRTCClient | null>(null);
    const localAudioRef = useRef<IMicrophoneAudioTrack | null>(null);
    const localVideoRef = useRef<ICameraVideoTrack | null>(null);

    const [localVideoTrack, setLocalVideoTrack] = useState<ICameraVideoTrack | null>(null);
    const [localAudioTrack, setLocalAudioTrack] = useState<IMicrophoneAudioTrack | null>(null);
    const [remoteUsers, setRemoteUsers] = useState<IAgoraRTCRemoteUser[]>([]);
    const [joinState, setJoinState] = useState(false);
    const [connectionState, setConnectionState] = useState<
        'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTING'
    >('DISCONNECTED');

    useEffect(() => {
        if (!appId) return;
        if (clientRef.current) return;

        const agoraClient = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
        clientRef.current = agoraClient;

        const handleStateChange = (curState: any, prevState: any) => {
            console.log('Agora Connection State:', prevState, '->', curState);
            setConnectionState(curState);
        };

        agoraClient.on('connection-state-change', handleStateChange);

        return () => {
            agoraClient.off('connection-state-change', handleStateChange);
        };
    }, [appId]);

    const cleanupLocalTracks = useCallback(() => {
        if (localAudioRef.current) {
            try {
                localAudioRef.current.stop();
                localAudioRef.current.close();
            } catch {
                // ignore cleanup errors
            }
            localAudioRef.current = null;
        }
        if (localVideoRef.current) {
            try {
                localVideoRef.current.stop();
                localVideoRef.current.close();
            } catch {
                // ignore cleanup errors
            }
            localVideoRef.current = null;
        }
        setLocalAudioTrack(null);
        setLocalVideoTrack(null);
    }, []);

    const join = useCallback(
        async (channel: string, token: string, uid: number, type: string) => {
            if (!appId) throw new Error('Agora App ID not set');

            if (!clientRef.current) {
                clientRef.current = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
            }

            const client = clientRef.current;

            if (client.connectionState === 'CONNECTED') {
                setJoinState(true);
                return;
            }

            if (client.connectionState !== 'DISCONNECTED') {
                try {
                    await client.leave();
                } catch {
                    // ignore leave errors before reconnect
                }
            }

            client.removeAllListeners('user-published');
            client.removeAllListeners('user-unpublished');
            client.removeAllListeners('user-left');

            client.on('user-published', async (user, mediaType) => {
                try {
                    await client.subscribe(user, mediaType);
                    console.log('Agora: user-published:', user.uid, 'mediaType:', mediaType);

                    setRemoteUsers((prev) => {
                        const exists = prev.some((u) => u.uid === user.uid);
                        if (exists) {
                            return prev.map((u) => (u.uid === user.uid ? user : u));
                        }
                        return [...prev, user];
                    });

                    if (mediaType === 'audio') {
                        user.audioTrack?.play();
                    }
                } catch (subErr) {
                    console.error('Agora subscribe failed:', subErr);
                }
            });

            client.on('user-unpublished', (user) => {
                setRemoteUsers((prev) => prev.map((u) => (u.uid === user.uid ? user : u)));
            });

            client.on('user-left', (user) => {
                setRemoteUsers((prev) => prev.filter((u) => u.uid !== user.uid));
            });

            try {
                console.log('Agora: Joining channel:', channel, '| uid:', uid);
                await client.join(appId, channel, token, uid);

                // Seed any remote users already present (Agora also fires user-published)
                if (client.remoteUsers && client.remoteUsers.length > 0) {
                    setRemoteUsers([...client.remoteUsers]);
                }

                const audioTrack = await AgoraRTC.createMicrophoneAudioTrack().catch((err) => {
                    console.error('Audio track creation failed:', err);
                    throw new Error('Could not access your microphone. Please allow microphone permission and try again.');
                });
                localAudioRef.current = audioTrack;
                setLocalAudioTrack(audioTrack);

                const tracksToPublish: any[] = [audioTrack];

                if (type.toUpperCase() === 'VIDEO') {
                    const videoTrack = await AgoraRTC.createCameraVideoTrack().catch((err) => {
                        console.warn('Camera track creation failed (continuing audio-only):', err);
                        return null;
                    });
                    if (videoTrack) {
                        localVideoRef.current = videoTrack;
                        setLocalVideoTrack(videoTrack);
                        tracksToPublish.push(videoTrack);
                    }
                }

                await client.publish(tracksToPublish);
                setJoinState(true);
            } catch (error: any) {
                console.error('Agora Join/Publish Error:', error);
                cleanupLocalTracks();
                setRemoteUsers([]);
                setJoinState(false);
                if (client.connectionState !== 'DISCONNECTED') {
                    try {
                        await client.leave();
                    } catch {
                        // ignore
                    }
                }
                throw error;
            }
        },
        [appId, cleanupLocalTracks]
    );

    const leave = useCallback(async () => {
        const client = clientRef.current;
        cleanupLocalTracks();
        setRemoteUsers([]);
        setJoinState(false);

        if (client) {
            client.removeAllListeners('user-published');
            client.removeAllListeners('user-unpublished');
            client.removeAllListeners('user-left');
            if (client.connectionState !== 'DISCONNECTED') {
                try {
                    await client.leave();
                } catch {
                    // ignore leave errors
                }
            }
        }
    }, [cleanupLocalTracks]);

    return {
        localVideoTrack,
        localAudioTrack,
        remoteUsers,
        join,
        leave,
        joinState,
        connectionState,
    };
};
