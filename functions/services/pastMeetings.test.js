import { describe, expect, it } from 'vitest';
import { buildPastMeetings, RESULTS_ROOT } from './pastMeetings.js';

const side = (id, name, homeAway, score, shootoutScore) => ({
    homeAway, score: { displayValue: String(score), shootoutScore }, team: { id, displayName: name }
});
const event = (id, date, competitors, completed = true) => ({
    id, date, competitions: [{ status: { type: { completed } }, competitors }]
});
const goal = (team, player, minute, extra = {}) => ({
    scoringPlay: true, team: { id: team }, clock: { displayValue: `${minute}'` }, participants: [{ athlete: { displayName: player } }], ...extra
});

const schedules = {
    'tur.1|2025': [
        event('1', '2025-09-01T17:00Z', [side('436', 'Fenerbahce', 'home', 2), side('432', 'Galatasaray', 'away', 1)]),
        event('2', '2026-02-01T17:00Z', [side('432', 'Galatasaray', 'home', 1), side('436', 'Fenerbahce', 'away', 1)]),
        event('9', '2026-03-01T17:00Z', [side('1895', 'Besiktas', 'home', 3), side('436', 'Fenerbahce', 'away', 0)])
    ],
    'uefa.europa|2024': [event('3', '2025-03-01T17:00Z', [side('432', 'Galatasaray', 'home', 1, 4), side('436', 'Fenerbahce', 'away', 0, 2)])],
    'club.friendly|2025': [event('8', '2025-07-20T17:00Z', [side('436', 'Fenerbahce', 'home', 4), side('432', 'Galatasaray', 'away', 0)])],
    'tur.1|2026': [event('4', '2027-03-21T17:00Z', [side('436', 'Fenerbahce', 'home', 0), side('432', 'Galatasaray', 'away', 0)], false)]
};
const details = {
    1: [goal('436', 'Talisca', 12, { penaltyKick: true }), goal('436', 'Davinson Sanchez', 40, { ownGoal: true }), goal('432', 'Victor Osimhen', 80)],
    // One goal too many for the 1-1 score.
    2: [goal('436', 'Talisca', 5), goal('432', 'Victor Osimhen', 9), goal('432', 'Victor Osimhen', 70)],
    3: [goal('432', 'Victor Osimhen', 30)]
};

const makeWorld = () => {
    const store = {};
    const calls = [];
    return {
        store,
        calls,
        database: { ref: (path) => ({
            once: async () => ({ val: () => (path === RESULTS_ROOT
                ? Object.fromEntries(Object.entries(store).map(([key, value]) => [key.split('/').pop(), value])) : null) }),
            set: async (value) => { store[path] = value; }
        }) },
        fetchJson: async (path) => {
            calls.push(path);
            const schedule = path.match(/^(.+)\/teams\/436\/schedule\?season=(\d+)$/);
            if (schedule) return { events: schedules[`${schedule[1]}|${schedule[2]}`] || [] };
            return { header: { competitions: [{ details: details[path.split('event=')[1]] }] } };
        }
    };
};
const options = { opponentId: '432', summary: {}, kickoffMs: Date.UTC(2027, 2, 21, 17) };

describe('buildPastMeetings', () => {
    it('counts the record and lists the latest meetings with scorers', async () => {
        const meetings = await buildPastMeetings({ ...options, ...makeWorld() });
        expect(meetings.record).toEqual({ played: 3, won: 1, drawn: 1, lost: 1 });
        expect(meetings.matches.map((match) => match.id)).toEqual(['2', '1', '3']);
        expect(meetings.matches[1].goals).toMatchObject([
            { player: 'Talisca', team: '436', isPenalty: true },
            { player: 'Davinson Sanchez', team: '436', isOwnGoal: true },
            { player: 'Victor Osimhen', team: '432' }
        ]);
        expect(meetings.matches[2].shootout).toEqual({ fenerbahce: 2, opponent: 4 });
    });

    it('leaves the scorers out when they do not add up to the score', async () => {
        const meetings = await buildPastMeetings({ ...options, ...makeWorld() });
        expect(meetings.matches[0]).not.toHaveProperty('goals');
    });

    it('reads finished seasons and known scorers only once', async () => {
        const world = makeWorld();
        const first = await buildPastMeetings({ ...options, ...world });
        expect(Object.keys(world.store)).toEqual([`${RESULTS_ROOT}/2024`, `${RESULTS_ROOT}/2025`]);
        world.calls.length = 0;
        await buildPastMeetings({ ...options, ...world, knownMeetings: first.matches });
        expect(world.calls.filter((path) => /season=202[45]/.test(path))).toEqual([]);
        expect(world.calls.filter((path) => path.includes('/summary'))).toEqual(['tur.1/summary?event=2']);
    });

    it('ignores friendlies stored by an earlier version', async () => {
        const world = makeWorld();
        world.store[`${RESULTS_ROOT}/2025`] = { matches: [
            { id: '8', league: 'club.friendly', date: '2025-07-20T17:00Z', opponentId: '432', fenerbahceScore: 0, opponentScore: 0 }
        ] };
        const meetings = await buildPastMeetings({ ...options, ...world });
        expect(meetings.record.played).toBe(1);
        expect(meetings.matches.map((match) => match.id)).toEqual(['3']);
    });

    it('lists a friendly without counting it', async () => {
        const summary = { seasonseries: [{ type: 'head-to-head', events: [{
            id: '7', date: '2022-12-03T16:00:00Z', statusType: { completed: true }, competitionName: '2022 Club Friendly',
            competitors: [
                { homeAway: 'home', score: '0', team: { id: '436', displayName: 'Fenerbahce' } },
                { homeAway: 'away', score: '0', team: { id: '102', displayName: 'Villarreal' } }
            ]
        }] }] };
        const meetings = await buildPastMeetings({ ...options, ...makeWorld(), opponentId: '102', summary });
        expect(meetings.record.played).toBe(0);
        expect(meetings.matches).toMatchObject([{ id: '7', isFriendly: true, league: 'club.friendly' }]);
    });
});
