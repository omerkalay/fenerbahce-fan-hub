import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildOpponentAnalysis, refreshOpponentAnalysis } = await import('./opponentAnalysis.js');

// Trimmed from an ESPN summary of an upcoming Konyaspor - Fenerbahçe match.
const summary = {
    header: { competitions: [{ competitors: [
        { id: '7648', homeAway: 'home', team: { id: '7648', displayName: 'Konyaspor' } },
        { id: '436', homeAway: 'away', team: { id: '436', displayName: 'Fenerbahce' } }
    ] }] },
    lastFiveGames: [
        { team: { id: '7648', displayName: 'Konyaspor' }, events: [
            { gameDate: '2026-11-27T17:00Z', homeTeamId: '9078', awayTeamId: '7648', homeTeamScore: '1', awayTeamScore: '2', gameResult: 'W', leagueName: 'Turkish Super Lig', opponent: { displayName: 'Alanyaspor' } },
            { gameDate: '2026-11-22T13:00Z', homeTeamId: '7648', awayTeamId: '1895', homeTeamScore: '2', awayTeamScore: '4', gameResult: 'L', leagueName: 'Turkish Super Lig', opponent: { displayName: 'Besiktas' } }
        ] },
        { team: { id: '436', displayName: 'Fenerbahce' }, events: [] }
    ],
    seasonseries: [{ type: 'head-to-head', events: [
        { date: '2026-05-09T17:00:00Z', status: 'post', competitors: [
            { homeAway: 'home', score: '0', team: { id: '7648', displayName: 'Konyaspor' } },
            { homeAway: 'away', score: '3', team: { id: '436', displayName: 'Fenerbahce' } }
        ] },
        { date: '2026-08-22T18:30:00Z', status: 'post', competitors: [
            { homeAway: 'home', score: '4', team: { id: '436', displayName: 'Fenerbahce' } },
            { homeAway: 'away', score: '2', team: { id: '7648', displayName: 'Konyaspor' } }
        ] }
    ] }],
    standings: { groups: [{ header: 'Turkish Super Lig Standings', standings: { entries: [
        { id: '436', stats: [{ name: 'rank', value: 5 }, { name: 'points', value: 30 }, { name: 'gamesPlayed', value: 16 }] },
        { id: '7648', stats: [{ name: 'rank', value: 12 }, { name: 'points', value: 18 }, { name: 'gamesPlayed', value: 16 }] }
    ] } }] }
};

describe('buildOpponentAnalysis', () => {
    it('extracts form, head-to-head and league positions', () => {
        const analysis = buildOpponentAnalysis(summary, { matchId: 14000001, now: 1 });

        expect(analysis.opponent).toMatchObject({ id: '7648', name: 'Konyaspor', standing: { rank: 12, points: 18, played: 16 } });
        expect(analysis.fenerbahceStanding).toMatchObject({ rank: 5 });
        expect(analysis.form.map((game) => game.result)).toEqual(['L', 'W']);
        expect(analysis.form[1]).toMatchObject({ isHome: false, teamScore: 2, opponentScore: 1, opponentName: 'Alanyaspor' });
        expect(analysis.headToHead[0]).toMatchObject({ homeName: 'Fenerbahce', homeScore: 4, awayScore: 2, fenerbahceResult: 'W' });
        expect(analysis.headToHead).toHaveLength(2);
    });

    it('returns empty sections when ESPN has no history and null when nothing is known', () => {
        const analysis = buildOpponentAnalysis({ ...summary, seasonseries: [] }, { matchId: 1 });
        expect(analysis.headToHead).toEqual([]);
        expect(buildOpponentAnalysis({ header: summary.header }, { matchId: 1 })).toBeNull();
    });
});

describe('refreshOpponentAnalysis', () => {
    const makeDatabase = () => {
        const store = { value: 'old' };
        return { store, ref: () => ({ set: async (value) => { store.value = value; }, remove: async () => { store.value = null; } }) };
    };

    it('removes the cached card for cup matches', async () => {
        const database = makeDatabase();
        await refreshOpponentAnalysis({
            nextMatch: { id: 1, startTimestamp: 1, tournament: { uniqueTournament: { id: 96, name: 'Türkiye Kupası' } } },
            database,
            fetchImpl: async () => { throw new Error('should not fetch'); }
        });
        expect(database.store.value).toBeNull();
    });

    it('finds the ESPN event and caches its analysis, falling back to the second host', async () => {
        const database = makeDatabase();
        const kickoff = Date.UTC(2027, 0, 31, 13, 0);
        const calls = [];
        const fetchImpl = async (url) => {
            calls.push(url);
            if (url.includes('site.web.api')) return { ok: false, status: 403 };
            if (url.includes('/schedule')) {
                return { ok: true, json: async () => ({ events: [{ id: '401888195', date: '2027-01-31T13:00Z', competitions: [{ competitors: [
                    { homeAway: 'home', team: { displayName: 'Konyaspor' } },
                    { homeAway: 'away', team: { displayName: 'Fenerbahce' } }
                ] }] }] }) };
            }
            return { ok: true, json: async () => summary };
        };
        await refreshOpponentAnalysis({
            nextMatch: {
                id: 14000002,
                startTimestamp: kickoff / 1000,
                tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { name: 'Trendyol Süper Lig' } },
                homeTeam: { id: 3061, name: 'Konyaspor' },
                awayTeam: { id: 3052, name: 'Fenerbahçe' }
            },
            database,
            fetchImpl
        });
        expect(database.store.value).toMatchObject({ matchId: '14000002', espnEventId: '401888195', league: 'tur.1' });
        expect(calls.some((url) => url.includes('summary?event=401888195'))).toBe(true);
    });

    it('uses the coming league match of a Süper Lig cup opponent and skips similar club names', async () => {
        const event = (id, homeName) => ({ id, date: '2027-05-09T18:00Z', competitions: [{ competitors: [
            { homeAway: 'home', team: { displayName: homeName } },
            { homeAway: 'away', team: { displayName: 'Fenerbahce' } }
        ] }] });
        const fetchImpl = async (url) => ({
            ok: true,
            json: async () => (url.includes('/teams/436/schedule')
                ? { events: [event('1', 'Istanbul Basaksehir'), event('2', 'Konyaspor')] }
                : summary)
        });
        const cupMatch = (name) => ({
            id: 5,
            startTimestamp: Date.UTC(2027, 0, 5) / 1000,
            tournament: { name: 'Super Kupa', uniqueTournament: { name: 'TFF Süper Kupa' } },
            homeTeam: { name },
            awayTeam: { name: 'Fenerbahçe' }
        });
        const database = makeDatabase();
        await refreshOpponentAnalysis({ nextMatch: cupMatch('Konyaspor'), database, fetchImpl });
        expect(database.store.value).toMatchObject({ matchId: '5', espnEventId: '2' });
        await refreshOpponentAnalysis({ nextMatch: cupMatch('İstanbulspor'), database, fetchImpl });
        expect(database.store.value).toBeNull();
    });
});
