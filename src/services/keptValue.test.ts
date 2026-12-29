// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onKeptValue } from './keptValue';

const open = vi.hoisted(() => ({ count: 0, lowest: Infinity }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (_ref: string, next: (snapshot: unknown) => void) => {
        open.count += 1;
        next({ val: () => 'value' });
        return () => { open.count -= 1; open.lowest = Math.min(open.lowest, open.count); };
    }
}));

beforeEach(() => { vi.useFakeTimers(); open.count = 0; open.lowest = Infinity; });
afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); });

it('keeps one connection open between two visits and closes it later', () => {
    onKeptValue('cache/a', vi.fn())();
    expect(open.count).toBe(1);

    vi.advanceTimersByTime(4 * 60_000);
    const onData = vi.fn();
    const leave = onKeptValue('cache/a', onData);
    expect(onData).toHaveBeenCalledOnce();
    leave();
    expect(open).toEqual({ count: 1, lowest: 1 });

    // The second visit starts the wait again.
    vi.advanceTimersByTime(4 * 60_000);
    expect(open.count).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(open.count).toBe(0);
});
