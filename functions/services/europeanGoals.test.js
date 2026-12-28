import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshEuropeanGoals } = await import('./europeanGoals.js');

const event = (id, date, score, opponentScore) => ({
    id, date, competitions: [{ status: { type: { completed: true } }, competitors: [
        { homeAway: 'home', team: { id: '436', displayName: 'Fenerbahce' }, score: { displayValue: String(score) } },
        { homeAway: 'away', team: { id: '364', displayName: 'Liverpool' }, score: { displayValue: String(opponentScore) } }
    ] }]
});
const goal = (id, team) => ({ text: 'left footed shot', play: {
    id, type: { type: 'goal' }, clock: { displayValue: "29'" }, team: { displayName: team },
    participants: [{ athlete: { displayName: 'Scorer' } }], fieldPositionX: 90, fieldPositionY: 40
} });
const summary = (...commentary) => ({ commentary, header: { competitions: [{ competitors: [
    { team: { id: '436', displayName: 'Fenerbahce' } }, { team: { id: '364', displayName: 'Liverpool' } }
] }] } });

describe('refreshEuropeanGoals', () => {
    it('reads each finished European match once and asks again while goals are missing', async () => {
        const store = { 'cache/fenerbahceResults': Object.fromEntries(Array.from({ length: 10 }, (_, index) => [2016 + index, { matches: [] }])) };
        const database = { ref: (path) => ({ once: async () => ({ val: () => store[path] ?? null }), set: async (value) => { store[path] = structuredClone(value); } }) };
        const answers = {
            'uefa.champions/teams/436/schedule?season=2026': { events: [event('2', '2026-11-04T20:00Z', 1, 1), event('1', '2026-09-10T20:00Z', 1, 0)] },
            'tur.1/teams/436/schedule?season=2026': { events: [event('9', '2026-10-04T20:00Z', 3, 0)] },
            'uefa.champions/summary?event=1': summary(goal('a', 'Fenerbahce')),
            'uefa.champions/summary?event=2': summary(goal('b', 'Liverpool'))
        };
        const fetchJson = vi.fn(async (path) => answers[path] ?? { events: [] });
        const run = () => refreshEuropeanGoals({ seasonStartYear: 2026, database, fetchJson, now: 5 });

        const matches = await run();
        expect(matches.map((match) => match.id)).toEqual(['1', '2']);
        expect(matches[0].goals).toEqual([{ clock: "29'", player: 'Scorer', x: 90, y: 40, body: 'left', isOwn: true }]);
        expect(matches[1].goals.map((entry) => entry.isOwn)).toEqual([false]);
        expect(store['cache/europeanGoals']).toMatchObject({ seasonStartYear: 2026, updatedAt: 5 });

        fetchJson.mockClear();
        await run();
        expect(fetchJson.mock.calls.flat().filter((path) => path.includes('summary'))).toEqual(['uefa.champions/summary?event=2']);
    });
});
