import { describe, it, expect } from 'vitest';
import { isHalftimeDisplay } from './dashboardHelpers';

describe('isHalftimeDisplay', () => {
    it('returns true for "HT" status', () => {
        expect(isHalftimeDisplay('HT')).toBe(true);
    });

    it('returns true for "halftime" status', () => {
        expect(isHalftimeDisplay('halftime')).toBe(true);
    });

    it('returns true for "Half Time" status', () => {
        expect(isHalftimeDisplay('Half Time')).toBe(true);
    });

    it('returns true for "devre arası" status', () => {
        expect(isHalftimeDisplay('Devre Arası')).toBe(true);
    });

    it('returns true when clock is "HT"', () => {
        expect(isHalftimeDisplay('', 'HT')).toBe(true);
    });

    it('returns false for normal status', () => {
        expect(isHalftimeDisplay("45'", "45'")).toBe(false);
    });

    it('handles undefined/empty inputs', () => {
        expect(isHalftimeDisplay()).toBe(false);
        expect(isHalftimeDisplay('', '')).toBe(false);
    });
});
