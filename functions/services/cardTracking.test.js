import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshCardTracking, setCardAdjustment, getCardSummary } = await import('./cardTracking.js');
const { handleAdminRoute } = await import('../handlers/adminRouter.js');
const { extractMatchCards, computeCardCounts, matchSquadPlayer } = await import('../utils/cardTracking.js');

const createDatabase = (initial = {}) => {
    const data = JSON.parse(JSON.stringify(initial));
    const split = (path) => path.split('/').filter(Boolean);
    const getPath = (path) => split(path).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = split(path);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        // Firebase stores neither null nor empty lists.
        const stored = value === null ? null : JSON.parse(JSON.stringify(value, (_key, item) => (
            Array.isArray(item) && item.length === 0 ? undefined : item
        )) ?? 'null');
        if (stored === null) delete parent[last];
        else parent[last] = stored;
    };
    let pushes = 0;
    const ref = (path = '') => ({
        once: async () => ({ val: () => structuredClone(getPath(path) ?? null) }),
        set: async (value) => setPath(path, value),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => setPath(`${path}/${key}`, value)),
        push: (value) => {
            const key = `push-${++pushes}`;
            if (value !== undefined) setPath(`${path}/${key}`, value);
            return { key };
        },
        transaction: async (update) => {
            const next = update(getPath(path) ?? null);
            if (next === undefined) return { committed: false };
            setPath(path, next);
            return { committed: true };
        }
    });
    return { data, ref };
};

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 7, 15, 18);
const matchDate = (index) => START + index * 7 * DAY;
const card = (name, kind = 'yellow-card', id = name.length) => ({
    type: { type: kind },
    team: { id: '436' },
    participants: [{ athlete: { id: String(id), displayName: name } }]
});
const summaryOf = (events) => ({
    keyEvents: events,
    boxscore: {
        teams: [{
            team: { id: '436' },
            statistics: [
                { name: 'yellowCards', displayValue: String(events.filter((event) => event.type.type === 'yellow-card').length) },
                { name: 'redCards', displayValue: String(events.filter((event) => event.type.type === 'red-card').length) }
            ]
        }]
    }
});

/** One array of card events per finished league match. */
const createEspn = (matches) => vi.fn(async (url) => {
    const json = url.includes('/schedule')
        ? {
            events: matches.map((_events, index) => ({
                id: String(1000 + index),
                date: new Date(matchDate(index)).toISOString(),
                competitions: [{ status: { type: { completed: true } }, competitors: [{ team: { id: '9', displayName: 'Rakip' } }] }]
            }))
        }
        : summaryOf(matches[Number(url.match(/event=(\d+)/)[1]) - 1000]);
    return { ok: true, json: async () => json };
});
const squad = [
    { id: 942116, name: 'Mason Greenwood' },
    { id: 187205, name: 'Milan Škriniar' },
    { id: 1085938, name: 'Levent Mercan' }
];
const greenwood = card('Mason Greenwood', 'yellow-card', 276221);
const skriniar = card('Milan Skriniar', 'yellow-card', 175195);
const run = (database, matches) => refreshCardTracking({
    database,
    fetchImpl: createEspn(matches),
    now: matchDate(matches.length - 1) + 4 * DAY
});
const live = (database) => (database.data.admin?.playerStatus || []).map((entry) => [entry.name, entry.status, entry.detail]);

describe('card rules', () => {
    it('reads ESPN cards and notices when ESPN counts more cards than it names', () => {
        expect(extractMatchCards(summaryOf([greenwood])).cards).toEqual([
            { playerKey: '276221', name: 'Mason Greenwood', kind: 'yellow' }
        ]);
        expect(extractMatchCards(summaryOf([greenwood])).complete).toBe(true);
        expect(extractMatchCards({ ...summaryOf([greenwood, skriniar]), keyEvents: [greenwood] }).complete).toBe(false);
        expect(extractMatchCards({}).complete).toBe(false);
    });

    it('leaves the yellow out when the player is sent off in the same match', () => {
        const cards = [{ playerKey: '1', name: 'A', kind: 'yellow' }, { playerKey: '1', name: 'A', kind: 'red' }];
        const single = [{ playerKey: '1', name: 'A', kind: 'yellow' }];
        expect(computeCardCounts({ matches: [{ date: 1, cards: single }, { date: 2, cards }] })[0])
            .toMatchObject({ yellows: 1, reds: 1, ban: 'red' });
        expect(computeCardCounts({ matches: [{ date: 2, cards }], cupMatchTimes: [3] })[0].ban).toBeNull();
        expect(computeCardCounts({ matches: [{ date: 2, cards }, { date: 4 }] })[0].ban).toBeNull();
    });

    it('matches ESPN spellings to the squad and refuses unclear names', () => {
        expect(matchSquadPlayer('Milan Skriniar', squad)?.id).toBe(187205);
        expect(matchSquadPlayer('Munir Mercan', squad)?.id).toBe(1085938);
        expect(matchSquadPlayer('Yigit Demir', [{ id: 5, name: 'Yiğit Efe Demir' }])?.id).toBe(5);
        expect(matchSquadPlayer('Kerem Demir', [{ id: 5, name: 'Yiğit Efe Demir' }])).toBeNull();
    });
});

