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
