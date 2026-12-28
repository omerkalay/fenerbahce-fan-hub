import { afterEach, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { fetchEspnSummaryForMatch } = await import('./espn.js');

afterEach(() => vi.unstubAllGlobals());

it('reads a European match from its own league, although ESPN also answers under the Süper Lig', async () => {
    const summary = {
        header: {
            league: { slug: 'uefa.champions' },
            competitions: [{
                id: '7', date: '2026-11-04T20:00Z', status: { type: { state: 'post', detail: 'FT' } },
                competitors: [
                    { homeAway: 'home', score: '3', team: { id: '436', displayName: 'Fenerbahce' } },
                    { homeAway: 'away', score: '2', team: { id: '364', displayName: 'Liverpool' } }
                ]
            }]
        }
    };
    const card = { clock: { displayValue: "27'", value: 1620 }, team: { id: '436' }, type: { text: 'Yellow Card' }, yellowCard: true };
    const scoreboard = { events: [{ id: '7', competitions: [{ details: [card] }] }] };
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
        ok: true,
        json: async () => {
            if (url.includes('/summary')) return summary;
            return url.includes('/uefa.champions/') ? scoreboard : { events: [] };
        }
    })));

    const result = await fetchEspnSummaryForMatch('7');

    expect(result.league).toBe('uefa.champions');
    expect(result.events).toMatchObject([{ clock: "27'", isYellowCard: true }]);
});
