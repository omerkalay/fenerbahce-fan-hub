import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { updateCupLiveMatch } = await import('./cupLiveMatch.js');
const { publishLiveAlerts } = await import('./liveAlerts.js');
const { publishPredictionResults } = await import('./predictionResults.js');
const { scoreCupPredictions } = await import('./predictions.js');

const KICKOFF = 1_799_170_200;
const at = (minute) => (KICKOFF + minute * 60) * 1000;
const ID = '17755001';
const match = {
    id: 17755001, startTimestamp: KICKOFF,
    homeTeam: { id: 3051, name: 'Trabzonspor' }, awayTeam: { id: 3052, name: 'Fenerbahçe' },
    tournament: { uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } }
};
const status = (code) => ({ code, type: [100, 110, 120].includes(code) ? 'finished' : 'inprogress' });
const answer = (code, home, away, { kicks, winnerCode, normaltime } = {}) => ({
    status: status(code), winnerCode,
    homeScore: { current: home, display: home, penalties: kicks?.[0], normaltime: normaltime?.[0] },
    awayScore: { current: away, display: away, penalties: kicks?.[1], normaltime: normaltime?.[1] }
});
const goal = (time, homeScore, awayScore, name, extra = {}) => ({
    incidentType: 'goal', incidentClass: 'regular', time, homeScore, awayScore, player: { name }, addedTime: 999, ...extra
});

const createDatabase = (initial) => {
    const data = JSON.parse(JSON.stringify(initial));
    const keysOf = (path) => path.split('/').filter(Boolean);
    const read = (path) => keysOf(path).reduce((node, key) => node?.[key], data) ?? null;
    const write = (path, value) => {
        const keys = keysOf(path);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = JSON.parse(JSON.stringify(value));
    };
    const makeRef = (path = '') => ({
        child: (child) => makeRef(`${path}/${child}`),
        once: async () => ({ val: () => JSON.parse(JSON.stringify(read(path))) }),
        set: async (value) => write(path, value),
        remove: async () => write(path, null),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => write(`${path}/${key}`, value)),
        transaction: async (update) => {
            const next = update(JSON.parse(JSON.stringify(read(path))));
            if (next === undefined) return { committed: false };
            write(path, next);
            return { committed: true, snapshot: { val: () => read(path) } };
        }
    });
    return { data, read, ref: makeRef };
};

const fan = (token) => ({ fcmToken: token, defaultOptions: { liveGoals: true, liveMatchEvents: true, predictionResult: true } });

