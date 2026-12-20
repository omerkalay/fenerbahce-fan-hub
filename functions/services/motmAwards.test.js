import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { finalizeMotmBallots } = await import('./motmAwards.js');

const createDatabase = (initial) => {
    const data = JSON.parse(JSON.stringify(initial));
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = value;
    };
    return {
        data,
        ref: (path = '') => ({
            once: async () => ({ val: () => getPath(path) ?? null }),
            set: async (value) => setPath(path, value),
            update: async (updates) => Object.entries(updates).forEach(([key, value]) => setPath(key, value)),
            transaction: async (update) => {
                const next = update(getPath(path) ?? null);
                setPath(path, next);
                return { snapshot: { val: () => next } };
            }
        })
    };
};

const KICKOFF = Date.UTC(2026, 11, 18, 17, 0);
const ballot = (matchId, closesAt) => ({
    matchId,
    kickoffAt: KICKOFF,
    opensAt: KICKOFF + 2 * 60 * 60 * 1000,
    closesAt,
    candidates: [{ key: '9', name: 'Kerem Aktürkoğlu' }, { key: '94', name: 'Anderson Talisca' }]
});

describe('finalizeMotmBallots', () => {
    it('records a closed ballot and counts the award for the season', async () => {
        const now = KICKOFF + 30 * 60 * 60 * 1000;
        const database = createDatabase({
            motm: {
                current: 'm1',
                awards: { 2026: { 'kerem-akturkoglu': { name: 'Kerem Aktürkoğlu', count: 2 } } },
                matches: { m1: { ballot: ballot('m1', now - 1000), ballotState: { votes: { 9: 7, 94: 3 } } } }
            }
        });

        const summary = await finalizeMotmBallots({ database, now });

        expect(summary.recorded).toBe(1);
        expect(database.data.motm.awards[2026]['kerem-akturkoglu'].count).toBe(3);
        expect(database.data.motm.matches.m1.result).toMatchObject({
            winnerKey: '9', winnerName: 'Kerem Aktürkoğlu', votes: 7, totalVotes: 10, seasonStartYear: 2026, seasonCount: 3
        });
    });

    it('records a ballot only once', async () => {
        const now = KICKOFF + 30 * 60 * 60 * 1000;
        const database = createDatabase({
            motm: { current: 'm1', matches: { m1: { ballot: ballot('m1', now - 1000), ballotState: { votes: { 94: 1 } } } } }
        });

        await finalizeMotmBallots({ database, now });
        await finalizeMotmBallots({ database, now });

        expect(database.data.motm.awards[2026]['anderson-talisca'].count).toBe(1);
    });

    it('leaves open ballots alone and removes recorded old ones', async () => {
        const now = KICKOFF + 3 * 60 * 60 * 1000;
        const database = createDatabase({
            motm: {
                current: 'm2',
                matches: {
                    m1: { ballot: ballot('m1', now - 1000), ballotState: { votes: { 9: 1 } } },
                    m2: { ballot: ballot('m2', now + 60_000) }
                }
            }
        });

        const summary = await finalizeMotmBallots({ database, now });

        expect(summary).toEqual({ recorded: 1, removed: 1 });
        expect(database.data.motm.matches.m1).toBeUndefined();
        expect(database.data.motm.results.m1).toMatchObject({ winnerKey: '9', winnerName: 'Kerem Aktürkoğlu', seasonCount: 1, kickoffAt: KICKOFF });
        expect(database.data.motm.matches.m2.result).toBeUndefined();
        expect(database.data.motm.awards[2026]['kerem-akturkoglu'].count).toBe(1);
    });
});
