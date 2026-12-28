import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshFormerPlayers } = await import('./formerPlayers.js');

const NOW = Date.UTC(2026, 11, 28);
const NAMES = ['STRT', 'YC', 'G', 'A'];
const row = (teamId, leagueSlug, year, starts, goals = 0, assists = 0) => ({ teamId, leagueSlug, season: { year }, stats: [starts, 1, goals, assists].map(String) });
const stats = (...statistics) => ({ categories: [{ displayName: 'offensive', names: NAMES, statistics }] });
const athlete = (teamId, displayName, position = 'M') => ({ athlete: { position: { abbreviation: position }, team: { id: teamId, displayName } } });
const log = (...matches) => ({
    names: ['totalGoals', 'goalAssists'],
    events: Object.fromEntries(matches.map(([id, gameDate]) => [id, { id, gameDate, homeTeamId: '90', awayTeamId: '86', homeTeamScore: '0', awayTeamScore: '3', opponent: { id: '90', displayName: 'Deportivo' } }])),
    seasonTypes: [{ categories: [{ events: matches.map(([eventId, , goals, assists]) => ({ eventId, stats: [String(goals), String(assists)] })) }] }]
});
const squad = (...ids) => ({ athletes: ids.map((id) => ({ id, displayName: `Player ${id}` })) });

describe('refreshFormerPlayers', () => {
    let store;
    let athletes;
    let fetchAthlete;
    let squads;
    const run = (options = {}) => refreshFormerPlayers({
        seasonStartYear: 2026, now: NOW, fetchAthlete,
        database: { ref: (path) => ({ once: async () => ({ val: () => store[path] ?? null }), set: async (value) => { store[path] = structuredClone(value); } }) },
        fetchJson: async (path) => squads[path] ?? { athletes: [] },
        ...options
    });

    beforeEach(() => {
        store = {};
        squads = { 'tur.1/teams/436/roster': squad('1'), 'tur.1/teams/436/roster?season=2022': squad('1', '2', '3', '4', '5') };
        const ours = '/stats?team=436&league=tur.1';
        athletes = {
            [`athletes/2${ours}`]: stats(row('436', 'tur.1', 2022, 8), row('436', 'tur.1', 2021, 3)),
            'athletes/2/stats': stats(row('86', 'esp.1', 2026, 16, 5, 8), row('86', 'esp.1', 2025, 25, 4, 9)),
            'athletes/2': athlete('86', 'Real Madrid'),
            'esp.1/athletes/2/gamelog': log(['m1', '2026-12-13T20:00Z', 1, 1], ['m2', '2026-12-20T20:00Z', 0, 1]),
            // Too few starts for us.
            [`athletes/3${ours}`]: stats(row('436', 'tur.1', 2022, 4)),
            // A keeper: his log has saves where others have assists.
            [`athletes/4${ours}`]: stats(row('436', 'tur.1', 2022, 20)),
            'athletes/4/stats': stats(row('166', 'fra.1', 2026, 13)),
            'athletes/4': athlete('166', 'Lille', 'G'),
            'all/athletes/4/gamelog?league=fra.1&season=2026': log(['m3', '2026-12-13T20:00Z', 1, 8]),
            // Retired: nothing this season. Number 5 has no page at all.
            [`athletes/5${ours}`]: null
        };
        fetchAthlete = vi.fn(async (path) => athletes[path] ?? null);
    });

    it('lists players who left with this season’s league numbers', async () => {
        const players = await run();
        expect(players.map(({ id }) => id)).toEqual(['2', '4']);
        expect(players[0]).toMatchObject({ teamId: '86', teamName: 'Real Madrid', league: 'esp.1', isKeeper: false, goals: 5, assists: 8, matches: 2 });
        expect(players[0].lastMatches[0]).toEqual({ id: 'm2', date: '2026-12-20T20:00Z', opponentId: '90', opponentName: 'Deportivo', score: 3, opponentScore: 0, goals: 0, assists: 1 });
        expect(players[1]).toMatchObject({ isKeeper: true, goals: 0, assists: 0, matches: 1, lastMatches: [{ goals: 0, assists: 0 }] });
        expect(store['cache/formerPlayers']).toMatchObject({ seasonStartYear: 2026, updatedAt: NOW });
    });

    it('counts our own starts once a season', async () => {
        await run();
        fetchAthlete.mockClear();
        await run();
        expect(fetchAthlete.mock.calls.flat().filter((path) => path.includes('team=436'))).toEqual([]);
    });

    it('leaves out players who came back or have not played for months', async () => {
        squads['tur.1/teams/436/roster'] = squad('1', '4');
        athletes['esp.1/athletes/2/gamelog'] = log(['m1', '2026-05-02T20:00Z', 1, 1]);
        expect(await run()).toEqual([]);
    });

    it('keeps the stored list on a day ESPN fails', async () => {
        await run();
        const before = store['cache/formerPlayers'];
        fetchAthlete.mockImplementation(async () => { throw new Error('down'); });
        await expect(run()).rejects.toThrow('former players failed');
        await expect(run({ fetchJson: async () => ({ athletes: [] }) })).rejects.toThrow('no Fenerbahçe squad');
        expect(store['cache/formerPlayers']).toBe(before);
    });
});
