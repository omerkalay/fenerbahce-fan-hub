import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildPlayerMatchRecord, syncPlayerMatches } = await import('./playerMatches.js');

const DATE = Date.UTC(2026, 11, 18, 17);
const starters = Array.from({ length: 11 }, (_, index) => ({ name: `Starter ${index + 1}`, jersey: String(index + 1) }));
const match = {
    league: 'tur.1',
    homeTeam: { id: '9', name: 'Konyaspor', score: '1' },
    awayTeam: { id: '436', name: 'Fenerbahce', score: '3' },
    events: [
        { isGoal: true, player: 'Starter 9', assist: 'Sub One', team: '436' },
        { isGoal: true, isOwnGoal: true, player: 'Starter 4', team: '9' },
        { isYellowCard: true, player: 'Starter 4', team: '436' }
    ],
    lineups: {
        home: { teamId: '9', teamName: 'Konyaspor', starters },
        away: {
            teamId: '436',
            teamName: 'Fenerbahce',
            starters: starters.map((player, index) => (index === 8 ? { ...player, rating: 8.1 } : player)),
            bench: [{ name: 'Sub One', jersey: '20' }, { name: 'Unused', jersey: '21' }],
            substitutions: [{ minute: "63'", playerIn: 'Sub One', playerOut: 'Starter 9' }]
        }
    }
};

const createDatabase = (data) => {
    const read = (path) => path.split('/').reduce((node, key) => node?.[key], data);
    return {
        ref: (path) => ({
            once: async () => ({ val: () => read(path) ?? null }),
            set: async (value) => {
                const keys = path.split('/');
                const last = keys.pop();
                keys.reduce((node, key) => (node[key] ??= {}), data)[last] = value;
            }
        })
    };
};

describe('buildPlayerMatchRecord', () => {
    it('keeps only Fenerbahçe players who took the field', () => {
        const record = buildPlayerMatchRecord(match, DATE);
        expect(record).toMatchObject({ opponentName: 'Konyaspor', fenerbahceIsHome: false, score: { fenerbahce: '3', opponent: '1' } });
        expect(record.players).toHaveLength(12);
        expect(record.players[8]).toMatchObject({ goals: 1, rating: 8.1, started: true, out: 63 });
        expect(record.players[3]).toMatchObject({ goals: 0, yellowCards: 1, rating: null });
        expect(record.players[11]).toMatchObject({ name: 'Sub One', started: false, in: 63, assists: 1 });
    });

    it('keeps the match length, when a player was sent off and whether minutes can be trusted', () => {
        const events = [{ isRedCard: true, player: 'Starter 2', team: '436', clock: "71'" }];
        const record = buildPlayerMatchRecord({ ...match, events, statusDetail: 'AET', eventsIncomplete: true }, DATE);
        expect(record).toMatchObject({ length: 120, minutesUnknown: true });
        expect(record.players[1]).toMatchObject({ out: 71, redCards: 1 });
        expect(buildPlayerMatchRecord(match, DATE)).not.toHaveProperty('minutesUnknown');
    });

    it('returns null without a lineup', () => {
        expect(buildPlayerMatchRecord({ ...match, lineups: null }, DATE)).toBeNull();
    });
});

describe('syncPlayerMatches', () => {
    it('reads cached summaries first, asks ESPN for missing ones and skips stored old matches', async () => {
        const day = 24 * 60 * 60 * 1000;
        const fixture = (id, daysAgo, extra = {}) => ({
            id, source: 'espn', competitionKey: 'tur.1', date: new Date(DATE - daysAgo * day).toISOString(), status: { completed: true }, ...extra
        });
        const data = {
            cache: {
                dataSnapshots: { 2026: { fixtures: { data: { matches: [
                    fixture('1', 1), fixture('2', 10), fixture('3', 20),
                    fixture('4', 5, { source: 'sofascore' }), fixture('5', -7, { status: { completed: false } })
                ] } } } },
                matchSummaries: { 1: match },
                playerMatches: { 2026: { 3: { length: 90 } } }
            }
        };
        const fetchImpl = vi.fn(async () => ({ ok: false, status: 404 }));
        const saved = await syncPlayerMatches({ seasonStartYear: 2026, database: createDatabase(data), fetchImpl, now: DATE });
        expect(saved).toBe(1);
        expect(Object.keys(data.cache.playerMatches[2026])).toEqual(['1', '3']);
        expect(fetchImpl.mock.calls.every(([url]) => url.includes('event=2'))).toBe(true);
    });

    it('takes the competition from the fixture list, not from the saved summary', async () => {
        const data = {
            cache: {
                dataSnapshots: { 2026: { fixtures: { data: { matches: [
                    { id: '1', source: 'espn', competitionKey: 'uefa.champions', date: new Date(DATE).toISOString(), status: { completed: true } }
                ] } } } },
                matchSummaries: { 1: match }
            }
        };
        await syncPlayerMatches({ seasonStartYear: 2026, database: createDatabase(data), now: DATE });
        expect(data.cache.playerMatches[2026][1].league).toBe('uefa.champions');
    });
});
