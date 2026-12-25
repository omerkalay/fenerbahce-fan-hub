import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshNationalMatches, updateNationalMatches } = await import('./nationalMatches.js');
const { parseNationalSummary } = await import('../utils/nationalMatches.js');
const { toTurkishCountry } = await import('../utils/countryNames.js');

const HOUR = 60 * 60 * 1000;
const KICKOFF = Date.UTC(2027, 2, 26, 17);
const OURS = { 1: 'Kerem Aktürkoğlu', 2: 'Milan Škriniar', 3: 'İsmail Yüksek' };

const createDatabase = (data = {}) => {
    const keysOf = (path) => path.split('/').filter(Boolean);
    const read = (path) => keysOf(path).reduce((node, key) => node?.[key], data);
    const write = (path, value) => {
        const keys = keysOf(path);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = structuredClone(value);
    };
    return {
        data,
        ref: (path = '') => ({
            once: async () => ({ val: () => structuredClone(read(path)) ?? null }),
            set: async (value) => write(path, value),
            remove: async () => write(path, null),
            update: async (updates) => Object.entries(updates).forEach(([key, value]) => write(`${path}/${key}`, value)),
            transaction: async (change) => {
                const next = change(read(path) ?? null);
                if (next === undefined) return { committed: false };
                write(path, next);
                return { committed: true };
            }
        })
    };
};

const team = (id, name, homeAway, score) => ({ homeAway, score, team: { id, displayName: name, logos: [{ href: `${id}.png` }] } });
const fixture = (id, date, completed = false) => ({
    id,
    date: new Date(date).toISOString(),
    league: { slug: 'uefa.euroq' },
    competitions: [{
        competitors: [team('465', 'Türkiye', 'home'), team('468', 'Slovakia', 'away')],
        status: { type: { completed } }
    }]
});
const entry = (id, overrides = {}) => ({ athlete: { id }, starter: true, subbedIn: false, subbedOut: false, ...overrides });
const event = (type, minute, ids, overrides = {}) => ({
    type: { type },
    clock: { displayValue: `${minute}'` },
    participants: ids.map((id) => ({ athlete: { id } })),
    ...overrides
});
const summary = ({ state = 'post', score = ['2', '0'], rosters, keyEvents = [], status = {} } = {}) => ({
    header: {
        competitions: [{
            competitors: [team('465', 'Türkiye', 'home', score[0]), team('468', 'Slovakia', 'away', score[1])],
            status: { type: { state, completed: state === 'post', detail: 'FT', ...status }, displayClock: "62'", period: 2 }
        }]
    },
    rosters: rosters ?? [
        { team: { id: '465' }, roster: [entry('1', { subbedOut: true }), entry('3', { starter: false, subbedIn: true }), entry('90')] },
        { team: { id: '468' }, roster: [entry('2'), entry('91')] }
    ],
    keyEvents
});
const END = event('end-regular-time', 90, []);

describe('parseNationalSummary', () => {
    it('counts minutes, goals and assists of our players in both teams', () => {
        const { players } = parseNationalSummary(summary({
            keyEvents: [
                event('goal', 20, ['1', '90'], { scoringPlay: true, team: { id: '465' } }),
                event('own-goal', 30, ['2'], { scoringPlay: true, team: { id: '465' } }),
                event('substitution', 70, ['3', '1']),
                END
            ]
        }), OURS);
        expect(players.map(({ name, minutes, goals, assists }) => [name, minutes, goals, assists])).toEqual([
            ['Kerem Aktürkoğlu', 70, 1, 0],
            ['İsmail Yüksek', 20, 0, 0],
            ['Milan Škriniar', 90, 0, 0]
        ]);
    });

    it('stops counting at a red card and leaves unclear minutes empty', () => {
        const sentOff = parseNationalSummary(summary({ keyEvents: [event('red-card', 55, ['2']), END] }), OURS).players;
        expect(sentOff.find((player) => player.id === '2').minutes).toBe(55);
        // The substitution itself is missing.
        expect(sentOff.find((player) => player.id === '1').minutes).toBeNull();
        expect(sentOff.find((player) => player.id === '3').minutes).toBeNull();
        // ESPN stopped following the match at half-time.
        const cut = parseNationalSummary(summary({ keyEvents: [event('halftime', 45, [])] }), OURS).players;
        expect(cut.find((player) => player.id === '2').minutes).toBeNull();
    });

    it('still names our scorer when there is no lineup', () => {
        const reading = parseNationalSummary(summary({
            rosters: [],
            keyEvents: [event('goal', 20, ['2'], { scoringPlay: true, team: { id: '468' } })]
        }), OURS);
        expect(reading.hasLineup).toBe(false);
        expect(reading.players).toEqual([expect.objectContaining({ id: '2', goals: 1, minutes: null })]);
    });
});

