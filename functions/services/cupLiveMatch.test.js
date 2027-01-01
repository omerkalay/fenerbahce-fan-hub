import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { MAX_REQUESTS, MAX_REQUESTS_EXTRA_TIME, updateCupLiveMatch } = await import('./cupLiveMatch.js');
const { buildCupEvents, getCupClock, getCupRegulationScore, readCupDetail, readCupIncidents } = await import('../utils/cupLive.js');
const { planLiveAlerts } = await import('../utils/liveAlerts.js');

const KICKOFF = 1_799_170_200;
const at = (minute) => (KICKOFF + minute * 60) * 1000;
const match = {
    id: 17755001, startTimestamp: KICKOFF,
    homeTeam: { id: 3051, name: 'Trabzonspor' }, awayTeam: { id: 3052, name: 'Fenerbahçe' },
    tournament: { uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } }
};
const detail = (code, home, away, extra = {}) => ({
    status: { code, type: { 0: 'notstarted', 100: 'finished', 120: 'finished', 60: 'postponed' }[code] || 'inprogress' },
    homeScore: { current: home, display: home, ...extra.home },
    awayScore: { current: away, display: away, ...extra.away },
    time: { currentPeriodStartTimestamp: KICKOFF + (code === 7 ? 62 * 60 : 0) }
});
const goal = (time, homeScore, awayScore, name, extra = {}) => ({
    incidentType: 'goal', incidentClass: 'regular', time, homeScore, awayScore, isHome: false, player: { name }, ...extra
});

const makeDatabase = (data = {}) => ({
    data,
    ref: (path) => ({
        once: async () => ({ val: () => data[path] ?? null }),
        set: async (value) => { data[path] = JSON.parse(JSON.stringify(value)); },
        update: async (value) => { data[path] = { ...data[path], ...value }; },
        remove: async () => { delete data[path]; }
    })
});

