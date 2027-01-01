// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveLeagueMatch } from '../types';

vi.mock('../services/api', () => ({
    fetchLeagueFixtures: vi.fn().mockResolvedValue(null),
    fetchTodaysLeagueMatches: vi.fn(),
    fetchEspnStandings: vi.fn().mockResolvedValue({ id: 'super-lig', name: '', rows: [] }),
}));
vi.mock('../services/api/data-source', () => ({ readCachedStandings: vi.fn() }));
vi.mock('../contexts/dataSourceContextDef', () => ({ useDataSource: () => ({ modes: { standings: 'espn' } }) }));

import { fetchEspnStandings } from '../services/api';
import { useLiveTable } from './useLiveTable';
import { useStandings } from './useStandings';

describe('the official table after a match', () => {
    beforeEach(() => vi.clearAllMocks());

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