describe('automatic suspension list', () => {
    it('lists the fourth yellow as a ban, three as a risk, and drops the ban once served', async () => {
        const database = createDatabase({ cache: { squad } });
        const matches = [[greenwood], [greenwood, skriniar], [greenwood, skriniar], [greenwood, skriniar]];
        await run(database, matches);
        expect(live(database)).toEqual([
            ['Mason Greenwood', 'suspended', 'Lig cezalısı · 4 sarı kart'],
            ['Milan Škriniar', 'card-risk', '3 sarı kart']
        ]);
        expect(database.data.cache.playerCards[2026]).toEqual({
            942116: { yellows: 4, reds: 0 },
            187205: { yellows: 3, reds: 0 }
        });
        await run(database, [...matches, []]);
        expect(live(database)).toEqual([['Milan Škriniar', 'card-risk', '3 sarı kart']]);
    });

    it('never touches the admin\'s own entry', async () => {
        const own = { playerId: '942116', source: 'squad', name: 'Mason Greenwood', status: 'doubtful', detail: 'Elle', returnDate: '', updatedAt: 5 };
        const database = createDatabase({ cache: { squad }, admin: { playerStatus: [own] } });
        await run(database, [[greenwood], [greenwood], [greenwood], [greenwood]]);
        expect(database.data.admin.playerStatus).toEqual([own]);
    });

    it('reads settled matches once and keeps the live list when a match cannot be read', async () => {
        const database = createDatabase({ cache: { squad } });
        await run(database, [[greenwood], [greenwood], [greenwood]]);
        const again = createEspn([[greenwood], [greenwood], [greenwood]]);
        await refreshCardTracking({ database, fetchImpl: again, now: matchDate(2) + 5 * DAY });
        expect(again).toHaveBeenCalledTimes(1);

        const before = live(database);
        const broken = createEspn([[greenwood], [greenwood], [greenwood], []]);
        const failing = vi.fn(async (url) => (url.includes('event=1003') ? { ok: false, status: 500 } : broken(url)));
        await expect(refreshCardTracking({ database, fetchImpl: failing, now: matchDate(3) + 1000 })).rejects.toThrow('1 league');
        expect(live(database)).toEqual(before);
    });

    it('applies a count correction to the live list and keeps it for later matches', async () => {
        const database = createDatabase({ cache: { squad } });
        const matches = [[greenwood], [greenwood], [greenwood]];
        await run(database, matches);
        const now = matchDate(2) + 4 * DAY;
        expect(await setCardAdjustment({ playerKey: '276221', delta: 1, database, now })).toBe(true);
        expect(live(database)).toEqual([['Mason Greenwood', 'suspended', 'Lig cezalısı · 4 sarı kart']]);
        await run(database, [...matches, []]);
        expect(live(database)).toEqual([]);
        const summary = await getCardSummary({ database, now });
        expect(summary.players[0]).toMatchObject({ name: 'Mason Greenwood', yellows: 4, adjustment: 1, inSquad: true });
        expect(await setCardAdjustment({ playerKey: '999', delta: 1, database, now })).toBe(false);
    });
});

describe('admin publishing with automatic entries', () => {
    const publish = async (database, entries, hiddenAuto = []) => {
        const dependencies = { requireAdminClaims: async () => ({ uid: 'admin', admin: true }), database };
        const call = async (method, body, path) => {
            const res = { statusCode: 200, status(code) { res.statusCode = code; return res; }, json(value) { res.body = value; return res; } };
            await handleAdminRoute({ method, body, headers: {}, query: {} }, res, ['player-status', path], dependencies);
            return res;
        };
        const baseRevision = database.data.ops?.playerStatus?.state?.revision || 0;
        expect((await call('PUT', { baseRevision, entries, hiddenAuto }, 'draft')).statusCode).toBe(200);
        const published = await call('POST', { baseRevision }, 'publish');
        expect(published.statusCode).toBe(200);
        return published.body.published;
    };

    it('hides a removed entry until the card situation changes and restores after an override', async () => {
        vi.useFakeTimers({ toFake: ['Date'], now: matchDate(2) + 4 * DAY });
        try {
            const database = createDatabase({ cache: { squad } });
            const matches = [[greenwood], [greenwood], [greenwood]];
            await run(database, matches);

            const override = { playerId: '942116', source: 'squad', name: 'Mason Greenwood', status: 'injured', detail: '', returnDate: '' };
            expect(await publish(database, [override])).toEqual([expect.objectContaining({ status: 'injured' })]);
            expect(await publish(database, [])).toEqual([expect.objectContaining({ status: 'card-risk', auto: true })]);

            expect(await publish(database, [], ['942116'])).toEqual([]);
            await run(database, matches);
            expect(live(database)).toEqual([]);
            await run(database, [...matches, [greenwood]]);
            expect(live(database)).toEqual([['Mason Greenwood', 'suspended', 'Lig cezalısı · 4 sarı kart']]);
        } finally {
            vi.useRealTimers();
        }
    });
});
