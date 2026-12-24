// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRetryCount, getSavedAt, getStaleResources, readSaved, refreshSaved } from './savedData';

describe('saved data', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: 1_000_000 });
        localStorage.clear();
    });
    afterEach(async () => {
        await refreshSaved('standings', async () => ['clean']);
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('keeps good data with its time and season', async () => {
        const result = await refreshSaved('standings', async () => ['a'], { season: 2026 });

        expect(result).toEqual({ data: ['a'], fresh: true });
        expect(readSaved('standings', 2026)).toEqual(['a']);
        expect(readSaved('standings', 2027)).toBeNull();
        expect(getSavedAt('standings')).toBe(1_000_000);
    });

    it('does not call an answer newer because it was handed back again', async () => {
        const rows = ['a'];
        await refreshSaved('standings', async () => rows);
        vi.setSystemTime(5_000_000);
        await refreshSaved('standings', async () => rows);
        expect(getSavedAt('standings')).toBe(1_000_000);
    });

    it('keeps the saved copy and its time when a refresh fails or gives poor data', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await refreshSaved('standings', async () => ['a']);
        vi.setSystemTime(2_000_000);

        expect(await refreshSaved('standings', async () => { throw new Error('offline'); })).toEqual({ data: null, fresh: false });
        expect(await refreshSaved('standings', async () => [] as string[], { isGood: (rows) => rows.length > 0 }))
            .toEqual({ data: [], fresh: false });

        expect(readSaved('standings')).toEqual(['a']);
        expect(getSavedAt('standings')).toBe(1_000_000);
        expect(getStaleResources().has('standings')).toBe(true);
    });

    it('calls the data old while a slow refresh is still running', async () => {
        await refreshSaved('standings', async () => ['a']);
        const refresh = refreshSaved('standings', () => new Promise<string[]>((resolve) => { setTimeout(() => resolve(['b']), 8_000); }));

        await vi.advanceTimersByTimeAsync(6_000);
        expect(getStaleResources().has('standings')).toBe(true);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(await refresh).toEqual({ data: ['b'], fresh: true });
        expect(getStaleResources().has('standings')).toBe(false);
    });

    it('asks for another try when the connection returns', () => {
        const before = getRetryCount();
        window.dispatchEvent(new Event('online'));
        expect(getRetryCount()).toBe(before + 1);
    });

    it('survives a damaged copy', () => {
        localStorage.setItem('fb_saved_standings', '{broken');
        expect(readSaved('standings')).toBeNull();
    });
});