describe('a Süper Kupa night with broken answers', () => {
    let database;
    let pushes;
    let event;
    let incidents;
    const messaging = { sendEach: async (messages) => ({ responses: messages.map(({ token, data }) => { pushes.push(`${token}: ${data.title} | ${data.body}`); return { success: true }; }) }) };
    const run = (minute) => updateCupLiveMatch({
        match, database, now: at(minute), saveHealth: async () => true,
        fetchDetail: async () => event, fetchIncidents: async () => ({ incidents }),
        publishAlerts: (options) => publishLiveAlerts({ ...options, database, messaging, logger: { log: () => undefined, error: console.error } }),
        settlePredictions: async (options) => {
            await scoreCupPredictions(options);
            await publishPredictionResults({ matchId: ID, database, messaging, now: options.now });
        }
    });
    const play = async (from, to) => { for (let minute = from; minute <= to; minute += 1) await run(minute); };
    const ends = (token) => pushes.filter((push) => push.startsWith(`${token}:`) && !/Gol|GOOOL|başladı/.test(push));

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        pushes = [];
        incidents = [];
        database = createDatabase({
            notifications: { guest: fan('guest'), fan: fan('fan') },
            cache: { cupFixtures: { 2026: { matches: [match] } } },
            predictions: { matches: { [ID]: {
                meta: { matchId: ID, kickoffAt: at(0), opponentName: 'Trabzonspor', fenerbahceIsHome: false, seasonStartYear: 2026 },
                entries: { fan: { fenerbahce: 1, opponent: 1, name: 'Fan' } }
            } } },
            liveAlerts: { [ID]: { score: { home: 0, away: 0 }, reds: { home: 0, away: 0 }, phases: { kickoff: true, halftime: true } } }
        });
    });

    it('finds the last equaliser when the shootout starts without its fields', async () => {
        const first = goal(70, 1, 1, 'Muriqi');
        incidents = [goal(20, 1, 0, 'Salah'), first, goal(100, 2, 1, 'Salah')];
        event = answer(42, 2, 1);
        await run(140);
        event = { status: status(50), homeScore: { current: 2 }, awayScore: { current: 1 } };
        await play(143, 146);
        expect(database.read('cache/liveMatch/homeTeam/score')).toBe('2');
        incidents = [...incidents, goal(120, 2, 2, 'Nene', { addedTime: 1 })];
        await play(147, 150);
        expect(pushes).toContain("guest: ⚽ GOOOL! Fenerbahçe | Trabzonspor 2-2 Fenerbahçe · Nene 120'+1'");
        event = answer(120, 2, 2, { kicks: [3, 4], winnerCode: 2 });
        await play(151, 165);
        expect(ends('guest')).toEqual(['guest: 🏁 Maç sonu | Trabzonspor 2-2 Fenerbahçe · Penaltılar 3-4, kazandık! 💛💙']);
        expect(ends('fan')).toEqual(["fan: Tam bildin, +3 puan | Trabzonspor 1-1 Fenerbahçe. 90 dakika sonucu, uzatma sonunda 2-2, penaltılar 3-4, kazandık! 💛💙"]);
        expect(database.read('cache/cupFixtures/2026/matches/0')).toMatchObject({ winnerCode: 2, homeScore: { penalties: 3 }, awayScore: { penalties: 4 } });
    });

    it('never ends on a level shootout', async () => {
        incidents = [goal(20, 1, 0, 'Salah'), goal(70, 1, 1, 'Muriqi')];
        event = answer(50, 1, 1, { kicks: [3, 3] });
        await run(150);
        for (const kicks of [[3, 4], [3, 3], [3, 4], [3, 3]]) {
            event = answer(120, 1, 1, { kicks });
            await play(database.read('ops/cupLive/nextAt') / 60000 - KICKOFF / 60, database.read('ops/cupLive/nextAt') / 60000 - KICKOFF / 60);
        }
        expect(ends('guest')).toEqual([]);
        event = answer(120, 1, 1, { kicks: [3, 4] });
        await play(160, 175);
        expect(ends('guest')).toEqual(['guest: 🏁 Maç sonu | Trabzonspor 1-1 Fenerbahçe · Penaltılar 3-4, kazandık! 💛💙']);
    });

    it('puts the winner right when the shootout is corrected', async () => {
        incidents = [goal(20, 1, 0, 'Salah'), goal(70, 1, 1, 'Muriqi')];
        event = answer(50, 1, 1, { kicks: [3, 3] });
        await run(150);
        event = answer(120, 1, 1, { kicks: [3, 4], winnerCode: 2 });
        await play(153, 155);
        event = answer(120, 1, 1, { kicks: [4, 3], winnerCode: 1 });
        await play(156, 175);
        expect(ends('guest')).toEqual([
            'guest: 🏁 Maç sonu | Trabzonspor 1-1 Fenerbahçe · Penaltılar 3-4, kazandık! 💛💙',
            'guest: 🏁 Maç sonu | Sonuç düzeltildi. Trabzonspor 1-1 Fenerbahçe · Penaltılar 4-3'
        ]);
        expect(ends('fan').at(-1)).toBe('fan: Tam bildin, +3 puan | Skor düzeltildi. Trabzonspor 1-1 Fenerbahçe. 90 dakika sonucu, uzatma sonunda 1-1, penaltılar 4-3.');
        expect(ends('fan')).toHaveLength(2);
        expect(database.read(`predictions/matches/${ID}/result`)).toMatchObject({ penalties: { fenerbahce: 3, opponent: 4, won: false } });
        expect(database.read('predictions/leaderboard/2026/fan')).toMatchObject({ points: 3, played: 1 });
        expect(database.read(`notificationFeed/items/live-${ID}-fulltime`).body).toContain('4-3');
        expect(database.read('cache/cupFixtures/2026/matches/0')).toMatchObject({ winnerCode: 1, homeScore: { penalties: 4 } });
    });

    it('adds the kicks later without telling the fans twice', async () => {
        incidents = [goal(20, 1, 0, 'Salah'), goal(70, 1, 1, 'Muriqi')];
        event = answer(50, 1, 1);
        await run(150);
        event = answer(120, 1, 1, { winnerCode: 2 });
        await play(153, 161);
        expect(ends('guest')).toHaveLength(1);
        event = answer(120, 1, 1, { kicks: [3, 4], winnerCode: 2 });
        await play(162, 175);
        expect([ends('guest').length, ends('fan').length]).toEqual([1, 1]);
        expect(database.read(`predictions/matches/${ID}/result/penalties`)).toEqual({ fenerbahce: 4, opponent: 3, won: true });
        expect(database.read(`notificationFeed/items/live-${ID}-fulltime`).body).toContain('3-4');
    });

    it('waits longer for the last kick, and never shows a level shootout', async () => {
        incidents = [goal(20, 1, 0, 'Salah'), goal(70, 1, 1, 'Muriqi')];
        event = answer(50, 1, 1, { kicks: [3, 3] });
        await run(150);
        event = answer(120, 1, 1, { kicks: [3, 3], winnerCode: 2 });
        await play(153, 166);
        expect(ends('guest')).toEqual([]);
        await play(167, 185);
        expect(ends('guest')).toEqual(['guest: 🏁 Maç sonu | Trabzonspor 1-1 Fenerbahçe · Penaltılarla kazandık! 💛💙']);
        expect(database.read('cache/cupFixtures/2026/matches/0').homeScore.penalties).toBeUndefined();
    });

    it('does not end while the kicks and the winner disagree, or on empty shootout fields', async () => {
        incidents = [goal(20, 1, 0, 'Salah'), goal(70, 1, 1, 'Muriqi')];
        event = answer(7, 1, 1);
        await run(105);
        event = answer(100, 1, 1, { kicks: [0, 0], winnerCode: 3 });
        await play(108, 130);
        event = answer(120, 1, 1, { kicks: [3, 4], winnerCode: 1 });
        await play(150, 220);
        expect(ends('guest')).toEqual([]);
        event = answer(120, 1, 1, { kicks: [3, 4], winnerCode: 2 });
        await play(221, 240);
        expect(ends('guest')).toEqual(['guest: 🏁 Maç sonu | Trabzonspor 1-1 Fenerbahçe · Penaltılar 3-4, kazandık! 💛💙']);
    });

    it('finds two late goals that the start of the shootout hides', async () => {
        for (const isListed of [true, false]) {
            pushes = [];
            database.data.ops = {};
            database.data.cache.liveMatch = null;
            database.data.cache.lastFinishedMatch = null;
            database.data.liveAlerts[ID] = { score: { home: 0, away: 0 }, reds: { home: 0, away: 0 }, phases: { kickoff: true, halftime: true } };
            incidents = [];
            event = answer(42, 0, 0);
            await run(140);
            event = { status: status(50), homeScore: { current: 1 }, awayScore: { current: 1 } };
            await run(143);
            const goals = [goal(118, 1, 0, 'Salah'), goal(120, 1, 1, 'Nene', { addedTime: 1 })];
            if (isListed) incidents = goals;
            await run(146);
            incidents = goals;
            event = answer(120, 1, 1, { kicks: [3, 4], winnerCode: 2 });
            await play(149, 165);
            expect(pushes.filter((push) => push.startsWith('guest'))).toEqual([
                "guest: ⚽ Gol: Trabzonspor | Trabzonspor 1-0 Fenerbahçe · Salah 118'",
                "guest: ⚽ GOOOL! Fenerbahçe | Trabzonspor 1-1 Fenerbahçe · Nene 120'+1'",
                'guest: 🏁 Maç sonu | Trabzonspor 1-1 Fenerbahçe · Penaltılar 3-4, kazandık! 💛💙'
            ]);
            expect(database.read('cache/lastFinishedMatch')).toMatchObject({ homeTeam: { score: '1' }, awayTeam: { score: '1' } });
        }
    });

    it('does not believe a finish before the match can be over', async () => {
        event = answer(6, 0, 0);
        await run(40);
        event = answer(100, 0, 1, { winnerCode: 2 });
        await play(41, 60);
        expect(ends('guest')).toEqual([]);
        expect(database.read(`predictions/matches/${ID}/result`)).toBeNull();
        event = answer(7, 0, 1);
        incidents = [goal(30, 0, 1, 'Muriqi')];
        await play(61, 66);
        expect(database.read('cache/liveMatch')).toMatchObject({ matchState: 'in', awayTeam: { score: '1' } });
        event = answer(100, 0, 1, { winnerCode: 2 });
        await play(110, 125);
        expect(ends('guest')).toHaveLength(1);
    });

    it('puts points, history, list and push right when the result is corrected', async () => {
        database.data.predictions.matches[ID].entries.fan = { fenerbahce: 2, opponent: 0, name: 'Fan' };
        database.data.predictions.leaderboard = { 2026: { fan: { name: 'Fan', points: 4, exact: 1, outcome: 1, played: 2, streak: 2, bestStreak: 2 } } };
        incidents = [goal(20, 0, 1, 'Muriqi')];
        event = answer(7, 0, 1);
        await run(105);
        event = answer(100, 0, 1, { winnerCode: 2 });
        await play(108, 110);
        expect(database.read('predictions/leaderboard/2026/fan')).toMatchObject({ points: 5, outcome: 2, played: 3 });
        incidents = [...incidents, goal(90, 0, 2, 'Nene', { addedTime: 5 })];
        event = answer(100, 0, 2, { winnerCode: 2 });
        await play(111, 130);
        expect(database.read('predictions/leaderboard/2026/fan')).toMatchObject({ points: 7, exact: 2, outcome: 1, played: 3, streak: 3 });
        expect(database.read('predictions/monthly/2027-01/fan')).toMatchObject({ points: 3, exact: 1, outcome: 0, played: 1 });
        expect(database.read(`predictions/history/fan/${ID}`)).toMatchObject({ actualFenerbahce: 2, points: 3, exact: true });
        expect(database.read(`notificationFeed/items/live-${ID}-fulltime`).body).toContain('0-2');
        expect(ends('fan').at(-1)).toContain('Tam bildin, +3 puan | Skor düzeltildi. Trabzonspor 0-2 Fenerbahçe.');
        expect(ends('fan')).toHaveLength(2);
        expect(database.read('ops/cupLive/done')).toBe(true);
    });

    it('waits with the points while a goal has no minute', async () => {
        const late = goal(undefined, 1, 2, 'Nene');
        incidents = [goal(11, 1, 0, 'Salah'), goal(77, 1, 1, 'Muriqi'), late];
        event = answer(110, 1, 2, { winnerCode: 2 });
        await play(150, 151);
        expect(pushes.join()).not.toContain("0'");
        expect(ends('fan')).toEqual(['fan: 🏁 Maç sonu | Trabzonspor 1-2 Fenerbahçe · Kazandık! 💛💙']);
        expect(database.read(`predictions/matches/${ID}/result`)).toBeNull();
        late.time = 101;
        await play(152, 160);
        expect(database.read('predictions/leaderboard/2026/fan')).toMatchObject({ points: 3, exact: 1 });
    });

    it('tells every goal of a few minutes with its own scorer and score', async () => {
        event = answer(7, 1, 2);
        incidents = [goal(71, 1, 1, 'Salah'), goal(69, 0, 1, 'Muriqi'), goal(90, 1, 2, 'Nene', { addedTime: 2 })];
        await run(90);
        expect(pushes.filter((push) => push.startsWith('guest'))).toEqual([
            "guest: ⚽ GOOOL! Fenerbahçe | Trabzonspor 0-1 Fenerbahçe · Muriqi 69'",
            "guest: ⚽ Gol: Trabzonspor | Trabzonspor 1-1 Fenerbahçe · Salah 71'",
            "guest: ⚽ GOOOL! Fenerbahçe | Trabzonspor 1-2 Fenerbahçe · Nene 90'+2'"
        ]);
    });
});
