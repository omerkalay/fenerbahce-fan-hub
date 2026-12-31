import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { createLiveMatchHandler, createMatchSummaryHandler } = await import('./matches.js');

const snapshot = (value) => ({ val: () => value });
const makeDatabase = (values) => ({
    ref: vi.fn((path) => ({
        once: vi.fn().mockResolvedValue(snapshot(values[path] ?? null))
    }))
});
const makeRes = () => {
    const res = {
        _status: 200,
        _json: null,
        status(code) { res._status = code; return res; },
        json(value) { res._json = value; return res; }
    };
    return res;
};

const scheduledMatch = { id: 'match-1', tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { id: 52, name: 'Trendyol Süper Lig' } } };
const finishedMatch = { matchId: 'match-1', matchState: 'post', homeTeam: {}, awayTeam: {} };

describe('live match cache fallback', () => {
    it('returns the archived final match after the transient live cache is removed', async () => {
        const database = makeDatabase({
            'cache/nextMatch': scheduledMatch,
            'cache/liveMatch': null,
            'cache/lastFinishedMatch': finishedMatch
        });
        const sameMatch = vi.fn((candidate, current) => candidate.matchId === current.id);
        const handler = createLiveMatchHandler({ database, sameMatch });
        const res = makeRes();

        await handler({}, res);

        expect(res._json).toEqual(finishedMatch);
    });

    it('does not show the archived final after nextMatch changes', async () => {
        const database = makeDatabase({
            'cache/nextMatch': { ...scheduledMatch, id: 'match-2' },
            'cache/liveMatch': null,
            'cache/lastFinishedMatch': finishedMatch
        });
        const sameMatch = vi.fn((candidate, current) => candidate.matchId === current.id);
        const handler = createLiveMatchHandler({ database, sameMatch });
        const res = makeRes();

        await handler({}, res);

        expect(res._json).toEqual({ matchState: 'no-match' });
    });

    it.each([
        ['friendly', { id: 853, name: 'Club Friendly Games' }]
    ])('says at once that a %s match has no live data', async (_, uniqueTournament) => {
        const database = makeDatabase({ 'cache/nextMatch': { id: 'match-1', tournament: { name: uniqueTournament.name, uniqueTournament } } });
        const res = makeRes();

        await createLiveMatchHandler({ database })({}, res);

        expect(res._json).toEqual({ matchState: 'unsupported' });
        expect(database.ref).toHaveBeenCalledTimes(1);
    });

    describe('Turkish cup matches', () => {
        const kickoff = 1_799_170_200;
        const cupMatch = { id: 1, startTimestamp: kickoff, tournament: { uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } } };
        const ask = async (liveMatch, minutes) => {
            const at = kickoff * 1000 + minutes * 60_000;
            const res = makeRes();
            const live = liveMatch && { source: 'sofascore', matchState: 'in', lastUpdated: at - liveMatch.age * 60_000 };
            const database = makeDatabase({ 'cache/nextMatch': cupMatch, 'cache/liveMatch': live });
            await createLiveMatchHandler({ database, sameMatch: () => true, now: () => at })({}, res);
            return res._json.matchState;
        };

        it('shows the SofaScore record while it is fresh', async () => {
            expect(await ask({ age: 11 }, 40)).toBe('in');
            expect(await ask({ age: 16 }, 40)).toBe('unsupported');
        });

        it('says how old the score is once SofaScore has missed several turns', async () => {
            const at = kickoff * 1000 + 40 * 60_000;
            const read = async (live) => {
                const res = makeRes();
                const database = makeDatabase({ 'cache/nextMatch': cupMatch, 'cache/liveMatch': { matchState: 'in', ...live } });
                await createLiveMatchHandler({ database, sameMatch: () => true, now: () => at })({}, res);
                return res._json.scoreAgeMs;
            };
            const minutes = (count) => at - count * 60_000;
            expect(await read({ source: 'sofascore', lastUpdated: minutes(9) })).toBeUndefined();
            expect(await read({ source: 'sofascore', lastUpdated: minutes(11) })).toBe(11 * 60_000);
            expect(await read({ source: 'sofascore', displayClock: 'HT', lastUpdated: minutes(11) })).toBeUndefined();
            expect(await read({ lastUpdated: minutes(4) })).toBeUndefined();
            expect(await read({ lastUpdated: minutes(70) })).toBe(70 * 60_000);
            expect(await read({ matchState: 'post', lastUpdated: minutes(70) })).toBeUndefined();
        });

        it('stops promising a score when none has come', async () => {
            expect(await ask(null, 5)).toBe('no-match');
            expect(await ask(null, 16)).toBe('unsupported');
        });
    });
});

describe('match summary cache', () => {
    const summaryOf = (matchState) => ({
        matchState, homeTeam: { id: '436' }, awayTeam: { id: '432' }, events: [], stats: []
    });
    const run = async (cached, fetched) => {
        const set = vi.fn();
        const database = { ref: () => ({ once: async () => snapshot(cached), update: vi.fn(), set }) };
        const res = makeRes();
        await createMatchSummaryHandler({ database, fetchSummary: async () => fetched })({}, res, '401');
        return { res, set };
    };

    it('does not keep a summary read while the match is still on', async () => {
        const live = await run(null, summaryOf('in'));
        expect(live.res._json.matchState).toBe('in');
        expect(live.set).not.toHaveBeenCalled();

        const final = await run(null, summaryOf('post'));
        expect(final.set).toHaveBeenCalledWith(summaryOf('post'));
    });

    it('replaces a stored summary that stopped before the final whistle', async () => {
        const { res, set } = await run(summaryOf('in'), summaryOf('post'));
        expect(res._json.matchState).toBe('post');
        expect(set).toHaveBeenCalledWith(summaryOf('post'));
    });
});
