import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { savePrediction, scoreMatchPredictions, scoreMissedCupPredictions, cleanupPredictions, publishPredictionDistribution } = await import('./predictions.js');
const { addMatchScore, applyScoreToStanding, buildPredictionDistribution, getMonthKeyForMs, scorePrediction } = await import('../utils/scorePredictions.js');
const { toPublicName } = await import('../utils/fanName.js');

const createDatabase = (initial = {}) => {
    const data = JSON.parse(JSON.stringify(initial));
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = value;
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
            return { committed: true, snapshot: { val: () => next } };
        }
    });
    return { data, ref: makeRef };
};

const KICKOFF = Date.UTC(2026, 11, 21, 17, 0);
const nextMatch = {
    id: 14000001,
    startTimestamp: KICKOFF / 1000,
    tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { id: 52, name: 'Trendyol Süper Lig' } },
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 3061, name: 'Konyaspor' }
};

describe('scorePrediction', () => {
    it('gives 3 points for the exact score, 1 for the right result and 0 otherwise', () => {
        expect(scorePrediction({ fenerbahce: 2, opponent: 1 }, { fenerbahce: 2, opponent: 1 }).points).toBe(3);
        expect(scorePrediction({ fenerbahce: 3, opponent: 0 }, { fenerbahce: 2, opponent: 1 }).points).toBe(1);
        expect(scorePrediction({ fenerbahce: 1, opponent: 1 }, { fenerbahce: 0, opponent: 0 }).points).toBe(1);
        expect(scorePrediction({ fenerbahce: 0, opponent: 1 }, { fenerbahce: 2, opponent: 1 }).points).toBe(0);
    });

    it('shortens display names for the public table', () => {
        expect(toPublicName('Ömer Kalay')).toBe('Ömer K.');
    });
});

describe('cup matches', () => {
    const cupMatch = (status, home, away) => ({
        ...nextMatch, tournament: { uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } }, status, homeScore: home, awayScore: away
    });
    const seed = () => ({ predictions: { matches: { 14000001: { meta: { matchId: '14000001', kickoffAt: KICKOFF, seasonStartYear: 2026 }, entries: { a: { name: 'A', fenerbahce: 1, opponent: 1 } } } } } });

    it('scores a missed match from the fixture list with the 90-minute score, once', async () => {
        const database = createDatabase(seed());
        const matches = [cupMatch({ type: 'finished', code: 120 }, { display: 2, normaltime: 1, penalties: 4 }, { display: 2, normaltime: 1, penalties: 3 })];
        expect(await scoreMissedCupPredictions({ matches, database })).toBe(1);
        expect(await scoreMissedCupPredictions({ matches, database })).toBe(0);
        const { result, entries } = database.data.predictions.matches['14000001'];
        expect(result).toMatchObject({ fenerbahce: 1, opponent: 1, extraTimeScore: { fenerbahce: 2, opponent: 2 } });
        expect(entries.a.points).toBe(3);
        expect(result.penalties).toEqual({ fenerbahce: 4, opponent: 3, won: true });
    });

    it('gives the points to the right side when Fenerbahçe plays away', async () => {
        const away = { homeTeam: { id: 1, name: 'Rakip A' }, awayTeam: { id: 3052, name: 'Fenerbahçe' } };
        const upcoming = { ...cupMatch({ type: 'notstarted' }), ...away };
        const database = createDatabase({ cache: { nextMatch: upcoming } });
        const save = (uid, fenerbahce, opponent) => savePrediction({
            uid, name: uid, matchId: 14000001, fenerbahce, opponent, database, now: KICKOFF - 1000
        });
        await save('exact', 2, 0);
        await save('winner', 1, 0);
        await save('loser', 0, 2);

        const finished = { ...cupMatch({ type: 'finished', code: 100 }, { display: 0, normaltime: 0 }, { display: 2, normaltime: 2 }), ...away };
        expect(await scoreMissedCupPredictions({ matches: [finished], database })).toBe(1);
        const { meta, result, entries } = database.data.predictions.matches['14000001'];
        expect(meta).toMatchObject({ opponentName: 'Rakip A', fenerbahceIsHome: false });
        expect(result).toMatchObject({ fenerbahce: 2, opponent: 0 });
        expect([entries.exact.points, entries.winner.points, entries.loser.points]).toEqual([3, 1, 0]);
    });

    it('waits while the match is open or the 90-minute score is unknown', async () => {
        const database = createDatabase(seed());
        const matches = [
            cupMatch({ type: 'notstarted', code: 0 }, {}, {}),
            cupMatch({ type: 'finished', code: 110 }, { display: 2 }, { display: 1 })
        ];
        const fetchDetail = vi.fn().mockRejectedValue(new Error('500'));
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        expect(await scoreMissedCupPredictions({ matches, database, fetchDetail, now: KICKOFF + 9 * 3600_000 })).toBe(0);
        expect(fetchDetail).toHaveBeenCalledTimes(1);
        await scoreMissedCupPredictions({ matches, database, fetchDetail, now: KICKOFF + 8 * 86400_000 });
        expect(fetchDetail).toHaveBeenCalledTimes(1);
        expect(database.data.predictions.matches['14000001'].result).toBeUndefined();
    });

    it('asks the match itself when the list does not know the 90-minute score', async () => {
        const database = createDatabase(seed());
        const event = cupMatch({ type: 'finished', code: 110 }, { display: 2 }, { display: 1 });
        const goal = (time, homeScore, awayScore) => ({ incidentType: 'goal', time, homeScore, awayScore });
        const incidents = { incidents: [goal(10, 1, 0), goal(80, 1, 1), goal(100, 2, 1)] };
        const options = { matches: [event], database, fetchDetail: async () => event, fetchIncidents: async () => incidents, now: KICKOFF + 9 * 3600_000 };
        expect(await scoreMissedCupPredictions(options)).toBe(1);
        expect(database.data.predictions.matches['14000001'].result).toMatchObject({ fenerbahce: 1, opponent: 1, extraTimeScore: { fenerbahce: 2 } });
    });
});

