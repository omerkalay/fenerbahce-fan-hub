// @vitest-environment happy-dom
import { Activity, createElement, type ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFixtureData } from './useFixtureData';
import { fetchFenerbahceFixtures, fetchMatchSummary } from '../services/api';
import type { FixtureMatch, LiveMatchData, MatchSummaryData } from '../types';

vi.mock('../services/api', () => ({ fetchFenerbahceFixtures: vi.fn(), fetchMatchSummary: vi.fn() }));
vi.mock('../contexts/dataSourceContextDef', () => ({ useDataSource: () => ({ modes: { fixtures: 'espn' } }) }));
vi.mock('../services/api/data-source', () => ({ readCachedFixtures: vi.fn() }));

const fixture = (id: string) => ({ id, status: { state: 'post', completed: true }, date: '2024-09-01T17:00:00Z', summaryAvailable: true }) as FixtureMatch;
const summary = (name: string): MatchSummaryData => ({ homeTeam: { name, score: '1' }, events: [], stats: [] });
const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => { resolve = done; });
    return { promise, resolve };
};

describe('useFixtureData summary requests', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(fetchFenerbahceFixtures).mockResolvedValue({
            source: 'espn', seasonStartYear: 2026, season: null, team: null, matches: [],
        });
    });
    afterEach(cleanup);

    it.each([summary('A'), null])('ignores obsolete success or failure after opening another match', async (oldResult) => {
        const first = deferred<MatchSummaryData | null>();
        const second = deferred<MatchSummaryData | null>();
        vi.mocked(fetchMatchSummary).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const { result } = renderHook(() => useFixtureData());
        await act(async () => {});
        act(() => { void result.current.openSummaryModal(fixture('A')); });
        act(() => { result.current.closeSummaryModal(); });
        act(() => { void result.current.openSummaryModal(fixture('B')); });
        await act(async () => { second.resolve(summary('B')); });
        await act(async () => { first.resolve(oldResult); });
        expect(result.current.activeSummaryMatch?.id).toBe('B');
        expect(result.current.activeSummaryData?.homeTeam?.name).toBe('B');
        expect(result.current.summaryError).toBeNull();
        expect(result.current.summaryLoading).toBe(false);
    });

    it('does not complete the new loading state when an older response arrives first', async () => {
        const first = deferred<MatchSummaryData | null>();
        const second = deferred<MatchSummaryData | null>();
        vi.mocked(fetchMatchSummary).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const { result } = renderHook(() => useFixtureData());
        await act(async () => {});
        act(() => { void result.current.openSummaryModal(fixture('A')); });
        act(() => { void result.current.openSummaryModal(fixture('B')); });
        await act(async () => { first.resolve(summary('A')); });
        expect(result.current.summaryLoading).toBe(true);
        expect(result.current.activeSummaryData).toBeNull();
        act(() => { result.current.closeSummaryModal(); });
        await act(async () => { second.resolve(summary('B')); });
        expect(result.current.activeSummaryMatch).toBeNull();
        expect(result.current.activeSummaryData).toBeNull();
    });

    it('keeps a past season on screen when it cannot be read again', async () => {
        const list = { source: 'espn' as const, seasonStartYear: 2024, season: null, team: null, matches: [fixture('A')] };
        vi.mocked(fetchFenerbahceFixtures).mockResolvedValue(list);
        let mode: 'visible' | 'hidden' = 'visible';
        const wrapper = ({ children }: { children: ReactNode }) => createElement(Activity, { mode, children });
        const { result, rerender } = renderHook(() => useFixtureData(), { wrapper });
        await act(async () => { result.current.setSelectedSeasonStartYear(2024); });
        const calls = vi.mocked(fetchFenerbahceFixtures).mock.calls.length;
        vi.mocked(fetchFenerbahceFixtures).mockResolvedValue({ ...list, matches: [], error: true });
        mode = 'hidden';
        rerender();
        mode = 'visible';
        await act(async () => { rerender(); });
        expect(fetchFenerbahceFixtures).toHaveBeenCalledTimes(calls + 1);
        expect(result.current.visibleMatchCount).toBe(1);
        expect(result.current.error).toBeNull();
    });

    it('moves the match to the played ones after the whistle, with its penalties', async () => {
        const date = '2027-01-05T17:30:00Z';
        const upcoming = { id: 'sofa', date, status: { state: 'pre', completed: false }, homeTeam: { name: 'A' }, awayTeam: { name: 'Fenerbahçe' } } as unknown as FixtureMatch;
        vi.mocked(fetchFenerbahceFixtures).mockResolvedValue({ source: 'espn', seasonStartYear: 2026, season: null, team: null, matches: [upcoming] });
        const live = (matchState: 'in' | 'post') => ({
            matchState, homeTeam: { name: 'A', score: '1' }, awayTeam: { name: 'Fenerbahçe', score: '1' }, shootout: { home: 3, away: 5 }
        }) as LiveMatchData;
        const { result, rerender } = renderHook(({ state }) => useFixtureData(live(state), Date.parse(date)), { initialProps: { state: 'in' as 'in' | 'post' } });
        await act(async () => {});
        expect(result.current.lists.upcoming[0]).toMatchObject({ status: { state: 'in' }, homeTeam: { score: '1' } });
        rerender({ state: 'post' });
        expect(result.current.lists.upcoming).toEqual([]);
        expect(result.current.lists.played[0]).toMatchObject({ shootout: { home: 3, away: 5 }, awayTeam: { score: '1' } });
    });

    it('takes a corrected shootout for a match that was read as finished', async () => {
        const date = '2027-01-05T17:30:00Z';
        const finished = {
            id: 'sofa', date, status: { state: 'post', completed: true }, shootout: { home: 3, away: 4 },
            homeTeam: { name: 'A', score: '1' }, awayTeam: { name: 'Fenerbahçe', score: '1' }
        } as unknown as FixtureMatch;
        vi.mocked(fetchFenerbahceFixtures).mockResolvedValue({ source: 'espn', seasonStartYear: 2026, season: null, team: null, matches: [finished] });
        const live = (shootout: LiveMatchData['shootout']) => ({
            matchState: 'post', homeTeam: { name: 'A', score: '1' }, awayTeam: { name: 'Fenerbahçe', score: '1' }, shootout
        }) as LiveMatchData;
        const { result, rerender } = renderHook(({ shootout }) => useFixtureData(live(shootout), Date.parse(date)), { initialProps: { shootout: null as LiveMatchData['shootout'] } });
        await act(async () => {});
        expect(result.current.lists.played[0].shootout).toEqual({ home: 3, away: 4 });
        rerender({ shootout: { home: 4, away: 3 } });
        expect(result.current.lists.played[0].shootout).toEqual({ home: 4, away: 3 });
    });

    it('drops a refresh that answers after another season was picked', async () => {
        const list = (year: number, id: string) => ({ source: 'espn' as const, seasonStartYear: year, season: null, team: null, matches: [fixture(id)] });
        const { result } = renderHook(() => useFixtureData());
        await act(async () => {});
        const late = deferred<ReturnType<typeof list>>();
        vi.mocked(fetchFenerbahceFixtures).mockReturnValueOnce(late.promise).mockResolvedValue(list(2024, 'old'));
        act(() => { void result.current.handleRefresh(); });
        await act(async () => { result.current.setSelectedSeasonStartYear(2024); });
        await act(async () => { late.resolve(list(2026, 'new')); });
        expect(result.current.lists.played.map(({ id }) => id)).toEqual(['old']);
        expect(result.current.isRefreshing).toBe(false);
    });
});
