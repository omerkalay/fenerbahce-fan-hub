import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { saveXiPrediction, scoreXiPredictions, cleanupXiPredictions, fenerbahceStartersFromLineups, syncXiPicks } = await import('./xiPredictions.js');
const { archiveSquadPlayers, listFormerPlayers } = await import('./playerArchive.js');

const createDatabase = (initial = {}) => {
    const data = JSON.parse(JSON.stringify(initial));
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = JSON.parse(JSON.stringify(value));
    };
    const makeRef = (path = '') => ({
        child: (child) => makeRef(`${path}/${child}`),
        once: async () => ({ val: () => getPath(path) ?? null }),
        set: async (value) => setPath(path, value),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => setPath(path ? `${path}/${key}` : key, value)),
        transaction: async (update) => {
            const next = update(getPath(path) ?? null);
            if (next === undefined) return { committed: false, snapshot: { val: () => getPath(path) } };
            setPath(path, next);
            return { committed: true, snapshot: { val: () => getPath(path) } };
        }
    });
    return { data, ref: makeRef };
};

const KICKOFF = Date.UTC(2026, 11, 21, 17, 0);
const squad = Array.from({ length: 14 }, (_, index) => ({ id: 100 + index, name: `Player ${index + 1}`, number: index + 1 }));
const nextMatch = {
    id: 14000001,
    startTimestamp: KICKOFF / 1000,
    tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { id: 52, name: 'Trendyol Süper Lig' } },
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 3061, name: 'Konyaspor' }
};
const eleven = squad.slice(0, 11).map((player) => player.id);

describe('saveXiPrediction', () => {
    it('saves eleven squad players and locks 75 minutes before kickoff', async () => {
        const database = createDatabase({ cache: { nextMatch, squad } });
        const saved = await saveXiPrediction({ uid: 'fan', name: 'Fan', matchId: '14000001', playerIds: eleven, formation: '4-2-3-1', database, now: KICKOFF - 2 * 3_600_000 });
        expect(saved.status).toBe(200);
        const match = database.data.predictions.xi.matches['14000001'];
        expect(match.count).toBe(1);
        expect(match.entries.fan.players).toHaveLength(11);
        expect(match.meta.lockAt).toBe(KICKOFF - 75 * 60_000);

        expect((await saveXiPrediction({ uid: 'fan', matchId: '14000001', playerIds: eleven, database, now: KICKOFF - 75 * 60_000 })).status).toBe(409);
        expect((await saveXiPrediction({ uid: 'fan', matchId: '14000001', playerIds: eleven.slice(0, 10), database, now: KICKOFF - 3_600_000 * 2 })).status).toBe(400);
        expect((await saveXiPrediction({ uid: 'fan', matchId: '14000001', playerIds: [...eleven.slice(0, 10), 999], database, now: KICKOFF - 3_600_000 * 2 })).status).toBe(400);
    });

    it('locks once the lineup is published', async () => {
        const starters = squad.slice(0, 11).map((player) => ({ name: player.name, jersey: String(player.number) }));
        const database = createDatabase({ cache: { nextMatch, squad, matchLineups: { 14000001: { lineups: { home: { teamName: 'Fenerbahçe', starters } } } } } });
        expect((await saveXiPrediction({ uid: 'fan', matchId: '14000001', playerIds: eleven, database, now: KICKOFF - 2 * 3_600_000 })).status).toBe(409);
    });
});