describe('savePrediction', () => {
    it('saves and replaces a prediction before kickoff, counting each fan once', async () => {
        const database = createDatabase({ cache: { nextMatch } });
        const first = await savePrediction({ uid: 'fan-1', name: 'Fan', matchId: '14000001', fenerbahce: 2, opponent: 0, database, now: KICKOFF - 60_000 });
        const second = await savePrediction({ uid: 'fan-1', name: 'Fan', matchId: '14000001', fenerbahce: '3', opponent: '1', database, now: KICKOFF - 30_000 });

        expect(first.status).toBe(200);
        expect(second.prediction).toMatchObject({ fenerbahce: 3, opponent: 1 });
        expect(database.data.predictions.matches['14000001'].count).toBe(1);
        expect(database.data.predictions.matches['14000001'].meta).toMatchObject({ opponentName: 'Konyaspor', fenerbahceIsHome: true, seasonStartYear: 2026 });
    });

    it('locks at kickoff and rejects other matches and bad scores', async () => {
        const database = createDatabase({ cache: { nextMatch } });
        expect((await savePrediction({ uid: 'u', matchId: '14000001', fenerbahce: 1, opponent: 0, database, now: KICKOFF })).status).toBe(409);
        expect((await savePrediction({ uid: 'u', matchId: '999', fenerbahce: 1, opponent: 0, database, now: KICKOFF - 1 })).status).toBe(404);
        expect((await savePrediction({ uid: 'u', matchId: '14000001', fenerbahce: -1, opponent: 0, database, now: KICKOFF - 1 })).status).toBe(400);

        const cupDatabase = createDatabase({ cache: { nextMatch: { ...nextMatch, tournament: { name: 'Türkiye Kupası', uniqueTournament: { id: 96 } } } } });
        expect((await savePrediction({ uid: 'u', matchId: '14000001', fenerbahce: 1, opponent: 0, database: cupDatabase, now: KICKOFF - 1 })).status).toBe(200);
    });
});

