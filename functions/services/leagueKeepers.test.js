import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { rankKeepers, refreshLeagueKeepers } = await import('./leagueKeepers.js');

const player = (name, [appearances, saves, goalsConceded], abbreviation = 'G') => ({
    id: name, displayName: name, position: { abbreviation },
    statistics: { splits: { categories: [{ stats: Object.entries({ appearances, saves, goalsConceded }).map(([key, value]) => ({ name: key, value })) }] } }
});
const roster = (id, athletes, year = 2026) => ({ season: { year }, team: { id, displayName: `Team ${id}` }, athletes });
const teams = { sports: [{ leagues: [{ teams: [{ team: { id: '1' } }, { team: { id: '2' } }] }] }] };

describe('rankKeepers', () => {
    it('sorts by the share of shots saved and keeps regular keepers only', () => {
        const ranked = rankKeepers([
            roster('1', [player('Good', [10, 30, 10]), player('Reserve', [4, 20, 1]), player('Striker', [10, 0, 9])]),
            roster('2', [player('Best', [9, 40, 10]), player('Defender', [10, 5, 1], 'D')])
        ]);
        expect(ranked.map(({ name }) => name)).toEqual(['Best', 'Good']);
        expect(ranked[1]).toEqual({ id: 'Good', name: 'Good', teamId: '1', teamName: 'Team 1', matches: 10, saves: 30, conceded: 10 });
    });

    it('waits for the third match', () => {
        expect(rankKeepers([roster('1', [player('Early', [2, 9, 1])])])).toEqual([]);
        expect(rankKeepers([])).toEqual([]);
    });
});

describe('refreshLeagueKeepers', () => {
    const run = async (answers) => {
        const store = {};
        const database = { ref: (path) => ({ set: async (value) => { store[path] = value; } }) };
        const fetchJson = async (path) => {
            const answer = answers[path];
            if (!answer) throw new Error(`no answer for ${path}`);
            return answer;
        };
        const result = await refreshLeagueKeepers({ seasonStartYear: 2026, database, fetchJson, now: 5 }).catch((error) => error);
        return { store, result };
    };
    const first = roster('1', [player('One', [5, 10, 5])]);

    it('stores the list of the season', async () => {
        const { store } = await run({ 'tur.1/teams': teams, 'tur.1/teams/1/roster': first, 'tur.1/teams/2/roster': roster('2', [player('Two', [5, 15, 5])]) });
        expect(store['cache/leagueKeepers']).toMatchObject({ seasonStartYear: 2026, updatedAt: 5, keepers: [{ name: 'Two' }, { name: 'One' }] });
    });

    it('keeps the stored list when a team is missing or the numbers are from last season', async () => {
        const missing = await run({ 'tur.1/teams': teams, 'tur.1/teams/1/roster': first });
        expect(missing.result).toBeInstanceOf(Error);
        expect(missing.store).toEqual({});
        const old = await run({ 'tur.1/teams': teams, 'tur.1/teams/1/roster': first, 'tur.1/teams/2/roster': roster('2', [], 2025) });
        expect(old.result).toEqual([]);
        expect(old.store).toEqual({});
    });
});
