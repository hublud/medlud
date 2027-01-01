/**
 * Calculates age based on a birth date string
 * @param dobString - ISO date string or YYYY-MM-DD
 * @returns number of years
 */
export function calculateAge(dobString: string | null | undefined): number | null {
    if (!dobString) return null;

    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return null;

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }

    return age;
}

/**
 * Safely parses an appointment timestamp from Supabase.
 * If Postgres returns a timestamp without timezone suffix (e.g. "2026-12-30T17:30:00"),
 * append "Z" so it is treated as UTC (matching how bookings store `.toISOString()`).
 */
export function parseAppointmentDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    const normalized = raw.includes('T') && !hasTimezone ? `${raw}Z` : raw;
    const parsed = new Date(normalized);

    if (Number.isNaN(parsed.getTime())) {
        const fallback = new Date(raw);
        return Number.isNaN(fallback.getTime()) ? null : fallback;
    }

    return parsed;
}

/**
 * Formats an appointment date & time cleanly in Africa/Lagos (WAT) timezone.
 * Example: "30 Dec 2026, 6:30 PM (WAT)"
 */
export function formatAppointmentDateTime(
    value: string | null | undefined,
    options?: { includeTimezone?: boolean; includeWeekday?: boolean }
): string {
    const parsed = parseAppointmentDate(value);
    if (!parsed) return 'Date TBD';

    const includeTimezone = options?.includeTimezone ?? true;
    const includeWeekday = options?.includeWeekday ?? false;

    try {
        const datePart = parsed.toLocaleDateString('en-NG', {
            ...(includeWeekday ? { weekday: 'short' } : {}),
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'Africa/Lagos',
        });
        const timePart = parsed.toLocaleTimeString('en-NG', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
            timeZone: 'Africa/Lagos',
        });
        return `${datePart}, ${timePart}${includeTimezone ? ' (WAT)' : ''}`;
    } catch {
        return parsed.toUTCString();
    }
}

/**
 * Formats a Date into the value expected by `<input type="datetime-local">`,
 * using the browser's local wall-clock time.
 */
export function toDateTimeLocalMin(date: Date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface AvailabilityDay {
    day: string;
    enabled: boolean;
    start: string; // "HH:MM" in WAT (GMT+1)
    end: string;   // "HH:MM" in WAT (GMT+1)
}

export const DEFAULT_AVAILABILITY_SCHEDULE: AvailabilityDay[] = [
    { day: 'Monday', enabled: true, start: '09:00', end: '17:00' },
    { day: 'Tuesday', enabled: true, start: '09:00', end: '17:00' },
    { day: 'Wednesday', enabled: true, start: '09:00', end: '17:00' },
    { day: 'Thursday', enabled: true, start: '09:00', end: '17:00' },
    { day: 'Friday', enabled: true, start: '09:00', end: '17:00' },
    { day: 'Saturday', enabled: false, start: '10:00', end: '14:00' },
    { day: 'Sunday', enabled: false, start: '10:00', end: '14:00' },
];

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/**
 * Returns today's YYYY-MM-DD date string in Africa/Lagos (WAT / UTC+1).
 */
export function getWatDateString(date: Date = new Date()): string {
    const wat = new Date(date.getTime() + 60 * 60 * 1000);
    return wat.toISOString().slice(0, 10);
}

/**
 * Returns the weekday name (e.g. "Monday") for a YYYY-MM-DD string in WAT.
 */
export function getWatDayName(dateStr: string): string {
    const parsed = new Date(`${dateStr}T12:00:00+01:00`);
    if (Number.isNaN(parsed.getTime())) return '';
    return WEEKDAY_NAMES[parsed.getUTCDay()];
}

/**
 * Converts a YYYY-MM-DD date and HH:MM WAT wall-clock time to a UTC ISO string.
 */
export function buildWatIso(dateStr: string, hhmm: string): string {
    const parsed = new Date(`${dateStr}T${hhmm}:00+01:00`);
    return parsed.toISOString();
}

/**
 * Converts "HH:MM" (24h) to "9:00 AM" / "2:30 PM".
 */
export function formatTime12h(hhmm: string): string {
    const [hStr, mStr] = (hhmm || '00:00').split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Parses "HH:MM" into minutes since midnight.
 */
export function parseTimeToMinutes(hhmm: string): number {
    const [hStr, mStr] = (hhmm || '').split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
    return h * 60 + m;
}

/**
 * Formats minutes since midnight as "HH:MM".
 */
export function minutesToHHMM(totalMinutes: number): string {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Check the same period boundaries and slot grid used by the availability picker. */
export function fitsAvailabilityPeriod(
    startMinute: number,
    duration: number,
    period: AvailabilityDay
): boolean {
    if (!period.enabled || !Number.isInteger(duration) || duration <= 0) return false;
    const start = parseTimeToMinutes(period.start);
    const end = parseTimeToMinutes(period.end);
    return start >= 0 && end > start && startMinute >= start &&
        startMinute + duration <= end && (startMinute - start) % duration === 0;
}

/** Find the earliest bookable slot in the next `days` WAT calendar days. */
export function findNextAvailableSlot(
    schedule: AvailabilityDay[],
    blockedDates: string[],
    duration: number,
    booked: Array<{ start: number; end: number }>,
    now: number = Date.now(),
    days: number = 14
): string | null {
    if (!Number.isInteger(duration) || duration < 5 || duration > 240) return null;
    const today = getWatDateString(new Date(now));
    const midnight = new Date(`${today}T00:00:00+01:00`).getTime();
    for (let day = 0; day < days; day++) {
        const date = getWatDateString(new Date(midnight + day * 86400000));
        if (blockedDates.includes(date)) continue;
        const name = getWatDayName(date);
        let earliest = Infinity;
        for (const period of schedule) {
            if (!period.enabled || period.day !== name ||
                !/^([01]\d|2[0-3]):[0-5]\d$/.test(period.start) ||
                !/^([01]\d|2[0-3]):[0-5]\d$/.test(period.end)) continue;
            const start = parseTimeToMinutes(period.start);
            const end = parseTimeToMinutes(period.end);
            for (let minute = start; minute + duration <= end; minute += duration) {
                const slot = new Date(buildWatIso(date, minutesToHHMM(minute))).getTime();
                const finish = slot + duration * 60000;
                if (slot <= now + 60000 || booked.some((b) => slot < b.end && finish > b.start)) continue;
                earliest = Math.min(earliest, slot);
                break;
            }
        }
        if (Number.isFinite(earliest)) return new Date(earliest).toISOString();
    }
    return null;
}
