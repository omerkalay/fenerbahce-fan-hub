import { describe, expect, it } from 'vitest';
import { describeClock, withClock } from './kickoffClock';

describe('kickoff clock', () => {
    it('stays silent in Turkey and where the clock is always the same', () => {
        expect(describeClock('Europe/Istanbul')).toBeNull();
        expect(describeClock('Asia/Riyadh')).toBeNull();
        expect(withClock('19 Oca 20:45')).toBe('19 Oca 20:45');
    });

    it('names the place abroad', () => {
        expect(describeClock('Europe/Berlin')).toBe('Almanya saati');
        expect(describeClock('America/New_York')).toBe('New York saati');
    });

    it('does not take a place that shares the hour only in summer for Turkey', () => {
        expect(describeClock('Europe/Helsinki')).toBe('Finlandiya saati');
    });

    it('has words for a device without a place', () => {
        expect(describeClock('Etc/GMT-5')).toBe('Yerel saat');
    });
});