describe('national match refresh', () => {
    const createFetch = (answers) => vi.fn(async (url) => {
        const path = url.split('/soccer/')[1];
        if (!(path in answers)) return { ok: false, status: 404 };
        return { ok: true, json: async () => structuredClone(answers[path]) };
    });
    const answers = {
        'tur.1/teams/436/roster': {
            athletes: [
                { id: '1', displayName: 'Kerem Akturkoglu', citizenship: 'Türkiye' },
                { id: '9', displayName: 'Young Player' }
            ]
        },
        'fifa.friendly/teams?limit=500': { sports: [{ leagues: [{ teams: [
            { team: { id: '465', displayName: 'Türkiye' } }, { team: { id: '468', displayName: 'Slovakia' } }
        ] }] }] },
        'all/teams/465/schedule?fixture=true': { events: [fixture('10', KICKOFF), fixture('11', KICKOFF + 80 * 24 * HOUR)] },
        'all/teams/465/schedule': { events: [fixture('5', KICKOFF - 120 * 24 * HOUR, true)] },
        'uefa.euroq/summary?event=5': summary({ keyEvents: [END] })
    };
    const squad = [{ id: 7, name: 'Kerem Aktürkoğlu' }];

    it('stores nothing outside a break', async () => {
        const database = createDatabase({ cache: { nationalMatches: { matches: {
            4: { id: '4', date: KICKOFF - 30 * 24 * HOUR, state: 'post', done: true, home: { id: '465' }, away: { id: '1' }, players: [{ id: '1' }] }
        } } } });
        const fetchImpl = createFetch(answers);
        expect(await refreshNationalMatches({ squad, database, fetchImpl, now: KICKOFF - 10 * 24 * HOUR })).toBe(0);
        expect(database.data.cache.nationalMatches).toBeUndefined();
        expect(fetchImpl).toHaveBeenCalledTimes(3);

        const idle = vi.fn();
        expect(await updateNationalMatches({ database, fetchImpl: idle, now: KICKOFF })).toBe(0);
        expect(idle).not.toHaveBeenCalled();
    });

    it('lists the coming match, follows it and sends each goal once', async () => {
        const database = createDatabase({ notifications: {
            on: { fcmToken: 'tok-on', defaultOptions: { liveGoals: true } },
            off: { fcmToken: 'tok-off', defaultOptions: { liveGoals: true, nationalGoals: false } }
        } });
        await refreshNationalMatches({ squad, database, fetchImpl: createFetch(answers), now: KICKOFF - 48 * HOUR });
        const stored = () => database.data.cache.nationalMatches.matches;
        expect(Object.keys(stored())).toEqual(['10']);
        expect(stored()['10']).toMatchObject({ away: { name: 'Slovakya' }, expected: [{ id: '1', name: 'Kerem Aktürkoğlu', teamId: '465' }] });
        expect(database.data.ops.nationalMatches.nextCheckAt).toBe(KICKOFF - HOUR);

        const messaging = { sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) })) };
        const goal = event('goal', 62, ['1'], { scoringPlay: true, team: { id: '465' } });
        const run = (answer, now) => updateNationalMatches({
            database, messaging, fetchImpl: createFetch({ 'uefa.euroq/summary?event=10': answer }), now
        });

        await run(summary({ state: 'in', score: ['0', '0'] }), KICKOFF + HOUR);
        expect(messaging.sendEach).not.toHaveBeenCalled();
        await run(summary({ state: 'in', score: ['1', '0'], keyEvents: [goal] }), KICKOFF + 1.4 * HOUR);
        await run(summary({ state: 'in', score: ['1', '0'], keyEvents: [goal] }), KICKOFF + 1.5 * HOUR);
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        const [message, ...others] = messaging.sendEach.mock.calls[0][0];
        expect(others).toEqual([]);
        expect(message.token).toBe('tok-on');
        expect(message.data).toMatchObject({
            title: 'Kerem Aktürkoğlu gol attı',
            body: "Milli maç · Türkiye 1-0 Slovakya · 62'"
        });
        expect(Object.values(database.data.notificationFeed.items)).toHaveLength(1);

        const final = summary({ score: ['1', '0'], keyEvents: [goal, event('substitution', 70, ['3', '1']), END] });
        await run(final, KICKOFF + 2 * HOUR);
        expect(stored()['10'].done).toBe(false);
        await run(final, KICKOFF + 2.5 * HOUR);
        expect(stored()['10']).toMatchObject({ done: true, players: [{ minutes: 70, goals: 1 }] });
        expect(database.data.ops.nationalMatches.nextCheckAt).toBeUndefined();
    });

    it('only lists a goal scored at night in Istanbul', async () => {
        const night = Date.parse('2027-03-27T00:00:00Z');
        const database = createDatabase({
            cache: { nationalMatches: { matches: { 10: {
                id: '10', league: 'uefa.euroq', date: night, state: 'pre',
                home: { id: '465', name: 'Türkiye' }, away: { id: '468', name: 'Slovakya' }
            } } } },
            ops: { nationalMatches: { nextCheckAt: night, ourPlayers: OURS } },
            notifications: { on: { fcmToken: 'tok-on' } }
        });
        const messaging = { sendEach: vi.fn() };
        const goal = event('goal', 62, ['1'], { scoringPlay: true, team: { id: '465' } });
        const fetchImpl = createFetch({
            'uefa.euroq/summary?event=10': summary({ state: 'in', score: ['1', '0'], keyEvents: [goal] })
        });
        await updateNationalMatches({ database, messaging, fetchImpl, now: night + HOUR });
        expect(messaging.sendEach).not.toHaveBeenCalled();
        expect(Object.values(database.data.notificationFeed.items)).toHaveLength(1);
    });

    it('gives up on a match ESPN never closes', async () => {
        const database = createDatabase({
            cache: { nationalMatches: { matches: { 10: { id: '10', league: 'uefa.euroq', date: KICKOFF, state: 'in' } } } },
            ops: { nationalMatches: { nextCheckAt: KICKOFF, ourPlayers: OURS } }
        });
        await updateNationalMatches({ database, messaging: {}, fetchImpl: vi.fn(), now: KICKOFF + 5 * HOUR });
        expect(database.data.cache.nationalMatches.matches['10']).toMatchObject({ done: true, unplayed: true });
        expect(database.data.ops.nationalMatches.nextCheckAt).toBeUndefined();
    });
});

describe('toTurkishCountry', () => {
    it('translates ESPN country names', () => {
        expect(['Belgium', 'England', 'Bosnia-Herzegovina', 'Kosovo', 'Ivory Coast', 'Atlantis'].map(toTurkishCountry))
            .toEqual(['Belçika', 'İngiltere', 'Bosna-Hersek', 'Kosova', 'Fildişi Sahili', 'Atlantis']);
    });
});
