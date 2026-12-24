const TIME_ZONE = 'Europe/Istanbul';

const dayKey = (timestamp: number) => new Date(timestamp).toLocaleDateString('en-CA', { timeZone: TIME_ZONE });

/** "bugün 06:00", "dün 21:40" or "3 Ara 21:40"; null when there is no time yet. */
export const formatAdminTime = (value: unknown, now = Date.now()): string | null => {
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
    const time = new Date(timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE });
    if (dayKey(timestamp) === dayKey(now)) return `bugün ${time}`;
    if (dayKey(timestamp) === dayKey(now - 24 * 60 * 60 * 1000)) return `dün ${time}`;
    const date = new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: TIME_ZONE });
    return `${date} ${time}`;
};
