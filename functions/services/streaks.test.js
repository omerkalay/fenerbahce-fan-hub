import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildStreaks, refreshStreaks } = await import('./streaks.js');

const match = (day, score, { league = 'tur.1', isHome = true } = {}) => ({
    id: String(day), date: new Date(Date.UTC(2026, 0, day)).toISOString(), league, isHome,
    opponentId: '1', opponentName: 'Rival', fenerbahceScore: score[0], opponentScore: score[1]
});
const find = (streaks, kind, scope) => streaks.find((streak) => streak.kind === kind && streak.scope === scope);

describe('buildStreaks', () => {
    it('counts the running streak, newest match first, next to the longest one', () => {
        const scores = [[1, 0], [0, 0], [1, 1], [2, 1], [0, 1], [1, 1], [0, 0], [3, 3]];
        const unbeaten = find(buildStreaks(scores.map((score, index) => match(index + 1, score)).reverse()), 'unbeaten', 'all');
        expect(unbeaten.matches.map(({ id }) => id)).toEqual(['8', '7', '6']);
        expect(unbeaten.best).toEqual({ length: 4, fromYear: 2026, toYear: 2026 });
    });

    it('lists the same matches once and leaves short or ended streaks out', () => {
        const streaks = buildStreaks([1, 2, 3].map((day) => match(day, [2, 0])));
        expect(streaks.map(({ kind, scope }) => `${kind} ${scope}`)).toEqual(['wins all']);
        expect(buildStreaks([match(1, [1, 0]), match(2, [1, 0])])).toEqual([]);
        expect(buildStreaks([1, 2, 3, 4].map((day) => match(day, day === 4 ? [0, 1] : [1, 0])))).toEqual([]);
    });

    it('keeps league and European streaks apart and shows one goal streak', () => {
        const europe = { league: 'uefa.champions' };
        const streaks = buildStreaks([
            match(1, [1, 2]), match(2, [1, 1], europe), match(3, [1, 2]), match(4, [2, 2], europe), match(5, [1, 2]), match(6, [1, 0], europe)
        ]);
        expect(find(streaks, 'unbeaten', 'europe').matches).toHaveLength(3);
        expect(find(streaks, 'unbeaten', 'league')).toBeUndefined();
        expect(streaks.filter(({ kind }) => kind === 'scoring')).toHaveLength(1);
    });
});

it('keeps the stored streaks when a competition cannot be read', async () => {
    const store = {};
    const database = { ref: (path) => ({ once: async () => ({ val: () => null }), set: async (value) => { store[path] = value; } }) };
    await expect(refreshStreaks({ seasonStartYear: 2026, database, fetchJson: async () => { throw new Error('down'); } })).rejects.toThrow('down');
    expect(store).toEqual({});
});
