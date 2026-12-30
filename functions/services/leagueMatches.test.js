import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshLeagueMatches } = await import('./leagueMatches.js');

const event = (id, date, home, away, { completed = true, season = 2026 } = {}) => ({
    id, date, season: { year: season }, competitions: [{ status: { type: { completed } }, competitors: [
        { homeAway: 'home', team: { id: home[0], displayName: home[1] }, score: String(home[2]) },
        { homeAway: 'away', team: { id: away[0], displayName: away[1] }, score: String(away[2]) }
    ] }]
});
const play = (type, teamId, player, clock) => ({
    type: { text: type }, team: { id: teamId }, clock: { displayValue: clock },
    scoringPlay: type === 'Goal' || type === 'Penalty - Scored', participants: [{ athlete: { displayName: player } }]
});

const stats = (teamId, shots) => ({ team: { id: teamId }, statistics: [['totalShots', shots], ['shotsOnTarget', 4], ['possessionPct', 50.2], ['wonCorners', 5], ['totalPasses', 400], ['accuratePasses', 300]]
    .map(([name, value]) => ({ name, displayValue: String(value) })) });
const boxscore = (home, away) => ({ teams: [stats(home, 12), stats(away, 7)] });

describe('refreshLeagueMatches', () => {
    it('reads each finished match once, misses included, and asks again for failed or incomplete ones', async () => {
        const store = { 'cache/leagueMatches': { seasonStartYear: 2025, matchIds: ['1'], penalties: [{ matchId: 'old' }] } };
        const database = { ref: (path) => ({ once: async () => ({ val: () => store[path] ?? null }), set: async (value) => { store[path] = structuredClone(value); } }) };
        const fener = (goals) => ['436', 'Fenerbahce', goals];
        const answers = {
            'tur.1/scoreboard?dates=2026&limit=1000': { events: [
                event('0', '2026-05-01T17:00Z', fener(1), ['1', 'Old', 0], { season: 2025 }),
                event('1', '2026-08-22T18:30Z', fener(1), ['7648', 'Konyaspor', 0]),
                event('2', '2026-11-21T16:00Z', ['995', 'Kocaelispor', 2], fener(2)),
                event('3', '2026-12-05T16:00Z', ['7914', 'Istanbul Basaksehir', 1], fener(0))
            ] },
            'tur.1/scoreboard?dates=2027&limit=1000': { events: [event('4', '2027-01-16T16:00Z', ['132335', 'Amed SFK', 0], fener(0), { completed: false })] },
            'tur.1/summary?event=1': { boxscore: boxscore('436', '7648'), keyEvents: [
                play('Penalty - Missed', '436', 'Mason Greenwood', "20'"), play('Penalty - Saved', '7648', 'Keeper', "20'"), play('Goal', '436', 'Talisca', "60'")
            ] },
            'tur.1/summary?event=2': { boxscore: boxscore('995', '436'), keyEvents: [
                play('Goal', '436', 'Nene', "61'"), play('Penalty - Scored', '995', 'Berkan Kutlu', "71'"), play('Goal', '995', 'Petkovic', "80'"), play('Goal', '436', 'Muriqi', "90'")
            ] },
            'tur.1/summary?event=3': { boxscore: boxscore('7914', '436'), keyEvents: [] }
        };
        const fetchJson = vi.fn(async (path) => {
            if (!answers[path]) throw new Error('offline');
            return answers[path];
        });
        const run = () => refreshLeagueMatches({ seasonStartYear: 2026, database, fetchJson, now: 5 });

        await run();
        const saved = store['cache/leagueMatches'];
        expect(saved.penalties).toEqual([
            { matchId: '2', date: '2026-11-21T16:00Z', teamId: '995', opponentId: '436', player: 'Berkan Kutlu', clock: "71'", scored: true },
            { matchId: '1', date: '2026-08-22T18:30Z', teamId: '436', opponentId: '7648', player: 'Mason Greenwood', clock: "20'", scored: false }
        ]);
        const drop = { matchId: '2', date: '2026-11-21T16:00Z', lead: { own: 1, other: 0 }, score: { own: 2, other: 2 }, points: 2 };
        expect(saved.droppedLeads).toEqual([
            { ...drop, teamId: '995', opponentId: '436', isHome: true, lead: { own: 2, other: 1 } },
            { ...drop, teamId: '436', opponentId: '995', isHome: false }
        ]);
        expect(saved.comebacks).toEqual([
            { ...drop, teamId: '995', opponentId: '436', isHome: true, lead: { own: 0, other: 1 }, points: 1 },
            { ...drop, teamId: '436', opponentId: '995', isHome: false, lead: { own: 1, other: 2 }, points: 1 }
        ]);
        expect(saved.totals['436']).toEqual({
            matches: 2, goals: 3, conceded: 2, shots: 19, shotsOnTarget: 8, shotsAgainst: 19, possession: 100.4, corners: 10, passes: 800, accuratePasses: 600
        });
        expect([...saved.matchIds].sort()).toEqual(['1', '2']);
        expect(Object.keys(saved.teams)).toHaveLength(5);

        fetchJson.mockClear();
        await run();
        expect(fetchJson.mock.calls.flat().filter((path) => path.includes('summary'))).toEqual(['tur.1/summary?event=3']);
        expect(store['cache/leagueMatches'].penalties).toHaveLength(2);
        expect(store['cache/leagueMatches'].totals['436'].matches).toBe(2);
    });
});