describe('scoreXiPredictions', () => {
    it('scores once into season, monthly and history', async () => {
        const database = createDatabase({ cache: { nextMatch, squad } });
        await saveXiPrediction({ uid: 'a', name: 'A', matchId: '14000001', playerIds: eleven, database, now: KICKOFF - 2 * 3_600_000 });
        await saveXiPrediction({ uid: 'b', name: 'B', matchId: '14000001', playerIds: [...eleven.slice(0, 8), 111, 112, 113], database, now: KICKOFF - 2 * 3_600_000 });
        const starters = fenerbahceStartersFromLineups({ home: { starters: squad.slice(0, 11).map((player) => ({ name: player.name, jersey: String(player.number) })) } }, 'home');

        const result = await scoreXiPredictions({ matchId: 14000001, starters, database, now: KICKOFF + 7_200_000 });
        expect(await scoreXiPredictions({ matchId: 14000001, starters, database, now: KICKOFF + 7_300_000 })).toBeNull();
        expect(result).toMatchObject({ predictions: 2, perfect: 1, averageCorrect: 9.5 });
        const { xiLeaderboard, xiMonthly, xiHistory, xi } = database.data.predictions;
        expect(xiLeaderboard[2026].a).toMatchObject({ points: 16, correct: 11, perfect: 1, best: 11, played: 1 });
        expect(xiLeaderboard[2026].b).toMatchObject({ points: 8, correct: 8, perfect: 0 });
        expect(xiMonthly['2026-12'].a.points).toBe(16);
        expect(xiHistory.b['14000001']).toMatchObject({ correct: 8, points: 8, opponentName: 'Konyaspor' });
        expect(xi.latest).toBe('14000001');

        const picks = { predictions: 2, picks: expect.objectContaining({ 100: 2, 108: 1, 111: 1 }) };
        expect(database.data.cache.xiPicks[2026]['14000001']).toEqual(picks);
        delete database.data.cache.xiPicks;
        expect(await syncXiPicks({ database })).toBe(1);
        expect(database.data.cache.xiPicks[2026]['14000001']).toEqual(picks);

        expect(await cleanupXiPredictions({ database, now: KICKOFF })).toBe(0);
        database.data.predictions.xi.latest = 'other';
        expect(await cleanupXiPredictions({ database, now: KICKOFF })).toBe(1);
    });

    it('keeps an unscored lineup as long as its result is looked for, and the newest match on screen', async () => {
        const day = 86400_000;
        const kickoffAt = nextMatch.startTimestamp * 1000;
        const starters = Array.from({ length: 11 }, (_, index) => ({ name: `Player ${index + 1}`, number: index + 1 }));
        const database = createDatabase({ predictions: { xi: { latest: 'new', matches: {
            new: { meta: { kickoffAt }, result: {} },
            old: { meta: { kickoffAt: kickoffAt - 2 * day }, entries: { a: { name: 'A', players: [{ id: 1, name: 'Player 1', number: 1 }] } } }
        } } } });
        expect(await cleanupXiPredictions({ database, now: kickoffAt + 5 * day })).toBe(0);
        await scoreXiPredictions({ matchId: 'old', starters, database, now: kickoffAt + 1 });
        expect(database.data.predictions.xi.latest).toBe('new');
        expect(database.data.predictions.xi.matches.old.result).toMatchObject({ predictions: 1 });
    });

    it('needs a full lineup', () => {
        expect(fenerbahceStartersFromLineups({ home: { starters: [{ name: 'X' }] } }, 'home')).toBeNull();
    });
});

describe('player archive', () => {
    it('keeps every squad player and lists the ones who left', async () => {
        const database = createDatabase({ playerArchive: { 1: { id: 1, name: 'Old Star', firstSeenAt: 5, lastSeenAt: 10 } } });
        await archiveSquadPlayers({ squad: [{ id: 2, name: 'New', number: 7, position: 'F' }], database, now: 100 });
        await archiveSquadPlayers({ squad: [{ id: 2, name: 'New', number: 7, position: 'F' }], database, now: 200 });
        expect(database.data.playerArchive[2]).toMatchObject({ name: 'New', number: 7, firstSeenAt: 100, lastSeenAt: 200 });
        expect(database.data.playerArchive[1].name).toBe('Old Star');
        expect(listFormerPlayers(database.data.playerArchive, [{ id: 2 }]).map((player) => player.id)).toEqual([1]);
    });
});
