import { expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ fixtures: null as unknown, stats: {} as Record<string, unknown> }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    get: async (path: string) => ({ val: () => store.stats[path] ?? null }),
    onValue: vi.fn()
}));
vi.mock('./espn-fixtures', () => ({ ESPN_OFFICIAL_COMPETITIONS: [], fetchEspnFenerbahceFixtures: async () => store.fixtures }));

import { fetchRecentForm } from './statistics';

const match = (day: number, extra = {}) => ({
    id: String(day), date: `2026-12-0${day}T17:00Z`, status: { completed: true }, resultCode: 'G', competitionGroup: 'superlig',
    isFbHome: false, fbTeam: { score: '2' }, opponentTeam: { score: '1' }, ...extra
});

it('keeps the last six official matches, oldest first, with our side of the possession', async () => {
    store.fixtures = {
        matches: [
            match(9, { status: { completed: false } }), match(8, { competitionGroup: 'friendly' }),
            match(7), match(6), match(5), match(4), match(3), match(2), match(1)
        ]
    };
    store.stats['cache/matchSummaries/7/stats'] = [{ key: 'possessionPct', homeValue: '40', awayValue: '60%' }];
    const form = await fetchRecentForm(false);
    expect(form.map((entry) => entry.match.id)).toEqual(['2', '3', '4', '5', '6', '7']);
    expect(form[5]).toMatchObject({ scored: 2, conceded: 1, possession: 60 });
    expect(form[0].possession).toBeNull();
});

it('fails when the matches are unavailable', async () => {
    store.fixtures = { matches: [], error: true };
    await expect(fetchRecentForm(false)).rejects.toThrow();
});
