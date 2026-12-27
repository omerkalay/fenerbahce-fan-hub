import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildOpponentSquad } = await import('./opponentSquad.js');

const NOW = Date.UTC(2026, 11, 27);
const match = (id, date, slug, completed = true) => ({
    id, date, league: { slug }, competitions: [{ status: { type: { completed } } }]
});
const summaryWith = (starterCount) => ({
    header: { competitions: [{ competitors: [
        { homeAway: 'home', team: { id: '7', displayName: 'Kocaelispor' } },
        { homeAway: 'away', team: { id: '997', displayName: 'Trabzonspor' } }
    ] }] },
    rosters: ['7', '997'].map((teamId) => ({
        team: { id: teamId },
        formation: '4-3-3',
        roster: Array.from({ length: starterCount }, (_, index) => ({
            starter: true,
            jersey: String(index + 1),
            formationPlace: String(index + 1),
            position: { displayName: 'Defender', abbreviation: 'D' },
            athlete: { displayName: `Team ${teamId} Player ${index + 1}` }
        }))
    }))
});
const athlete = (displayName, goals, assists) => ({
    displayName,
    statistics: { splits: { categories: [{ stats: [{ name: 'totalGoals', value: goals }, { name: 'goalAssists', value: assists }] }] } }
});
const roster = (year) => ({
    season: { year },
    athletes: [athlete('A', 4, 2), athlete('B', 2, 4), athlete('C', 11, 4), athlete('D', 1, 0), athlete('E', 0, 0)]
});
const schedule = { events: [
    match('1', '2026-12-13T16:00Z', 'tur.1'),
    match('2', '2026-12-21T17:00Z', 'tur.1'),
    match('3', '2026-12-26T17:00Z', 'club.friendly'),
    match('4', '2027-01-10T17:00Z', 'tur.1', false)
] };
const fetcher = (answers, calls = []) => async (path) => {
    calls.push(path);
    if (!(path in answers)) throw new Error('ESPN is down');
    return answers[path];
};

describe('buildOpponentSquad', () => {
    it('reads the last official eleven and the top three', async () => {
        const calls = [];
        const squad = await buildOpponentSquad({ opponentId: '997', now: NOW, fetchJson: fetcher({
            'all/teams/997/schedule': schedule,
            'tur.1/summary?event=2': summaryWith(11),
            'tur.1/teams/997/roster': roster(2026)
        }, calls) });
        expect(squad.lastLineup).toMatchObject({ date: '2026-12-21T17:00Z', opponentName: 'Kocaelispor', formation: '4-3-3' });
        expect(squad.lastLineup.starters).toHaveLength(11);
        expect(squad.lastLineup.starters[0].name).toBe('Team 997 Player 1');
        expect(squad.topScorers.map((player) => player.name)).toEqual(['C', 'A', 'B']);
        expect(calls).toHaveLength(3);
    });

    it('goes one match back without a full eleven and ignores last season’s goals', async () => {
        const squad = await buildOpponentSquad({ opponentId: '997', now: NOW, fetchJson: fetcher({
            'all/teams/997/schedule': schedule,
            'tur.1/summary?event=2': summaryWith(9),
            'tur.1/summary?event=1': summaryWith(11),
            'tur.1/teams/997/roster': roster(2025)
        }) });
        expect(squad.lastLineup.date).toBe('2026-12-13T16:00Z');
        expect(squad.topScorers).toBeNull();
    });

    it('keeps the stored parts when ESPN does not answer', async () => {
        const known = { lastLineup: { date: 'x' }, topScorers: [{ name: 'C', goals: 1, assists: 0 }] };
        expect(await buildOpponentSquad({ opponentId: '997', known, now: NOW, fetchJson: fetcher({}) })).toEqual(known);
        expect(await buildOpponentSquad({ opponentId: '997', known, now: NOW, fetchJson: fetcher({ 'all/teams/997/schedule': schedule }) })).toEqual(known);
    });
});
