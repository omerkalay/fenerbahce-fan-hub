import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildCupPlayerRecord, syncCupPlayerMatches } = await import('./cupPlayerMatches.js');

const KICKOFF = Date.UTC(2026, 11, 22, 17, 30);
const DAY = 24 * 60 * 60 * 1000;
const match = {
    id: 17695622,
    startTimestamp: KICKOFF / 1000,
    status: { code: 100, type: 'finished', description: 'Ended' },
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 297101, name: 'Erzincan Spor Kulübü', shortName: '24 Erzincanspor' },
    homeScore: { current: 6, display: 6 },
    awayScore: { current: 1, display: 1 }
};
const player = (id, name, substitute = false) => ({ player: { id, name }, shirtNumber: id, substitute });
const lineups = { home: { players: [player(1, 'Starter'), player(2, 'Sent Off'), player(3, 'Sub', true), player(4, 'Unused', true)] }, away: { players: [] } };
const incidents = { incidents: [
    { incidentType: 'substitution', time: 62, playerIn: { id: 3 }, playerOut: { id: 1 } },
    { incidentType: 'goal', incidentClass: 'regular', time: 70, player: { id: 3 }, assist1: { id: 2 } },
    { incidentType: 'goal', incidentClass: 'ownGoal', time: 75, player: { id: 2 } },
    { incidentType: 'card', incidentClass: 'yellowRed', time: 80, player: { id: 2 } }
] };

const createDatabase = (stored = {}) => ({
    stored,
    ref: (path) => ({
        once: async () => ({ val: () => stored[path] ?? null }),
        set: async (value) => { stored[path] = value; }
    })
});

describe('buildCupPlayerRecord', () => {
    it('keeps everyone who played, with minutes, goals and cards', () => {
        const record = buildCupPlayerRecord({ match, lineups, incidents });
        expect(record).toMatchObject({ league: 'turkiye-kupasi', length: 90, opponentName: '24 Erzincanspor', fenerbahceIsHome: true, score: { fenerbahce: '6', opponent: '1' } });
        expect(record.players).toEqual([
            expect.objectContaining({ name: 'Starter', started: true, in: null, out: 62 }),
            expect.objectContaining({ name: 'Sent Off', out: 80, goals: 0, assists: 1, redCards: 1 }),
            expect.objectContaining({ name: 'Sub', started: false, in: 62, out: null, goals: 1 })
        ]);
    });

    it('returns null when the lineup or the incidents are missing', () => {
        expect(buildCupPlayerRecord({ match, lineups: {}, incidents })).toBeNull();
        expect(buildCupPlayerRecord({ match, lineups, incidents: {} })).toBeNull();
    });
});

describe('syncCupPlayerMatches', () => {
    const run = (matches, now = KICKOFF + DAY, database = createDatabase()) => {
        const fetchLineups = vi.fn(async () => lineups);
        const fetchIncidents = vi.fn(async () => incidents);
        return syncCupPlayerMatches({ matches, seasonStartYear: 2026, database, fetchLineups, fetchIncidents, now })
            .then((saved) => ({ saved, database, fetchLineups, fetchIncidents }));
    };

    it('asks for a finished match once', async () => {
        const first = await run([match]);
        expect(first.saved).toBe(1);
        const second = await run([match], KICKOFF + 2 * DAY, first.database);
        expect(second.saved).toBe(0);
        expect(second.fetchLineups).not.toHaveBeenCalled();
    });

    it('spends nothing on upcoming or old matches', async () => {
        const upcoming = { ...match, status: { code: 0, type: 'notstarted' } };
        expect((await run([upcoming])).fetchLineups).not.toHaveBeenCalled();
        expect((await run([match], KICKOFF + 11 * DAY)).fetchLineups).not.toHaveBeenCalled();
    });
});
