import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLeagueFixtures, normalizeLeagueMatch, normalizeLiveLeagueMatch, type EspnScoreboardEvent } from './league-fixtures';
import { clearSessionRequest } from './request-policy';

const event = (id: string, date: string, type: Record<string, unknown>, scores: [string, string] = ['0', '0'], year = 2026): EspnScoreboardEvent => ({
    id,
    date,
    season: { year },
    competitions: [{
        status: { type },
        competitors: [
            { homeAway: 'home', score: scores[0], team: { id: '436', displayName: 'Fenerbahce', shortDisplayName: 'Fenerbahce' } },
            { homeAway: 'away', score: scores[1], team: { id: '1', displayName: 'Rival', shortDisplayName: 'Rival' } }
        ]
    }]
});
const pre = { name: 'STATUS_SCHEDULED', state: 'pre', completed: false };
const done = { name: 'STATUS_FULL_TIME', state: 'post', completed: true };

describe('normalizeLeagueMatch', () => {
    it('keeps scores for finished matches only', () => {
        expect(normalizeLeagueMatch(event('1', '2026-09-01T17:00Z', done, ['2', '1']))).toMatchObject({ completed: true, homeGoals: 2, awayGoals: 1 });
        expect(normalizeLeagueMatch(event('2', '2027-01-15T17:00Z', pre))).toMatchObject({ completed: false, homeGoals: null, awayGoals: null });
    });

    it('marks postponed matches and drops cancelled ones', () => {
        expect(normalizeLeagueMatch(event('1', '2026-09-01T17:00Z', { name: 'STATUS_POSTPONED', state: 'post', completed: false })))
            .toMatchObject({ postponed: true, completed: false });
        expect(normalizeLeagueMatch(event('1', '2026-09-01T17:00Z', { name: 'STATUS_CANCELED', state: 'post' }))).toBeNull();
    });
});

describe('normalizeLiveLeagueMatch', () => {
    it('keeps the running score and writes the clock in Turkish', () => {
        const live = event('1', '2027-01-15T17:00Z', { name: 'STATUS_FIRST_HALF', state: 'in', completed: false }, ['1', '0']);
        live.competitions![0].status!.displayClock = "45'+2'";
        expect(normalizeLiveLeagueMatch(live)).toMatchObject({ state: 'live', homeGoals: 1, awayGoals: 0, clock: "45+2'" });
        expect(normalizeLiveLeagueMatch(event('1', '2027-01-15T17:00Z', { name: 'STATUS_HALFTIME', state: 'in' })))
            .toMatchObject({ clock: 'Devre' });
    });

    it('treats scheduled and postponed matches as not started', () => {
        expect(normalizeLiveLeagueMatch(event('1', '2027-01-15T17:00Z', pre))).toMatchObject({ state: 'pre', homeGoals: null });
        expect(normalizeLiveLeagueMatch(event('1', '2027-01-15T17:00Z', { name: 'STATUS_POSTPONED', state: 'post', completed: false })))
            .toMatchObject({ state: 'pre' });
        expect(normalizeLiveLeagueMatch(event('1', '2027-01-15T17:00Z', done, ['2', '1']))).toMatchObject({ state: 'finished', clock: null });
    });
});

describe('fetchLeagueFixtures', () => {
    beforeEach(() => clearSessionRequest(`espn-league-fixtures:tur.1:2026:${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`));

    it('merges both calendar years and leaves other seasons out', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
            ok: true,
            status: 200,
            json: async () => ({
                events: url.includes('dates=2026')
                    ? [event('old', '2026-03-01T17:00Z', done, ['1', '0'], 2025), event('a', '2026-09-01T17:00Z', done, ['1', '0'])]
                    : [event('b', '2027-01-15T17:00Z', pre), event('a', '2026-09-01T17:00Z', done, ['1', '0'])]
            })
        })));
        expect((await fetchLeagueFixtures(2026))?.map((match) => match.id)).toEqual(['a', 'b']);
        vi.unstubAllGlobals();
    });

    it('leaves the knockout ties of a European cup out', async () => {
        const cup = (id: string, slug: string) => ({ ...event(id, '2026-09-08T19:00Z', done, ['1', '0']), season: { year: 2026, slug } });
        vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
            ok: url.includes('/uefa.champions/'),
            status: 200,
            json: async () => ({ events: [cup('table', 'league-phase'), cup('final', 'final')] })
        })));
        expect((await fetchLeagueFixtures(2026, 'uefa.champions'))?.map((match) => match.id)).toEqual(['table']);
        vi.unstubAllGlobals();
    });

    it('returns nothing when one half of the season is missing', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.stubGlobal('fetch', vi.fn(async (url: string) => (
            url.includes('dates=2027')
                ? { ok: false, status: 404 }
                : { ok: true, status: 200, json: async () => ({ events: [event('a', '2026-09-01T17:00Z', done)] }) }
        )));
        expect(await fetchLeagueFixtures(2026)).toBeNull();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });
});
