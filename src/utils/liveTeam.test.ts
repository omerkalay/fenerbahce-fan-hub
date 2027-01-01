import { describe, expect, it } from 'vitest';
import type { MatchData } from '../types';
import { describeLiveClock, findVenue, isDomesticCup, isKnockoutMatch } from './liveTeam';

describe('describeLiveClock', () => {
    it.each([
        [{ displayClock: "68'", statusDetail: 'Second Half' }, "68'"],
        [{ displayClock: 'HT', statusDetail: 'Halftime' }, 'Devre Arası'],
        [{ displayClock: "90'", statusDetail: 'Extra Time Break' }, 'Uzatma Arası'],
        [{ displayClock: "95'", statusDetail: 'Extra Time' }, "95'"],
        [{ displayClock: "120'", statusDetail: 'Penalties' }, 'Penaltılar'],
        [{ displayClock: "120'", statusDetail: 'Penalties', shootout: { home: 1, away: 3 } }, 'Penaltılar 1-3'],
    ])('writes %o as %s', (live, expected) => {
        expect(describeLiveClock(live)).toBe(expected);
    });
});

describe('findVenue', () => {
    const match = (homeId: number, cupId: number, round?: string) => ({
        homeTeam: { id: homeId }, tournament: { uniqueTournament: { id: cupId } }, roundInfo: { name: round }
    }) as MatchData;

    it('knows home, away and the neutral ground of Süper Kupa and cup finals', () => {
        expect(findVenue(match(3052, 52))).toBe('home');
        expect(findVenue(match(3051, 52))).toBe('away');
        expect(findVenue(match(3051, 505, 'Semifinals'))).toBe('neutral');
        expect(findVenue(match(3052, 96, 'Final'))).toBe('neutral');
    });

    it('tells a knockout round from a league round, which only has a number', () => {
        expect(isKnockoutMatch(match(3051, 505, 'Semifinals'))).toBe(true);
        expect(isKnockoutMatch({ ...match(3052, 52), roundInfo: { round: 17 } })).toBe(false);
    });

    it('knows the domestic cups by name where SofaScore sends no id', () => {
        const named = (name: string) => ({ homeTeam: { id: 3052 }, tournament: { name } }) as MatchData;
        expect(['Türkiye Kupası', 'Turkish Cup, Group A', 'TFF Süper Kupa'].map((name) => isDomesticCup(named(name)))).toEqual([true, true, true]);
        expect(isDomesticCup(named('Trendyol Süper Lig'))).toBe(false);
        expect(findVenue(named('Turkish Super Cup'))).toBe('neutral');
    });
});
