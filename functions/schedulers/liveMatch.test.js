import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');
const { runUpdateLiveMatch } = await import('./liveMatch.js');

const KICKOFF = Date.parse('2027-01-16T17:00:00Z');
const liveMatch = {
    matchState: 'in',
    startTimestamp: KICKOFF / 1000,
    homeTeam: { name: 'Fenerbahce', score: '1' },
    awayTeam: { name: 'Amed SFK', score: '0' }
};
const nextMatch = {
    id: 77,
    startTimestamp: KICKOFF / 1000,
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 207011, name: 'Amedspor' },
    tournament: { uniqueTournament: { name: 'Trendyol Süper Lig' } }
};
const eventWithScores = (state, home, away) => ({
    id: '401888360',
    date: new Date(KICKOFF).toISOString(),
    status: { type: { state, completed: state === 'post' } },
    competitions: [{ competitors: [
        { homeAway: 'home', score: home, team: { id: '436', displayName: 'Fenerbahce' } },
        { homeAway: 'away', score: away, team: { id: '132335', displayName: 'Amed SFK' } }
    ] }]
});

describe('odd ESPN answers during a match', () => {
    let writes;
    let health;

    beforeEach(() => {
        vi.useFakeTimers({ now: KICKOFF + 60 * 60 * 1000 });
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        writes = [];
        health = [];
        const data = {
            'cache/nextMatch': nextMatch,
            'cache/liveMatch': liveMatch,
            'predictions/matches/77/distribution': { total: 1 }
        };
        const makeRef = (path) => ({
            once: async () => ({ val: () => data[path] ?? null }),
            child: (key) => makeRef(`${path}/${key}`),
            set: async () => { writes.push(path); },
            remove: async () => { writes.push(path); },
            transaction: async () => { writes.push(path); return { committed: false }; },
            update: async (value) => { (path === 'ops/health/liveMatchScheduler' ? health : writes).push(value.status); }
        });
        config.db.ref = vi.fn((path) => makeRef(path || ''));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    const run = async (response) => {
        vi.stubGlobal('fetch', async () => response);
        await runUpdateLiveMatch();
    };

    it.each(['in', 'post'])('leaves everything as it was when the score is missing (%s)', async (state) => {
        await run({ ok: true, json: async () => ({ events: [eventWithScores(state, undefined, '0')] }) });
        expect(health.at(-1)).toBe('score-missing');
        expect(writes).toEqual([]);
    });

    it.each([
        ['fails', { ok: false, status: 503 }],
        ['sends an empty list', { ok: true, json: async () => ({ events: [] }) }]
    ])('keeps the running match when ESPN %s', async (_label, response) => {
        await run(response);
        expect(health.at(-1)).toBe('espn-gap');
        expect(writes).toEqual([]);
    });

    it.each([
        ['a full time at the 60th minute', 'post', '1'],
        ['a goal less', 'in', '0']
    ])('waits for a second answer before it believes %s', async (_label, state, home) => {
        liveMatch.matchId = '401888360';
        await run({ ok: true, json: async () => ({ events: [eventWithScores(state, home, '0')] }) });
        expect(health.at(-1)).toBe('confirming');
        expect(writes).toEqual(['ops/liveClaim']);
    });
});
