import { describe, expect, it } from 'vitest';
import { describeClock, isTurkeyClock } from './kickoffClock';

describe('kickoff clock', () => {
    it('says TSİ in Turkey and where the clock is always the same', () => {
        expect(describeClock('Europe/Istanbul')).toBe('TSİ');
        expect(describeClock('Asia/Riyadh')).toBe('TSİ');
    });

    it('names the place abroad', () => {
        expect(describeClock('Europe/Berlin')).toBe('Almanya saati');
        expect(describeClock('America/New_York')).toBe('New York saati');
    });

    it('does not take a place that shares the hour only in summer for Turkey', () => {
        expect(isTurkeyClock('Europe/Helsinki')).toBe(false);
    });

    it('has words for a device without a place', () => {
        expect(describeClock('Etc/GMT-5')).toBe('Yerel saat');
    });
});
