const dayKey = (timestamp: number, timeZone?: string) => new Date(timestamp).toLocaleDateString('en-CA', { timeZone });

const clockTime = (timestamp: number, timeZone?: string) => (
    new Date(timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone })
);

/**
 * "bugün 06:00", "dün 21:40" or "3 Ara 21:40"; null when there is no time yet.
 * Leave `timeZone` out for this device's clock, which the panel names at the top.
 */
export const formatAdminTime = (value: unknown, now = Date.now(), timeZone?: string): string | null => {
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
    const time = clockTime(timestamp, timeZone);
    if (dayKey(timestamp, timeZone) === dayKey(now, timeZone)) return `bugün ${time}`;
    if (dayKey(timestamp, timeZone) === dayKey(now - 24 * 60 * 60 * 1000, timeZone)) return `dün ${time}`;
    const date = new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone });
    return `${date} ${time}`;
};

/** When the daily refresh runs (06:00 in Turkey, UTC+3 all year), on this device's clock. */
export const dailyRefreshTime = (now = Date.now(), timeZone?: string): string => (
    clockTime(new Date(now).setUTCHours(3, 0, 0, 0), timeZone)
);
