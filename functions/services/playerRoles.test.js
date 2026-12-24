import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshPlayerRoles } = await import('./playerRoles.js');

const NOW = Date.UTC(2026, 11, 24);
const DAY = 24 * 60 * 60 * 1000;
const SQUAD = [
    { id: 1, name: 'Oğuz Aydın', position: 'M' },
    { id: 2, name: 'New Winger', position: 'F' },
    { id: 3, name: 'Academy Player', position: 'D' }
];
const base = 'http://sports.core.api.espn.com/v2/sports/soccer/leagues';
const played = (league, eventId, teamId) => ({ event: { $ref: `${base}/${league}/events/${eventId}?lang=en` }, teamId, played: true });
const lineup = (playerId, positionId, formation = '4-2-3-1') => ({
    formation: { summary: formation },
    entries: [{ playerId, starter: true, position: { $ref: `${base}/tur.1/positions/${positionId}?lang=en` } }]
});

const createFetch = (answers) => vi.fn(async (url) => {
    const key = Object.keys(answers).find((part) => url.includes(part));
    return key ? { ok: true, status: 200, json: async () => answers[key] } : { ok: false, status: 404 };
});
const createDatabase = (stored = {}) => ({
    stored,
    ref: () => ({
        once: async () => ({ val: () => stored }),
        update: async (updates) => { Object.assign(stored, updates); }
    })
});
const answers = {
    'teams/436/roster': { athletes: [
        { id: '70', displayName: 'Oguz Aydin' }, { id: '80', displayName: 'New Winger' }, { id: '90', displayName: 'Academy Player' }
    ] },
    'seasons/2026/athletes/70/': { events: { items: Array.from({ length: 8 }, (_, index) => played('tur.1', `10${index}`, '436')) } },
    // A new player's matches are at an old club; the national team's are left out.
    'seasons/2025/athletes/80/': { events: { items: [
        ...[0, 1, 2].map((index) => played('fra.1', `20${index}`, '176')),
        ...[0, 1, 2, 3].map((index) => played('fifa.worldq.uefa', `30${index}`, '465'))
    ] } },
    'teams/465': { isNational: true },
    'events/10': lineup(70, 32),
    'events/20': lineup(80, 33),
    'events/30': lineup(80, 19)
};

describe('refreshPlayerRoles', () => {
    it('finds roles here and at an old club, and leaves unclear players without one', async () => {
        const database = createDatabase();
        await refreshPlayerRoles({ squad: SQUAD, seasonStartYear: 2026, database, fetchImpl: createFetch(answers), now: NOW });
        expect(database.stored).toEqual({
            1: { role: 'LW', checkedAt: NOW },
            2: { role: 'RW', checkedAt: NOW },
            3: { role: null, checkedAt: NOW }
        });
    });

    it('asks nothing while every role is fresh', async () => {
        const fetchImpl = createFetch(answers);
        const fresh = { role: 'LW', checkedAt: NOW - 2 * DAY };
        await refreshPlayerRoles({ squad: SQUAD, seasonStartYear: 2026, database: createDatabase({ 1: fresh, 2: fresh, 3: fresh }), fetchImpl, now: NOW });
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('keeps the earlier role when a new season has no lineups or ESPN fails', async () => {
        const old = { role: 'RB', checkedAt: NOW - 8 * DAY };
        const database = createDatabase({ 1: old, 2: old, 3: old });
        const working = createFetch(answers);
        const fetchImpl = vi.fn(async (url) => (url.includes('athletes/70/') ? { ok: false, status: 500 } : working(url)));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await refreshPlayerRoles({ squad: SQUAD, seasonStartYear: 2026, database, fetchImpl, now: NOW });
        expect(database.stored[1]).toEqual(old);
        expect(database.stored[3]).toEqual({ role: 'RB', checkedAt: NOW });
    });
});
