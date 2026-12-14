'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Video, Phone, Clock, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface Props {
  appointmentId: string;
  type: string;
  durationMinutes?: number;
}

export function ConsultationSessionTimer({ appointmentId, type, durationMinutes }: Props) {
  const isVideo = type?.toLowerCase() === 'video';
  const isAudio = type?.toLowerCase() === 'audio' || type?.toLowerCase() === 'call';

  const defaultMins = durationMinutes || (isVideo ? 30 : 20);
  const [secondsLeft, setSecondsLeft] = useState(defaultMins * 60);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!started || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [started, secondsLeft]);

  if (!isVideo && !isAudio) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isFiveMinWarning = started && secondsLeft > 0 && secondsLeft <= 300;
  const isEnded = secondsLeft === 0;

  return (
    <div className="bg-white rounded-2xl border border-border p-4 sm:p-5 shadow-sm space-y-3 mb-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isVideo ? 'bg-secondary/10 text-secondary' : 'bg-primary/10 text-primary'}`}>
            {isVideo ? <Video size={20} /> : <Phone size={20} />}
          </div>
          <div>
            <div className="font-bold text-text-primary text-sm">
              {isVideo ? 'Video Consultation Session' : 'Audio Call Consultation'}
            </div>
            <div className="text-xs text-text-secondary flex items-center gap-1.5">
              <Clock size={12} /> Session Timer: <span className="font-mono font-bold text-text-primary">{formatted}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isEnded ? (
            <Link href={`/dashboard/telemedicine/session/${appointmentId}`} onClick={() => setStarted(true)}>
              <Button variant="primary" size="sm" className="flex items-center gap-1.5">
                {isVideo ? <Video size={14} /> : <Phone size={14} />}
                {started ? 'Rejoin Session' : isVideo ? 'Join Video Session' : 'Start Audio Call'}
              </Button>
            </Link>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-gray-100 text-text-secondary text-xs font-semibold">
              Session Ended
            </span>
          )}
        </div>
      </div>

      {isFiveMinWarning && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0 text-amber-600" />
          Warning: Less than 5 minutes remaining in this consultation session.
        </div>
      )}

      {isEnded && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          Your {defaultMins}-minute consultation session has automatically ended.
        </div>
      )}
    </div>
  );
}