describe('cup live score', () => {
    let database;
    let fetchDetail;
    let fetchIncidents;
    let publishAlerts;
    let settlePredictions;
    const run = (minute, extra = {}) => updateCupLiveMatch({
        match, database, fetchDetail, fetchIncidents, publishAlerts, settlePredictions, saveHealth: async () => true, now: at(minute), ...extra
    });

    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        database = makeDatabase({ 'cache/opponentAnalysis': { matchId: '17755001', opponent: { id: '997' } } });
        fetchDetail = vi.fn(async () => detail(6, 0, 0));
        fetchIncidents = vi.fn(async () => ({ incidents: [] }));
        publishAlerts = vi.fn(async () => []);
        settlePredictions = vi.fn(async () => undefined);
    });

    it('asks for nothing before kickoff but records where the alerts start', async () => {
        await run(-5);
        expect(fetchDetail).not.toHaveBeenCalled();
        expect(publishAlerts.mock.calls[0][0].snapshot).toMatchObject({ matchState: 'pre', homeScore: 0 });
    });

    it('asks every three minutes and only moves the minute in between', async () => {
        for (const minute of [0, 1, 2, 3, 4]) await run(minute);
        expect(fetchDetail).toHaveBeenCalledTimes(2);
        expect(fetchIncidents).toHaveBeenCalledTimes(1);
        expect(database.data['cache/liveMatch']).toMatchObject({ displayClock: "5'", homeTeam: { id: '997' }, awayTeam: { id: '436', score: '0' } });
    });

    it('fetches the scorer when the score changes', async () => {
        await run(0);
        fetchDetail.mockResolvedValue(detail(6, 0, 1));
        fetchIncidents.mockResolvedValue({ incidents: [goal(2, 0, 1, 'Vedat Muriqi')] });
        await run(3);
        expect(database.data['cache/liveMatch'].events).toEqual([expect.objectContaining({ player: 'Vedat Muriqi', team: '436', clock: "2'", isGoal: true })]);
        await run(6);
        expect(fetchIncidents).toHaveBeenCalledTimes(2);
    });

    it('never names the earlier scorer for a goal whose scorer is still missing', async () => {
        fetchDetail.mockResolvedValue(detail(6, 0, 2));
        fetchIncidents.mockResolvedValue({ incidents: [goal(2, 0, 1, 'Vedat Muriqi')] });
        await run(3);
        expect(publishAlerts.mock.calls.at(-1)[0].snapshot.events).toEqual([]);
        for (const minute of [6, 9, 12, 15]) await run(minute);
        expect(fetchIncidents).toHaveBeenCalledTimes(3);
    });

    it('stops after the match with one last look', async () => {
        fetchDetail.mockResolvedValue(detail(100, 0, 1));
        fetchIncidents.mockResolvedValue({ incidents: [goal(2, 0, 1, 'Vedat Muriqi')] });
        expect(await run(115)).toBe('cup-confirming');
        expect(publishAlerts).not.toHaveBeenCalled();
        for (const minute of [116, 119, 122]) await run(minute);
        expect(fetchDetail).toHaveBeenCalledTimes(3);
        expect(database.data['cache/lastFinishedMatch']).toMatchObject({ matchState: 'post', matchId: '17755001', finalizedAt: at(119) });
    });

    it('does not take the break before extra time for the end', async () => {
        fetchDetail.mockResolvedValue(detail(7, 1, 1));
        await run(105);
        fetchDetail.mockResolvedValue(detail(100, 1, 1));
        for (const minute of [108, 111, 114]) expect(await run(minute)).toBe('cup-confirming');
        expect(database.data['cache/lastFinishedMatch']).toBeUndefined();
        expect(settlePredictions).not.toHaveBeenCalled();
        fetchDetail.mockResolvedValue(detail(41, 1, 1));
        expect(await run(117)).toBe('cup-live');
        fetchDetail.mockResolvedValue(detail(110, 1, 2));
        await run(150);
        expect(await run(151)).toBe('cup-live');
        const endings = publishAlerts.mock.calls.filter(([{ snapshot }]) => snapshot.matchState === 'post');
        expect(endings.map(([{ snapshot }]) => snapshot.awayScore)).toEqual([2]);
    });

    it('takes a level finish of another cup match after a second answer', async () => {
        const cupMatch = { ...match, tournament: { uniqueTournament: { id: 96, name: 'Türkiye Kupası' } } };
        fetchDetail.mockResolvedValue(detail(100, 1, 1));
        expect(await run(110, { match: cupMatch })).toBe('cup-confirming');
        expect(await run(113, { match: cupMatch })).toBe('cup-live');
        expect(database.data['cache/lastFinishedMatch']).toMatchObject({ matchState: 'post' });
    });

    it('goes back to the match when play goes on after a repeated finish', async () => {
        database.data['cache/cupFixtures/2026/matches'] = [{ id: match.id }];
        fetchDetail.mockResolvedValue(detail(100, 0, 1));
        await run(110);
        await run(111);
        fetchDetail.mockResolvedValue(detail(7, 0, 1));
        expect(await run(114)).toBe('cup-confirming');
        expect(database.data['cache/lastFinishedMatch']).toBeDefined();
        await run(115);
        expect(database.data['cache/lastFinishedMatch']).toBeUndefined();
        expect(database.data['cache/liveMatch']).toMatchObject({ matchState: 'in' });
        expect(database.data['cache/cupFixtures/2026/matches/0'].status.type).toBe('inprogress');
    });

    it('neither ends the match nor runs out of requests while the answers disagree', async () => {
        fetchDetail.mockResolvedValue(detail(7, 1, 1));
        await run(100);
        const before = fetchDetail.mock.calls.length;
        let turn = 0;
        fetchDetail.mockImplementation(async () => { turn += 1; return turn % 2 ? detail(100, 1, 0) : detail(100, 0, 1); });
        for (let minute = 101; minute < 180; minute += 1) await run(minute);
        expect(fetchDetail.mock.calls.length - before).toBeLessThan(14);
        expect(database.data['cache/lastFinishedMatch']).toBeUndefined();
        expect(settlePredictions).not.toHaveBeenCalled();
    });

    it('keeps the score still while the shootout runs, whatever the numbers do', async () => {
        const kicking = (home, away, kicks, code = 50) => ({
            status: { code, type: code === 120 ? 'finished' : 'inprogress' }, homeScore: { current: home, penalties: kicks?.[0] }, awayScore: { current: away, penalties: kicks?.[1] }
        });
        fetchDetail.mockResolvedValue(detail(42, 1, 1));
        await run(150);
        const answers = [kicking(3, 3, [2, 2]), kicking(4, 3, [3, 2]), kicking(5, 4), kicking(5, 4, [4, 3], 120), kicking(5, 4, [4, 3], 120)];
        let minute = 153;
        for (const answer of answers) {
            fetchDetail.mockResolvedValue(answer);
            await run(minute);
            minute += 3;
        }
        const scores = publishAlerts.mock.calls.map(([{ snapshot }]) => `${snapshot.homeScore}-${snapshot.awayScore}`);
        expect(new Set(scores)).toEqual(new Set(['1-1']));
        expect(database.data['cache/lastFinishedMatch']).toMatchObject({ homeTeam: { score: '1' }, shootout: { home: 4, away: 3 } });
    });

    it('stops at once for a postponed match', async () => {
        fetchDetail.mockResolvedValue({ status: { code: 60, type: 'postponed' } });
        database.data['cache/nextMatch'] = match;
        expect(await run(0)).toBe('not-played');
        // The next refresh then lets go of it.
        expect(database.data['cache/nextMatch'].status.type).toBe('postponed');
        expect(await run(3)).toBe('cup-done');
        expect(database.data['cache/liveMatch']).toBeUndefined();
    });

    it('follows a postponed match again on its new date', async () => {
        database.data['liveAlerts/17755001'] = { score: { home: 1, away: 0 } };
        fetchDetail.mockResolvedValueOnce({ status: { code: 60, type: 'postponed' } });
        await run(0);
        expect(database.data['liveAlerts/17755001']).toBeUndefined();
        const moved = { ...match, startTimestamp: KICKOFF + 86400 };
        expect(await run(24 * 60 + 1, { match: moved })).toBe('cup-live');
        expect(database.data['cache/liveMatch']).toMatchObject({ matchState: 'in' });
    });

    it('takes a goal back only when a second answer says so', async () => {
        fetchDetail.mockResolvedValue(detail(7, 1, 1));
        await run(70);
        fetchDetail.mockResolvedValue(detail(7, 0, 1));
        expect(await run(73)).toBe('cup-confirming');
        expect(database.data['cache/liveMatch'].homeTeam.score).toBe('1');
        expect(await run(74)).toBe('cup-live');
        expect(database.data['cache/liveMatch'].homeTeam.score).toBe('0');
    });

    it('drops a lower score that the next answer does not repeat', async () => {
        fetchDetail.mockResolvedValue(detail(7, 1, 1));
        await run(70);
        fetchDetail.mockResolvedValueOnce(detail(7, 0, 1));
        await run(73);
        await run(74);
        expect(publishAlerts.mock.calls.map(([{ snapshot }]) => snapshot.homeScore)).toEqual([1, 1]);
    });

    it('neither ends the match nor takes goals back while the match answer is missing', async () => {
        fetchDetail.mockResolvedValue(detail(7, 1, 1));
        await run(88);
        fetchDetail.mockResolvedValue(null);
        fetchIncidents.mockResolvedValue({ incidents: [goal(5, 1, 0, 'x', { isHome: true }), { incidentType: 'period', text: 'FT' }] });
        expect(await run(91)).toBe('cup-no-answer');
        // The minute stands still until news comes.
        const { displayClock } = database.data['cache/liveMatch'];
        await run(92);
        expect(database.data['cache/liveMatch']).toMatchObject({ matchState: 'in', displayClock, homeTeam: { score: '1' }, awayTeam: { score: '1' } });
        expect(database.data['cache/lastFinishedMatch']).toBeUndefined();
        expect(settlePredictions).not.toHaveBeenCalled();
    });

    it('names no shootout winner from an incomplete list of kicks', async () => {
        const kick = (sequence, isHome, incidentClass) => ({ incidentType: 'penaltyShootout', sequence, isHome, incidentClass });
        const all = [1, 2, 3, 4, 5, 6].map((sequence) => kick(sequence, sequence % 2 === 1, sequence % 2 === 1 ? 'scored' : 'missed'));
        fetchDetail.mockResolvedValue(detail(120, 1, 1));
        fetchIncidents.mockResolvedValue({ incidents: all.slice(0, 1) });
        expect(await run(170)).toBe('cup-confirming');
        expect(publishAlerts).not.toHaveBeenCalled();
        fetchIncidents.mockResolvedValue({ incidents: all });
        expect(await run(173)).toBe('cup-live');
        expect(publishAlerts.mock.calls[0][0].snapshot.shootout).toMatchObject({ home: 3, away: 0 });
    });

    it('goes on with the incidents when the match answer fails', async () => {
        fetchDetail.mockRejectedValue(new Error('404'));
        fetchIncidents.mockResolvedValue({ incidents: [goal(70, 0, 1, 'Vedat Muriqi'), { incidentType: 'period', text: 'HT', time: 45 }] });
        await run(72);
        expect(database.data['cache/liveMatch']).toMatchObject({ matchState: 'in', awayTeam: { score: '1' } });
    });

    it('keeps the last record when SofaScore says nothing', async () => {
        await run(0);
        const before = database.data['cache/liveMatch'];
        fetchDetail.mockRejectedValue(new Error('500'));
        fetchIncidents.mockRejectedValue(new Error('500'));
        expect(await run(3)).toBe('cup-no-answer');
        expect(database.data['cache/liveMatch']).toEqual(before);
    });

    it('never goes past its share of the monthly quota', async () => {
        fetchDetail.mockRejectedValue(new Error('500'));
        fetchIncidents.mockRejectedValue(new Error('500'));
        for (let minute = 0; minute < 300; minute += 1) await run(minute);
        expect(fetchDetail.mock.calls.length + fetchIncidents.mock.calls.length).toBeLessThanOrEqual(MAX_REQUESTS + 1);
    });

    it.each([[12, 0], [90, 2]])('asks less often or stops when %i requests are left', async (remaining, expected) => {
        database.data['ops/health/sofascore/quota'] = { remaining, resetSeconds: 10 * 86400, updatedAt: at(-60) };
        for (let minute = 0; minute < 6; minute += 1) await run(minute);
        expect(fetchDetail).toHaveBeenCalledTimes(expected);
    });

    it('asks less often during an outage and picks the match up again', async () => {
        fetchDetail.mockRejectedValue(new Error('500'));
        fetchIncidents.mockRejectedValue(new Error('500'));
        for (let minute = 0; minute < 100; minute += 1) await run(minute);
        expect(fetchDetail.mock.calls.length).toBeLessThan(15);
        fetchDetail.mockResolvedValue(detail(7, 0, 1));
        for (let minute = 100; minute < 110; minute += 1) await run(minute);
        expect(database.data['cache/liveMatch']).toMatchObject({ matchState: 'in', awayTeam: { score: '1' } });
    });

    it('stays on the match until the end of a shootout', async () => {
        const codes = [[47, 6], [62, 31], [112, 7], [117, 32], [133, 41], [136, 33], [152, 42], [157, 34], [172, 50]];
        let minute = 0;
        fetchDetail.mockImplementation(async () => detail(codes.find(([until]) => minute < until)?.[1] ?? 120, 2, 2, {
            home: { penalties: minute >= 157 ? 3 : undefined }, away: { penalties: minute >= 157 ? 5 : undefined }
        }));
        const labels = new Set();
        for (; minute < 190; minute += 1) {
            await run(minute);
            labels.add(database.data['cache/liveMatch'].statusDetail);
        }
        expect([...labels]).toEqual(expect.arrayContaining(['Extra Time Break', 'Extra Time', 'Penalties']));
        expect(database.data['cache/lastFinishedMatch']).toMatchObject({ matchState: 'post', shootout: { home: 3, away: 5 } });
        expect(database.data['ops/cupLive'].requests).toBeLessThan(MAX_REQUESTS_EXTRA_TIME);
    });

    it('fetches the player at once when a red card is counted', async () => {
        await run(0);
        fetchDetail.mockResolvedValue({ ...detail(6, 0, 0), homeRedCards: 1 });
        fetchIncidents.mockResolvedValue({ incidents: [{ incidentType: 'card', incidentClass: 'red', time: 2, isHome: true, player: { name: 'C' } }] });
        await run(3);
        await run(6);
        expect(fetchIncidents).toHaveBeenCalledTimes(2);
        expect(database.data['cache/liveMatch'].events[0]).toMatchObject({ isRedCard: true, player: 'C' });
    });

    it('settles the predictions only once the match is over', async () => {
        fetchDetail.mockResolvedValue(detail(7, 0, 1));
        await run(80);
        expect(settlePredictions).not.toHaveBeenCalled();
        fetchDetail.mockResolvedValue(detail(100, 0, 1));
        await run(115);
        await run(116);
        expect(settlePredictions.mock.calls[0][0]).toMatchObject({ match: { id: match.id }, score: { home: 0, away: 1 } });
    });

    it('shows the kicks while the shootout runs', async () => {
        const kick = (sequence, isHome, name, incidentClass) => ({ incidentType: 'penaltyShootout', sequence, isHome, player: { name }, incidentClass });
        fetchDetail.mockResolvedValue(detail(50, 0, 0, { home: { penalties: 1 }, away: { penalties: 0 } }));
        fetchIncidents.mockResolvedValue({ incidents: [kick(2, false, 'Fred', 'missed'), kick(1, true, 'Onuachu', 'scored')] });
        await run(160);
        await run(163);
        expect(fetchIncidents).toHaveBeenCalledTimes(2);
        expect(database.data['cache/liveMatch']).toMatchObject({ events: [], shootout: { home: 1, away: 0, kicks: [
            { side: 'home', player: 'Onuachu', scored: true }, { side: 'away', player: 'Fred', scored: false }
        ] } });
    });

    it('writes the result into the fixture list at full time', async () => {
        database.data['cache/cupFixtures/2026/matches'] = [{ id: 5 }, { id: match.id, status: { type: 'notstarted' } }];
        fetchDetail.mockResolvedValue({ ...detail(100, 0, 1), winnerCode: 2 });
        await run(115);
        await run(116);
        expect(database.data['cache/cupFixtures/2026/matches/1'])
            .toMatchObject({ status: { type: 'finished' }, awayScore: { display: 1 }, winnerCode: 2 });
        expect(database.data['cache/cupFixtures/2026/matches/0']).toBeUndefined();
    });

    it('uses about forty requests for a normal match', async () => {
        fetchDetail.mockImplementation(async () => null);
        let minute = 0;
        fetchDetail.mockImplementation(async () => (
            minute < 47 ? detail(6, 0, 0) : minute < 62 ? detail(31, 0, 0) : minute < 112 ? detail(7, 0, 0) : detail(100, 0, 1)
        ));
        for (; minute < 130; minute += 1) await run(minute);
        const total = fetchDetail.mock.calls.length + fetchIncidents.mock.calls.length;
        expect(total).toBeGreaterThan(30);
        expect(total).toBeLessThan(50);
    });
});

