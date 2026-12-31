import { describe, expect, it } from 'vitest';
import { dailyRefreshTime, formatAdminTime } from './adminTime';

describe('formatAdminTime', () => {
    const now = Date.UTC(2026, 11, 24, 21, 30); // 25 December 00:30 in Istanbul, 24 December 22:30 in Rome
    const istanbul = (value: unknown) => formatAdminTime(value, now, 'Europe/Istanbul');
    const rome = (value: unknown) => formatAdminTime(value, now, 'Europe/Rome');

    it('names the day and hour by the clock of the place', () => {
        expect(istanbul(Date.UTC(2026, 11, 24, 21, 5))).toBe('bugün 00:05');
        expect(istanbul(Date.UTC(2026, 11, 24, 3, 0))).toBe('dün 06:00');
        expect(istanbul(Date.UTC(2026, 11, 3, 3, 0))).toBe('3 Ara 06:00');
        expect(rome(Date.UTC(2026, 11, 24, 21, 5))).toBe('bugün 22:05');
        expect(rome(Date.UTC(2026, 11, 24, 3, 0))).toBe('bugün 04:00');
        expect(rome(Date.UTC(2026, 11, 2, 23, 30))).toBe('3 Ara 00:30');
    });

    it('uses the clock of the device when no place is given', () => {
        const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const value = Date.UTC(2026, 11, 3, 3, 0);
        expect(formatAdminTime(value, now)).toBe(formatAdminTime(value, now, device));
    });

    it('returns null without a time', () => {
        expect(istanbul(null)).toBeNull();
        expect(istanbul(undefined)).toBeNull();
    });
});

describe('dailyRefreshTime', () => {
    it('follows the clock of the place, summer time included', () => {
        const winter = Date.UTC(2026, 11, 24, 21, 30);
        const summer = Date.UTC(2027, 6, 1, 12, 0);
        expect(dailyRefreshTime(winter, 'Europe/Istanbul')).toBe('06:00');
        expect(dailyRefreshTime(winter, 'Europe/Rome')).toBe('04:00');
        expect(dailyRefreshTime(summer, 'Europe/Rome')).toBe('05:00');
    });
});
