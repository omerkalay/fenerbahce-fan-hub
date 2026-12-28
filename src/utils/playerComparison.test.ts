import { describe, expect, it } from 'vitest';
import { comparePlayers, type ComparisonInput } from './playerComparison';
import { playsSimilarPosition } from './playerPosition';
import type { PlayerProfileMatch } from './playerProfile';

const match = (id: number, extra: Partial<PlayerProfileMatch> = {}): PlayerProfileMatch => ({
    id: String(id), competition: 'Süper Lig', date: id, opponentName: 'Rakip', fenerbahceIsHome: true,
    score: { fenerbahce: '1', opponent: '0' }, started: true, in: null, out: null, minutes: 90,
    goals: 0, assists: 0, yellowCards: 0, redCards: 0, rating: null, ...extra
});
const input = (count: number, goals: number, extra: Partial<PlayerProfileMatch> = {}, position = 'F'): ComparisonInput => ({
    player: { id: 1, name: 'A', position },
    stat: { playerId: '1', name: 'A', goals, assists: 1, appearances: count, leagueGoals: goals, leagueAssists: 1, europaGoals: 0, europaAssists: 0 },
    matches: Array.from({ length: count }, (_, index) => match(index, extra)),
    awards: 0
});
const row = (result: ReturnType<typeof comparePlayers>, label: string, part: 'totals' | 'rates' = 'totals') => result[part].find((entry) => entry.label === label);

describe('comparePlayers', () => {
    it('compares two goalkeepers by saves', () => {
        const keeper = (saves: number, conceded: number) => {
            const entry = input(5, 0, {}, 'G');
            const leagueDetail = { matches: 5, shots: 0, shotsOnTarget: 0, foulsCommitted: 0, foulsSuffered: 0, offsides: 0, saves, conceded };
            return { ...entry, stat: { ...entry.stat!, leagueDetail } };
        };
        const result = comparePlayers(keeper(8, 2), keeper(9, 6));
        expect(row(result, 'Kurtarış yüzdesi')).toEqual({ label: 'Kurtarış yüzdesi', values: ['%80', '%60'], leader: 0 });
        expect(row(result, 'Kurtarış')?.leader).toBe(1);
        expect(row(result, 'Şut')).toBeUndefined();
    });

    it('marks the higher value and leaves equal ones plain', () => {
        const result = comparePlayers(input(10, 5), input(5, 4));
        expect(row(result, 'Dakika')).toEqual({ label: 'Dakika', values: ['900', '450'], leader: 0 });
        expect(row(result, 'Asist')?.leader).toBeNull();
        expect(row(result, 'Gol', 'rates')).toEqual({ label: 'Gol', values: ['0,50', '0,80'], leader: 1 });
        expect(row(result, 'Puan ortalaması')).toBeUndefined();
    });

    it('gives no rates while a player has few minutes', () => {
        const result = comparePlayers(input(10, 5), input(4, 4));
        expect(result.rates).toEqual([]);
        expect(result.tooFewMinutes).toEqual([false, true]);
    });

    it('keeps cup minutes out of the rates and out of the starts', () => {
        const left = input(5, 5);
        left.matches.push(match(50, { competition: 'Türkiye Kupası' }), match(51, { competition: 'Hazırlık' }));
        const result = comparePlayers(left, input(5, 4));
        expect(row(result, 'Dakika')?.values[0]).toBe('540');
        expect(row(result, 'İlk 11')?.values[0]).toBe('5');
        expect(row(result, 'Gol', 'rates')?.values[0]).toBe('1,00');
    });

    it('does not guess when match rows are missing', () => {
        const left = input(10, 5);
        left.matches = left.matches.slice(0, 8);
        const result = comparePlayers(left, { ...input(10, 5), matches: [], awards: null });
        expect(row(result, 'Dakika')?.values).toEqual(['720+', '-']);
        expect(row(result, 'İlk 11')).toBeUndefined();
        expect(result.rates).toEqual([]);
    });

    it('does not rank a rating average of very few matches', () => {
        const right = input(5, 0, { rating: 7 });
        const left = input(5, 0);
        left.matches[0].rating = 9;
        expect(row(comparePlayers(left, right), 'Puan ortalaması')).toEqual({ label: 'Puan ortalaması', values: ['9,0', '7,0'], leader: null });
    });

    it('shows clean sheets for two goalkeepers', () => {
        const result = comparePlayers(input(6, 0, {}, 'G'), input(5, 0, { score: { fenerbahce: '1', opponent: '1' } }, 'G'));
        expect(row(result, 'Gol yemediği maç')).toEqual({ label: 'Gol yemediği maç', values: ['6', '0'], leader: 0 });
        expect(row(result, 'Gol')).toBeUndefined();
        expect(result.rates).toEqual([]);
    });
});

describe('playsSimilarPosition', () => {
    it('groups real roles and falls back to the general position', () => {
        expect(playsSimilarPosition({ position: 'M', role: 'RW' }, { position: 'F', role: 'ST' })).toBe(true);
        expect(playsSimilarPosition({ position: 'D', role: 'CB' }, { position: 'D', role: 'LB' })).toBe(false);
        expect(playsSimilarPosition({ position: 'D', role: 'CB' }, { position: 'D' })).toBe(true);
    });
});
