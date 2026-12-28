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
        ['Türkiye Kupası', { id: 96, name: 'Türkiye Kupası' }],
        ['Süper Kupa', { id: 505, name: 'TFF Süper Kupa' }],
        ['friendly', { id: 853, name: 'Club Friendly Games' }]
    ])('says at once that a %s match has no live data', async (_, uniqueTournament) => {
        const database = makeDatabase({ 'cache/nextMatch': { id: 'match-1', tournament: { name: uniqueTournament.name, uniqueTournament } } });
        const res = makeRes();

        await createLiveMatchHandler({ database })({}, res);

        expect(res._json).toEqual({ matchState: 'unsupported' });
        expect(database.ref).toHaveBeenCalledTimes(1);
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
