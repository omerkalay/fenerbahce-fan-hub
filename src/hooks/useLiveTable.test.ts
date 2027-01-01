// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeagueMatch, LiveLeagueMatch, StandingsRow } from '../types';

vi.mock('../services/api', () => ({
    fetchLeagueFixtures: vi.fn().mockResolvedValue(null),
    fetchTodaysLeagueMatches: vi.fn(),
    fetchEspnStandings: vi.fn().mockResolvedValue({ id: 'super-lig', name: '', rows: [] }),
}));
vi.mock('../services/api/data-source', () => ({ readCachedStandings: vi.fn() }));
vi.mock('../contexts/dataSourceContextDef', () => ({ useDataSource: () => ({ modes: { standings: 'espn' } }) }));

import { fetchEspnStandings, fetchLeagueFixtures } from '../services/api';
import { useLiveTable } from './useLiveTable';
import { useStandings } from './useStandings';

describe('the official table after a match', () => {
    beforeEach(() => vi.clearAllMocks());

    it('only takes over from the counted one when it has the last match too', async () => {
        const now = Date.now();
        const match = (id: string, hoursAgo: number, state: string) => ({
            id, state, completed: state === 'finished', date: new Date(now - hoursAgo * 3_600_000).toISOString(),
            home: { id: '1', name: 'Fenerbahçe' }, away: { id: '2', name: 'Amed SFK' }, homeGoals: 1, awayGoals: 0
        }) as unknown as LiveLeagueMatch;
        const rows = (wins: number) => [[wins, 0], [0, wins]].map(([won, lost], index) => ({
            rank: index + 1, team: { id: String(index + 1), name: index ? 'Amed SFK' : 'Fenerbahçe' },
            points: 3 * won, matches: wins, wins: won, draws: 0, losses: lost, goalsFor: won, goalsAgainst: lost, goalDiff: won - lost
        })) as unknown as StandingsRow[];
        vi.mocked(fetchLeagueFixtures).mockResolvedValue([match('a', 200, 'finished') as unknown as LeagueMatch]);
        const { result, rerender } = renderHook(({ today, official }) => useLiveTable('tur.1', 2026, today, official), {
            initialProps: { today: [match('b', 1.5, 'live')], official: rows(1) }
        });
        await act(async () => {});
        expect(result.current.standings?.rows[0].points).toBe(6);
        const over = [match('b', 5, 'finished')];
        await act(async () => { rerender({ today: over, official: rows(1) }); });
        expect(result.current.table).toBeNull();
        expect(result.current.standings).toMatchObject({ live: false, rows: [{ points: 6 }, {}] });
        await act(async () => { rerender({ today: over, official: rows(2) }); });
        expect(result.current.standings).toBeNull();
    });

    it('is read again once the last match is over', async () => {
        const match = (state: string) => [{ state, date: new Date().toISOString(), home: { id: '1' }, away: { id: '2' } }] as unknown as LiveLeagueMatch[];
        const { rerender } = renderHook(({ today }) => {
            useLiveTable('tur.1', 2026, today, []);
            return useStandings('superlig', 2026);
        }, { initialProps: { today: match('live') } });
        await act(async () => {});
        expect(fetchEspnStandings).toHaveBeenCalledTimes(1);
        await act(async () => { rerender({ today: match('finished') }); });
        expect(fetchEspnStandings).toHaveBeenCalledTimes(2);
        expect(fetchEspnStandings).toHaveBeenLastCalledWith('super-lig', 2026, { force: true });
    });
});
