import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { isMatchCalledOff } = await import('./postponedMatch.js');

const match = {
    startTimestamp: Date.parse('2027-01-16T17:00:00Z') / 1000,
    homeTeam: { name: 'Fenerbahçe' },
    awayTeam: { name: 'Amedspor' },
    tournament: { uniqueTournament: { name: 'Trendyol Süper Lig' } }
};
const answer = (type) => vi.fn(async () => ({
    ok: true,
    json: async () => ({
        events: [{
            date: '2027-01-16T17:00Z',
            status: { type },
            competitions: [{ competitors: [
                { homeAway: 'home', team: { displayName: 'Fenerbahce' } },
                { homeAway: 'away', team: { displayName: 'Amed SFK' } }
            ] }]
        }]
    })
}));

describe('isMatchCalledOff', () => {
    it('spots a match postponed on the day itself', async () => {
        const fetchImpl = answer({ name: 'STATUS_POSTPONED', state: 'post', completed: false });
        expect(await isMatchCalledOff(match, fetchImpl)).toBe(true);
        expect(fetchImpl.mock.calls[0][0]).toContain('tur.1/scoreboard?dates=20270116');
    });

    it('keeps the match on when it is scheduled, unlisted or ESPN fails', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(await isMatchCalledOff(match, answer({ name: 'STATUS_SCHEDULED', state: 'pre', completed: false }))).toBe(false);
        expect(await isMatchCalledOff(match, async () => ({ ok: true, json: async () => ({}) }))).toBe(false);
        expect(await isMatchCalledOff(match, async () => { throw new Error('down'); })).toBe(false);
        vi.restoreAllMocks();
    });

    it('asks nothing for a cup ESPN does not cover', async () => {
        const fetchImpl = vi.fn();
        const cupMatch = { ...match, tournament: { uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } } };
        expect(await isMatchCalledOff(cupMatch, fetchImpl)).toBe(false);
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});
