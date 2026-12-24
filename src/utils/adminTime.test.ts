import { describe, expect, it } from 'vitest';
import { formatAdminTime } from './adminTime';

describe('formatAdminTime', () => {
    const now = Date.UTC(2026, 11, 24, 21, 30); // 25 December 00:30 in Istanbul

    it('names the day by Istanbul time', () => {
        expect(formatAdminTime(Date.UTC(2026, 11, 24, 21, 5), now)).toBe('bugün 00:05');
        expect(formatAdminTime(Date.UTC(2026, 11, 24, 3, 0), now)).toBe('dün 06:00');
        expect(formatAdminTime(Date.UTC(2026, 11, 3, 3, 0), now)).toBe('3 Ara 06:00');
    });

    it('returns null without a time', () => {
        expect(formatAdminTime(null, now)).toBeNull();
        expect(formatAdminTime(undefined, now)).toBeNull();
    });
});
