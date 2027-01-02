export interface TranscriptSegment {
  seconds: number;
  speaker: 'Doctor' | 'Patient';
  text: string;
}

export function formatElapsedTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTranscriptSegment(segment: TranscriptSegment): string {
  const cleaned = segment.text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return `[${formatElapsedTimestamp(segment.seconds)}] ${segment.speaker}: ${cleaned}`;
}

const TIMESTAMPED_LINE_RE = /^\[(\d{1,3}):(\d{2})\]\s+/;

function parseTimestampSeconds(line: string): number | null {
  const match = line.match(TIMESTAMPED_LINE_RE);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function normalizeLine(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/**
 * Merges incoming transcript lines/text into an existing transcript without duplicating lines.
 * Preserves chronological order when lines include `[MM:SS]` call-elapsed prefixes.
 */
export function mergeTranscript(existing: string | null | undefined, incoming: string | string[] | null | undefined): string {
  const existingLines = (existing || '')
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter(Boolean);

  const incomingRaw = Array.isArray(incoming)
    ? incoming
    : typeof incoming === 'string'
    ? incoming.split(/\r?\n/)
    : [];

  const incomingLines = incomingRaw.map(normalizeLine).filter(Boolean);

  if (incomingLines.length === 0) {
    return existingLines.join('\n');
  }

  const seen = new Set(existingLines.map((l) => l.toLowerCase()));
  const merged = [...existingLines];

  for (const line of incomingLines) {
    const key = line.toLowerCase();
    if (!seen.has(key)) {
      // Skip exact substring match only for long non-timestamped blocks
      const isTimestamped = TIMESTAMPED_LINE_RE.test(line);
      if (!isTimestamped && existingLines.some((el) => el.toLowerCase().includes(key))) {
        continue;
      }
      seen.add(key);
      merged.push(line);
    }
  }

  // If all merged lines carry [MM:SS] timestamps, keep Doctor & Patient speech interleaved chronologically
  const allTimestamped = merged.length > 1 && merged.every((l) => parseTimestampSeconds(l) !== null);
  if (allTimestamped) {
    return merged
      .map((line, idx) => ({ line, idx, sec: parseTimestampSeconds(line) ?? 0 }))
      .sort((a, b) => (a.sec === b.sec ? a.idx - b.idx : a.sec - b.sec))
      .map((entry) => entry.line)
      .join('\n');
  }

  return merged.join('\n');
}

export function isCallConsultationType(rawType: string | null | undefined): boolean {
  const normalized = (rawType || '').trim().toLowerCase();
  return normalized === 'video' || normalized === 'voice' || normalized === 'audio' || normalized === 'call';
}

export function toCallTypeEnum(rawType: string | null | undefined): 'VIDEO' | 'VOICE' {
  return (rawType || '').trim().toLowerCase() === 'video' ? 'VIDEO' : 'VOICE';
}
