import { describe, expect, it } from 'vitest';
import type { LeagueMatch } from '../types';
import { calculateMatchChances, countMatchChances, toWholePercentages } from './matchChances';

const game = (home: string, away: string, homeGoals: number, awayGoals: number) => ({
    id: `${home}-${away}`, completed: true, home: { id: home }, away: { id: away }, homeGoals, awayGoals
}) as LeagueMatch;
const season = [game('436', '1', 3, 0), game('1', '436', 1, 2), game('436', '2', 2, 0), game('2', '1', 1, 1), game('1', '2', 2, 1), game('2', '436', 0, 1)];

describe('match chances', () => {
    it('favours the stronger side and the home side', () => {
        const [home, neutral, away] = (['home', 'neutral', 'away'] as const).map((venue) => calculateMatchChances('tur.1', season, season, '1', venue)!);
        expect(home.win + home.draw + home.loss).toBeCloseTo(1);
        expect(home.win).toBeGreaterThan(neutral.win);
        expect(neutral.win).toBeGreaterThan(away.win);
        expect(away.win).toBeGreaterThan(away.loss);
    });

    it('gives both sides the same chance when nothing sets them apart', () => {
        const strength = { attack: 1, defence: 1 };
        const chances = countMatchChances({ strengths: new Map([['436', strength], ['1', strength]]), goals: 1.4, homeEdge: 1.2 }, '1', 'neutral')!;
        expect(chances.win).toBeCloseTo(chances.loss);
        expect(chances.draw).toBeGreaterThan(0.2);
    });

    it('says nothing about a club from another competition or without last season', () => {
        expect(calculateMatchChances('tur.1', season, season, '99', 'home')).toBeNull();
        expect(calculateMatchChances('tur.1', season, [], '1', 'home')).toBeNull();
        expect(calculateMatchChances('uefa.europa.conf', season, season, '1', 'home')).toBeNull();
    });

    it('rounds to exactly one hundred', () => {
        expect(toWholePercentages({ win: 0.335, draw: 0.333, loss: 0.332 })).toEqual([34, 33, 33]);
        expect(toWholePercentages({ win: 0.416, draw: 0.246, loss: 0.338 }).reduce((sum, value) => sum + value, 0)).toBe(100);
    });
});