describe('scoreMatchPredictions', () => {
    const seeded = () => createDatabase({
        predictions: {
            matches: {
                14000001: {
                    meta: { matchId: '14000001', kickoffAt: KICKOFF, seasonStartYear: 2026 },
                    entries: {
                        exact: { fenerbahce: 2, opponent: 1, name: 'Exact F.' },
                        outcome: { fenerbahce: 1, opponent: 0, name: 'Outcome F.' },
                        wrong: { fenerbahce: 0, opponent: 0, name: 'Wrong F.' }
                    }
                }
            },
            leaderboard: { 2026: { exact: { name: 'Exact F.', points: 4, exact: 1, outcome: 1, played: 2 } } }
        }
    });

    it('scores every entry once and adds the points to the season table', async () => {
        const database = seeded();
        const now = KICKOFF + 2 * 60 * 60 * 1000;
        const result = await scoreMatchPredictions({ matchId: 14000001, regulationScore: { fenerbahce: '2', opponent: '1' }, database, now });
        await scoreMatchPredictions({ matchId: 14000001, regulationScore: { fenerbahce: '2', opponent: '1' }, database, now: now + 60_000 });

        expect(result).toMatchObject({ predictions: 3, exact: 1, outcome: 2 });
        const board = database.data.predictions.leaderboard[2026];
        expect(board.exact).toMatchObject({ points: 7, exact: 2, played: 3 });
        expect(board.outcome).toMatchObject({ points: 1, outcome: 1, played: 1 });
        expect(board.wrong).toMatchObject({ points: 0, played: 1 });
        expect(database.data.predictions.matches['14000001'].entries.exact.points).toBe(3);
        expect(database.data.predictions.latest).toBe('14000001');
    });

    it('scores the 90 minutes and keeps how extra time ended', async () => {
        const database = seeded();
        const result = await scoreMatchPredictions({
            matchId: 14000001,
            regulationScore: { fenerbahce: 1, opponent: 0 },
            extraTimeScore: { fenerbahce: '1', opponent: '1' },
            database,
            now: KICKOFF + 3 * 60 * 60 * 1000
        });
        const extraTimeScore = { fenerbahce: 1, opponent: 1 };
        expect(result).toMatchObject({ fenerbahce: 1, opponent: 0, extraTimeScore, exact: 1, outcome: 2 });
        const { entries } = database.data.predictions.matches['14000001'];
        expect([entries.outcome.points, entries.exact.points, entries.wrong.points]).toEqual([3, 1, 0]);
        expect(database.data.predictions.history.outcome['14000001']).toMatchObject({ actualFenerbahce: 1, actualOpponent: 0, extraTimeScore });
    });

    it('shows nobody which matches a fan took part in, and counts them once after a run cut short', async () => {
        const database = seeded();
        const ref = database.ref;
        database.ref = (path) => (path ? ref(path) : { update: async () => { throw new Error('down'); } });
        const score = { matchId: 14000001, regulationScore: { fenerbahce: 2, opponent: 1 }, database };
        await expect(scoreMatchPredictions({ ...score, now: KICKOFF })).rejects.toThrow('down');
        database.ref = ref;
        await scoreMatchPredictions({ ...score, now: KICKOFF + 600_000 });
        const { leaderboard, monthly, standings } = database.data.predictions;
        expect(leaderboard[2026].exact).toMatchObject({ points: 7, played: 3 });
        expect(standings.leaderboard[2026].exact.countedMatches.map(({ id }) => id)).toEqual(['14000001']);
        expect(JSON.stringify([leaderboard, monthly])).not.toMatch(/14000001|updatedAt/);
    });

    describe('when runs meet or stop halfway', () => {
        const entries = { a: { fenerbahce: 2, opponent: 0, name: 'A' } };
        const metaOf = (id, day) => ({ matchId: id, kickoffAt: KICKOFF + day * 86400_000, seasonStartYear: 2026 });
        const score = (database, matchId, fenerbahce, extra) => scoreMatchPredictions({
            matchId, regulationScore: { fenerbahce, opponent: 0 }, canCorrect: true, database, now: KICKOFF + 9 * 86400_000, ...extra
        });
        /** Holds the one big write of a run until the test lets it go. */
        const holdUpdate = (database) => {
            let release;
            let reached;
            const held = new Promise((resolve) => { reached = resolve; });
            const gate = new Promise((resolve) => { release = resolve; });
            const ref = database.ref;
            database.ref = (path) => (path ? ref(path) : {
                update: async (updates) => {
                    database.ref = ref;
                    reached();
                    await gate;
                    await ref().update(updates);
                }
            });
            return { held, release };
        };
        const rowsOf = ({ data }) => [data.predictions.leaderboard[2026].a, data.predictions.monthly['2026-12'].a];

        it('moves the points once when two runs correct the same result', async () => {
            const database = createDatabase({ predictions: { matches: { x: { meta: metaOf('x', 0), entries } } } });
            await score(database, 'x', 1);
            await Promise.all([score(database, 'x', 2), score(database, 'x', 2)]);
            await score(database, 'x', 2);
            for (const row of rowsOf(database)) expect(row).toMatchObject({ points: 3, exact: 1, outcome: 0, played: 1 });
        });

        it('gives the points of the last result when it changed after a run cut short', async () => {
            const database = createDatabase({ predictions: { matches: { x: { meta: metaOf('x', 0), entries } } } });
            const ref = database.ref;
            database.ref = (path) => (path ? ref(path) : { update: async () => { throw new Error('down'); } });
            await expect(score(database, 'x', 1)).rejects.toThrow('down');
            database.ref = ref;
            await score(database, 'x', 2);
            for (const row of rowsOf(database)) expect(row).toMatchObject({ points: 3, exact: 1, outcome: 0, played: 1, streak: 1 });
            // The same with a correction that stops, after which the old result is back.
            database.ref = (path) => (path ? ref(path) : { update: async () => { throw new Error('down'); } });
            await expect(score(database, 'x', 1)).rejects.toThrow('down');
            database.ref = ref;
            const result = await score(database, 'x', 2);
            expect(result.correctedAt).toBeUndefined();
            for (const row of rowsOf(database)) expect(row).toMatchObject({ points: 3, exact: 1, played: 1 });
        });

        it('shows the newest table and match when two are scored or corrected at the same time', async () => {
            const database = createDatabase({ predictions: { matches: {
                old: { meta: metaOf('old', 0), entries }, new: { meta: metaOf('new', 3), entries }, last: { meta: metaOf('last', 5), entries }
            } } });
            let slow = holdUpdate(database);
            let run = score(database, 'old', 2);
            await slow.held;
            await score(database, 'new', 1);
            slow.release();
            await run;
            expect(database.data.predictions.latest).toBe('new');
            for (const row of rowsOf(database)) expect(row).toMatchObject({ points: 4, played: 2, exact: 1, outcome: 1 });

            slow = holdUpdate(database);
            run = score(database, 'new', 2);
            await slow.held;
            await score(database, 'last', 2);
            slow.release();
            await run;
            expect(database.data.predictions.latest).toBe('last');
            for (const row of rowsOf(database)) expect(row).toMatchObject({ points: 9, played: 3, exact: 3, outcome: 0 });
        });
    });

    it('waits while the 90-minute score is unknown', async () => {
        const database = seeded();
        expect(await scoreMatchPredictions({ matchId: 14000001, regulationScore: null, database, now: KICKOFF })).toBeNull();
        expect(database.data.predictions.matches['14000001'].scoring).toBeUndefined();
    });

    it('does not count a fan twice when a halfway scoring run starts over', async () => {
        const database = createDatabase();
        const details = { name: 'Ali', scored: { points: 3, exact: true, correct: true }, now: KICKOFF };
        const first = addMatchScore(null, '1', applyScoreToStanding, details);
        expect(first).toMatchObject({ points: 3, countedMatches: [{ id: '1', points: 3 }] });
        await database.ref('row').set(first);
        const retry = await database.ref('row').transaction((current) => addMatchScore(current, 1, applyScoreToStanding, details));
        expect(retry.committed).toBe(false);
        const second = addMatchScore(first, '2', applyScoreToStanding, details);
        expect(second.points).toBe(6);
        // The first match starts over after the second one was scored.
        expect(addMatchScore(second, '1', applyScoreToStanding, details)).toBeUndefined();
    });

    it('keeps a private history, a monthly table, streaks and the distribution', async () => {
        const database = seeded();
        database.data.predictions.matches['14000001'].meta.opponentName = 'Konyaspor';
        database.data.predictions.matches['14000001'].meta.fenerbahceIsHome = true;
        database.data.predictions.leaderboard[2026].exact.streak = 2;
        database.data.predictions.leaderboard[2026].exact.bestStreak = 2;
        await scoreMatchPredictions({ matchId: 14000001, regulationScore: { fenerbahce: 2, opponent: 1 }, database, now: KICKOFF + 7_200_000 });

        const { history, monthly, leaderboard, matches } = database.data.predictions;
        expect(history.exact['14000001']).toMatchObject({
            fenerbahce: 2, opponent: 1, actualFenerbahce: 2, actualOpponent: 1, points: 3, exact: true, opponentName: 'Konyaspor', kickoffAt: KICKOFF
        });
        expect(history.wrong['14000001']).toMatchObject({ points: 0, exact: false });
        expect(monthly['2026-12'].exact).toMatchObject({ points: 3, exact: 1, played: 1, streak: 1 });
        expect(leaderboard[2026].exact).toMatchObject({ streak: 3, bestStreak: 3 });
        expect(leaderboard[2026].wrong).toMatchObject({ streak: 0, bestStreak: 0 });
        expect(matches['14000001'].distribution).toMatchObject({ total: 3, fenerbahce: 2, draw: 1, opponent: 0 });
    });

    it('counts streaks in the order the matches were played', async () => {
        const database = createDatabase({ predictions: { matches: {} } });
        const play = async (day, goals) => {
            database.data.predictions.matches[day] = {
                meta: { matchId: String(day), kickoffAt: KICKOFF + day * 86400_000, seasonStartYear: 2026 },
                entries: { a: { fenerbahce: 1, opponent: 0, name: 'A' } }
            };
            await scoreMatchPredictions({ matchId: day, regulationScore: { fenerbahce: goals, opponent: 0 }, database, now: KICKOFF + 9 * 86400_000 });
        };
        await play(1, 1);
        await play(3, 1);
        await play(4, 1);
        await play(2, 0);
        expect(database.data.predictions.leaderboard[2026].a).toMatchObject({ points: 9, played: 4, streak: 2, bestStreak: 2 });
        expect(database.data.predictions.monthly['2026-12'].a).toMatchObject({ played: 4, streak: 2, bestStreak: 2 });
    });

    it('counts a fan once who saves from two devices at the same moment, and takes no empty score', async () => {
        const database = createDatabase({ cache: { nextMatch } });
        const save = (fenerbahce) => savePrediction({ uid: 'u', name: 'U', matchId: '14000001', fenerbahce, opponent: 0, database, now: KICKOFF - 1 });
        await Promise.all([save(1), save(2)]);
        expect(database.data.predictions.matches['14000001'].count).toBe(1);
        for (const empty of [undefined, null, '', ' ']) expect((await save(empty)).status).toBe(400);
    });

    it('keeps the latest scored and upcoming matches during cleanup', async () => {
        const database = createDatabase({
            predictions: {
                latest: 'b',
                matches: { a: { result: {} }, b: { result: {} }, c: { meta: { kickoffAt: Date.now() + 1000 } } }
            }
        });
        expect(await cleanupPredictions({ keepMatchIds: ['c'], database })).toBe(1);
        expect(Object.keys(database.data.predictions.matches)).toEqual(['b', 'c']);
    });

    it('keeps an unscored match until its result can hardly come anymore', async () => {
        const database = createDatabase({ predictions: { matches: { a: { meta: { kickoffAt: KICKOFF } } } } });
        expect(await cleanupPredictions({ database, now: KICKOFF + 8 * 86400_000 })).toBe(0);
        expect(await cleanupPredictions({ database, now: KICKOFF + 31 * 86400_000 })).toBe(1);
    });
});

