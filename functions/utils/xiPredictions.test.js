import { describe, expect, it } from 'vitest';
import { isSamePlayer, scoreXiPrediction, xiPointsFor } from './xiPredictions.js';

const starter = (name, jersey) => ({ name, jersey: String(jersey) });

describe('xi prediction scoring', () => {
    it('matches by shirt number, full name or surname', () => {
        expect(isSamePlayer({ name: 'Edin Džeko', number: 9 }, starter('E. Dzeko', 9))).toBe(true);
        expect(isSamePlayer({ name: 'Edin Džeko', number: null }, starter('Edin Dzeko', 99))).toBe(true);
        expect(isSamePlayer({ name: 'İrfan Can Kahveci', number: 17 }, starter('Irfan Kahveci', 30))).toBe(true);
        expect(isSamePlayer({ name: 'Fred', number: 35 }, starter('Sofyan Amrabat', 34))).toBe(false);
    });

    it('gives a point per starter with 9+ and 11 bonuses', () => {
        expect(xiPointsFor(8)).toBe(8);
        expect(xiPointsFor(9)).toBe(11);
        expect(xiPointsFor(10)).toBe(12);
        expect(xiPointsFor(11)).toBe(16);
    });

    it('counts each starter once', () => {
        const starters = Array.from({ length: 11 }, (_, index) => starter(`Player ${index + 1}`, index + 1));
        const players = Array.from({ length: 11 }, (_, index) => ({ name: `Player ${index + 1}`, number: index + 1 }));
        expect(scoreXiPrediction(players, starters)).toEqual({ correct: 11, points: 16, perfect: true });
        const duplicate = [...players.slice(0, 10), { name: 'Player 1', number: 1 }];
        expect(scoreXiPrediction(duplicate, starters).correct).toBe(10);
    });
});
