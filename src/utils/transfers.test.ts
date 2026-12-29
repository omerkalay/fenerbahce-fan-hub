import { describe, expect, it } from 'vitest';
import { describePeriod, findOpenPeriod, getTransferSeason } from './transfers';

const at = (date: string) => new Date(`${date}T12:00:00+03:00`).getTime();

describe('findOpenPeriod', () => {
    it('follows the winter window to its announced last day', () => {
        expect(findOpenPeriod(at('2026-12-31'), 'active')).toBeNull();
        expect(findOpenPeriod(at('2027-01-01'), 'active')).toEqual({ window: 'winter', seasonStartYear: 2026 });
        expect(findOpenPeriod(at('2027-02-05'), 'active')?.window).toBe('winter');
        expect(findOpenPeriod(at('2027-02-06'), 'active')).toBeNull();
        expect(findOpenPeriod(at('2028-02-08'), 'active')?.window).toBe('winter');
    });

    it('runs from the last match over the new season until September', () => {
        expect(findOpenPeriod(at('2027-05-25'), 'active')).toBeNull();
        const summer = { window: 'summer', seasonStartYear: 2027 };
        expect(findOpenPeriod(at('2027-05-25'), 'offseason')).toEqual(summer);
        expect(findOpenPeriod(at('2027-06-30'), 'offseason')).toEqual(summer);
        expect(findOpenPeriod(at('2027-08-20'), 'active')).toEqual(summer);
        expect(findOpenPeriod(at('2027-09-16'), 'active')).toBeNull();
    });
});

it('names the last day only when it was announced', () => {
    expect(describePeriod({ window: 'winter', seasonStartYear: 2026 })).toBe('Dönem 5 Şubat’ta kapanıyor');
    expect(describePeriod({ window: 'summer', seasonStartYear: 2027 })).toBe('Yaz transfer dönemi');
});

it('counts late May for the next season, as the server does', () => {
    expect(getTransferSeason(at('2027-05-10'))).toBe(2026);
    expect(getTransferSeason(at('2027-05-15'))).toBe(2027);
});
