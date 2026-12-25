import { describe, expect, it } from 'vitest';
import { buildPointsRun } from './points-race';

const match = (date: string, own: number, other: number, completed = true) => ({
    date,
    competitions: [{
        status: { type: { completed } },
        competitors: [{ team: { id: '1' }, score: { value: other } }, { team: { id: '436' }, score: { value: own } }]
    }]
});

describe('buildPointsRun', () => {
    it('adds up points in date order', () => {
        expect(buildPointsRun([
            match('2026-09-01T17:00Z', 1, 1),
            match('2026-08-15T17:00Z', 2, 0),
            match('2026-09-10T17:00Z', 0, 1)
        ], '436', 2026)).toEqual([0, 3, 4, 4]);
    });

    it('leaves out unfinished matches and other seasons', () => {
        expect(buildPointsRun([
            match('2026-08-15T17:00Z', 2, 0, false),
            match('2026-05-10T17:00Z', 3, 0),
            { date: '2026-08-20T17:00Z' }
        ], '436', 2026)).toEqual([0]);
    });
});
