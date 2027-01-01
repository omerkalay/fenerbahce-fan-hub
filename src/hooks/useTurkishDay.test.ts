// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useTurkishDay } from './useTurkishDay';

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('renews at midnight in Türkiye, day after day', () => {
    vi.useFakeTimers({ now: new Date('2027-02-05T23:59:59+03:00') });
    const { result } = renderHook(() => useTurkishDay());
    act(() => { vi.advanceTimersByTime(900); });
    expect(result.current).toBe(Date.parse('2027-02-05T23:59:59+03:00'));
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBeGreaterThanOrEqual(Date.parse('2027-02-06T00:00:00+03:00'));
    act(() => { vi.advanceTimersByTime(24 * 60 * 60 * 1000); });
    expect(result.current).toBeGreaterThanOrEqual(Date.parse('2027-02-07T00:00:00+03:00'));
});