describe('prediction distribution', () => {
    it('splits results and ranks the most picked scores', () => {
        const distribution = buildPredictionDistribution({
            a: { fenerbahce: 2, opponent: 1 },
            b: { fenerbahce: 2, opponent: 1 },
            c: { fenerbahce: 1, opponent: 1 },
            d: { fenerbahce: 0, opponent: 1 },
            e: { fenerbahce: 'x', opponent: 1 }
        });
        expect(distribution).toMatchObject({ total: 4, fenerbahce: 2, draw: 1, opponent: 1 });
        expect(distribution.topScores[0]).toEqual({ fenerbahce: 2, opponent: 1, count: 2 });
        expect(distribution.topScores).toHaveLength(3);
    });

    it('is published once, only after kickoff', async () => {
        const database = createDatabase({
            predictions: { matches: { 1: { meta: { kickoffAt: KICKOFF }, entries: { a: { fenerbahce: 1, opponent: 0 } } } } }
        });
        expect(await publishPredictionDistribution({ matchId: 1, database, now: KICKOFF - 1 })).toBeNull();
        expect(await publishPredictionDistribution({ matchId: 1, database, now: KICKOFF })).toMatchObject({ total: 1, fenerbahce: 1 });
        expect(await publishPredictionDistribution({ matchId: 1, database, now: KICKOFF + 60_000 })).toBeNull();
    });

    it('uses Istanbul time for the month key', () => {
        expect(getMonthKeyForMs(Date.UTC(2026, 10, 30, 22, 30))).toBe('2026-12');
        expect(getMonthKeyForMs(undefined)).toBeNull();
    });
});