describe('SofaScore cup answers', () => {
    const ids = { home: { id: '997' }, away: { id: '436' } };
    const teamIds = { home: ids.home.id, away: ids.away.id };

    it('keeps the shootout out of the score', () => {
        expect(readCupDetail(detail(120, 5, 4, { home: { display: 1, penalties: 4 }, away: { display: 1, penalties: 3 } })))
            .toMatchObject({ matchState: 'post', score: { home: 1, away: 1 }, shootout: { home: 4, away: 3 } });
    });

    it('takes the kicks out of a score that includes them', () => {
        const event = (home, away, kicks) => ({
            status: { code: 50, type: 'inprogress' },
            homeScore: { current: home, penalties: kicks?.[0] }, awayScore: { current: away, penalties: kicks?.[1] }
        });
        expect(readCupDetail(event(5, 4, [4, 3])).score).toEqual({ home: 1, away: 1 });
        expect(readCupDetail(event(1, 1, [4, 3])).score).toEqual({ home: 1, away: 1 });
        expect(readCupDetail(event(5, 4))).toBeNull();
        expect(readCupDetail(event(5, 2, [4, 3]))).toBeNull();
        expect(readCupDetail(event(3, 3, [2, 2]))).toBeNull();
        expect(readCupDetail(event(3, 3, [2, 2]), { home: 1, away: 1 }).score).toEqual({ home: 1, away: 1 });
    });

    it('finds the score after 90 minutes', () => {
        const incidents = { incidents: [goal(90, 1, 0, 'x', { addedTime: 4, isHome: true }), goal(95, 1, 1, 'y'), goal(100, 1, 2, 'z')] };
        const score = { home: 1, away: 2 };
        expect(getCupRegulationScore({ event: detail(100, 1, 2), score })).toBe(score);
        expect(getCupRegulationScore({ event: detail(110, 1, 2, { home: { normaltime: 0 }, away: { normaltime: 0 } }), score })).toEqual({ home: 0, away: 0 });
        expect(getCupRegulationScore({ event: detail(110, 1, 2), incidents, score })).toEqual({ home: 1, away: 0 });
        expect(getCupRegulationScore({ incidents, score })).toEqual({ home: 1, away: 0 });
        expect(getCupRegulationScore({ event: detail(110, 1, 2), score })).toBeNull();
    });

    it('does not read a running match without a score', () => {
        expect(readCupDetail({ status: { code: 7, type: 'inprogress' }, homeScore: {}, awayScore: {} })).toBeNull();
        expect(readCupDetail(null)).toBeNull();
    });

    it('writes stoppage time and breaks', () => {
        const start = at(0);
        expect(getCupClock({ code: 6, periodStartedAt: start }, at(47))).toBe("45'+3'");
        expect(getCupClock({ code: 7, periodStartedAt: start }, at(10))).toBe("56'");
        expect(getCupClock({ code: 31 }, start)).toBe('HT');
        expect(getCupClock({ code: 99 }, start)).toBe('');
    });

    it('orders events and gives an own goal to the side it counts for', () => {
        const events = buildCupEvents({ incidents: [
            { incidentType: 'substitution', time: 80, isHome: false, playerIn: { name: 'A' }, playerOut: { name: 'B' } },
            goal(60, 1, 1, 'Savunmacı', { incidentClass: 'ownGoal', isHome: false }),
            { incidentType: 'card', incidentClass: 'yellowRed', time: 45, addedTime: 2, isHome: true, player: { name: 'C' } },
            { incidentType: 'card', incidentClass: 'yellow', time: 30, isHome: true, player: { name: 'D' }, rescinded: true },
            goal(20, 0, 1, 'Vedat Muriqi', { incidentClass: 'penalty', addedTime: 999 }),
            { incidentType: 'injuryTime', time: 45 }
        ] }, teamIds);
        expect(events.map(({ clock, team, player }) => [clock, team, player])).toEqual([
            ["20'", '436', 'Vedat Muriqi'], ["45'+2'", '997', 'C'], ["60'", '997', 'Savunmacı'], ["80'", '436', 'A']
        ]);
        expect(events[2]).toMatchObject({ isOwnGoal: true, isGoal: true });
        expect(events[1]).toMatchObject({ isRedCard: true, isYellowCard: false });
    });

    it('never ends a match on incidents alone', () => {
        const period = (text) => ({ incidentType: 'period', text });
        expect(readCupIncidents({ incidents: [period('FT'), goal(5, 0, 1, 'x'), goal(9, 1, 1, 'y')] })).toMatchObject({ matchState: 'in' });
        expect(readCupIncidents({ incidents: [period('FT'), goal(5, 0, 1, 'x')] })).toMatchObject({ matchState: 'in' });
        expect(readCupIncidents({ incidents: [period('AET'), goal(5, 0, 1, 'x')] })).toMatchObject({ matchState: 'in' });
        expect(readCupIncidents({ incidents: [{ ...period('PEN'), isLive: true }, goal(5, 0, 1, 'x'), goal(9, 1, 1, 'y')] })).toMatchObject({ matchState: 'in' });
    });

    it('tells who won the shootout in the full-time push', () => {
        const previous = { score: { home: 1, away: 1 }, reds: { home: 0, away: 0 }, phases: { kickoff: true, halftime: true } };
        const snapshot = {
            matchState: 'post', homeName: 'Trabzonspor', awayName: 'Fenerbahçe', homeScore: 1, awayScore: 1, events: [],
            shootout: { home: 3, away: 4 }
        };
        expect(planLiveAlerts({ previous, snapshot, now: 1 }).alerts[0].body)
            .toBe('Trabzonspor 1-1 Fenerbahçe · Penaltılar 3-4, kazandık! 💛💙');
        // Without the kicks it is still no draw.
        const bodyOf = (winner) => planLiveAlerts({ previous, snapshot: { ...snapshot, shootout: null, endedOnPenalties: true, winner }, now: 1 }).alerts[0].body;
        expect(bodyOf('away')).toBe('Trabzonspor 1-1 Fenerbahçe · Penaltılarla kazandık! 💛💙');
        expect(bodyOf(null)).toBe('Trabzonspor 1-1 Fenerbahçe · Maç penaltılarla bitti');
    });
});
