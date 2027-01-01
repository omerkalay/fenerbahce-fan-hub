// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveMatchState } from './useLiveMatchState';
import type { LiveMatchData, MatchData } from '../types';

vi.mock('../services/api', () => ({ BACKEND_URL: 'https://test.example/api' }));

const match: MatchData = {
  id: 1, startTimestamp: 1_800_000_000,
  homeTeam: { id: 3052, name: 'Fenerbahçe' }, awayTeam: { id: 2, name: 'Lyon' },
  tournament: { name: 'UEFA' },
};
const live: LiveMatchData = {
  matchId: 'provider-1', startTimestamp: match.startTimestamp, matchState: 'in',
  homeTeam: { name: 'Fenerbahçe', score: '2' }, awayTeam: { name: 'Lyon', score: '1' },
};
const response = (data: LiveMatchData) => ({ ok: true, json: async () => data }) as Response;
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};
const fetchMock = vi.fn<typeof fetch>();

describe('useLiveMatchState request lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime((match.startTimestamp + 60) * 1000);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('serializes requests, retains the score on failure, and clears the warning on recovery', async () => {
    fetchMock.mockResolvedValueOnce(response(live));
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    expect(result.current.liveMatchData).toEqual(live);

    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    act(() => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => { pending.resolve({ ok: false, status: 503 } as Response); });
    expect(result.current.liveMatchData).toEqual(live);
    expect(result.current.liveMatchError).toBeNull();

    fetchMock.mockResolvedValue({ ok: false, status: 503 } as Response);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(result.current.liveMatchError).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(result.current.liveMatchData).toEqual(live);
    expect(result.current.liveMatchError).toContain('Son alınan bilgiler');

    fetchMock.mockResolvedValueOnce(response(live));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(result.current.liveMatchError).toBeNull();
  });

  it('says from when the score is once the source has stopped', async () => {
    fetchMock.mockResolvedValueOnce(response({ ...live, scoreAgeMs: 70 * 60_000 }));
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    expect(result.current.liveMatchData?.homeTeam?.score).toBe('2');
    expect(result.current.liveMatchError).toMatch(/^Skor saat \d\d:\d\d itibarıyla/);

    fetchMock.mockResolvedValueOnce(response(live));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(result.current.liveMatchError).toBeNull();
  });

  it('aborts a hanging request after fifteen seconds and retries', async () => {
    let signal!: AbortSignal;
    fetchMock.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      signal = init!.signal!;
      signal.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')));
    }));
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(signal.aborted).toBe(true);
    expect(result.current.liveMatchError).toContain('Yeniden deneniyor');
    fetchMock.mockResolvedValueOnce(response(live));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(result.current.liveMatchState).toBe('in');
  });

  it('ignores a late response after the scheduled fixture changes', async () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    const { result, rerender } = renderHook(({ current }) => useLiveMatchState(null, current), {
      initialProps: { current: match },
    });
    const previousSignal = fetchMock.mock.calls[0][1]!.signal!;
    const future = { ...match, id: 3, startTimestamp: match.startTimestamp + 86400 };
    rerender({ current: future });
    expect(previousSignal.aborted).toBe(true);
    await act(async () => { pending.resolve(response(live)); });
    expect(result.current.liveMatchData).toBeNull();
    expect(result.current.liveMatchState).toBe('countdown');
  });

  it.each([['post', 2], ['unsupported', 1]] as const)('stops polling for %s but resets for a new fixture', async (state, looks) => {
    fetchMock.mockResolvedValue(response({ ...live, matchState: state }));
    const { result, rerender } = renderHook(({ current }) => useLiveMatchState(null, current), {
      initialProps: { current: match },
    });
    await act(async () => {});
    rerender({ current: { ...match } });
    await act(async () => {
      window.dispatchEvent(new Event('pageshow'));
      await vi.advanceTimersByTimeAsync(120_000);
    });
    // Coming back to the page also counts as a look after the end.
    expect(fetchMock).toHaveBeenCalledTimes(looks);
    expect(result.current.liveMatchState).toBe(state);
    rerender({ current: { ...match, id: 2, startTimestamp: match.startTimestamp + 86400 } });
    expect(result.current.liveMatchState).toBe('countdown');
    expect(result.current.liveMatchData).toBeNull();
  });

  it('looks once more after the end and follows a match that goes on', async () => {
    fetchMock.mockResolvedValue(response({ ...live, matchState: 'post' }));
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(3 * 60_000); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValue(response(live));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(result.current.liveMatchState).toBe('in');
    fetchMock.mockResolvedValue(response({ ...live, matchState: 'post' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000 + 4 * 60_000); });
    const calls = fetchMock.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(20 * 60_000); });
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    expect(result.current.liveMatchState).toBe('post');
  });

  it('keeps the end on the screen once the server has put the match away', async () => {
    fetchMock.mockResolvedValueOnce(response({ ...live, matchState: 'post' }));
    fetchMock.mockResolvedValue(response({ matchState: 'no-match' } as LiveMatchData));
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60_000); });
    expect(result.current.liveMatchState).toBe('post');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps asking for a cup score that has not come yet', async () => {
    const cup = { ...match, tournament: { ...match.tournament, uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } } } as MatchData;
    fetchMock.mockResolvedValueOnce(response({ matchState: 'unsupported' })).mockResolvedValue(response(live));
    const { result } = renderHook(() => useLiveMatchState(null, cup));
    await act(async () => {});
    expect(result.current.liveMatchState).toBe('unsupported');
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(result.current.liveMatchState).toBe('in');
  });

  it('pauses while hidden and fetches immediately on resume', async () => {
    fetchMock.mockResolvedValue(response(live));
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(fetchMock).toHaveBeenCalledOnce();
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks again soon when the first request after waking up fails', async () => {
    fetchMock.mockResolvedValueOnce(response(live));
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(20 * 60_000); });
    fetchMock.mockRejectedValueOnce(new TypeError('Load failed')).mockRejectedValueOnce(new TypeError('Load failed'));
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(4_000); });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // Only once: a server in trouble is not asked every few seconds.
    await act(async () => { await vi.advanceTimersByTimeAsync(29_000); });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockResolvedValueOnce(response({ ...live, homeTeam: { name: 'Fenerbahçe', score: '3' } }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(result.current.liveMatchData?.homeTeam?.score).toBe('3');
    expect(result.current.liveMatchError).toBeNull();
  });

  it('gives up a request that was frozen with the phone', async () => {
    fetchMock.mockResolvedValueOnce(response(live));
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const { result } = renderHook(() => useLiveMatchState(null, match));
    await act(async () => {});
    fetchMock.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    // The phone sleeps: the clock goes on, the timers do not.
    vi.setSystemTime(Date.now() + 10 * 60_000);
    fetchMock.mockResolvedValueOnce(response({ ...live, awayTeam: { name: 'Lyon', score: '2' } }));
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.current.liveMatchData?.awayTeam?.score).toBe('2');
    expect(result.current.liveMatchError).toBeNull();
    fetchMock.mockResolvedValue(response(live));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('starts polling when the countdown ends and rejects another fixture payload', async () => {
    const future = { ...match, startTimestamp: match.startTimestamp + 3600 };
    fetchMock.mockResolvedValue(response({ ...live, awayTeam: { name: 'Konyaspor' } }));
    const { result } = renderHook(() => useLiveMatchState(null, future));
    expect(fetchMock).not.toHaveBeenCalled();
    vi.setSystemTime(future.startTimestamp * 1000);
    await act(async () => { result.current.onCountdownEnd(); });
    expect(result.current.liveMatchState).toBe('checking');
    expect(result.current.liveMatchData).toBeNull();
  });

  it('does not start requests in simulation safe mode', () => {
    const { result } = renderHook(() => useLiveMatchState(null, match, { enabled: false }));
    act(() => { result.current.onCountdownEnd(); });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.liveMatchState).toBe('idle');
  });

  it('starts by itself at kickoff while Pano and its countdown are not open', async () => {
    const future = { ...match, startTimestamp: match.startTimestamp + 40 * 24 * 3600 };
    fetchMock.mockResolvedValue(response({ ...live, startTimestamp: future.startTimestamp }));
    const { result } = renderHook(() => useLiveMatchState(null, future));
    await act(async () => { await vi.advanceTimersByTimeAsync(39 * 24 * 3600_000); });
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(24 * 3600_000); });
    expect(result.current.liveMatchState).toBe('in');
  });
});
