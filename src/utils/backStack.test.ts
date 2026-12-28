// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addBackStep } from './backStack';

/** The browser's history, reduced to what the back steps use. */
const fakeHistory = () => {
    const entries: unknown[] = [null];
    let at = 0;
    return {
        get state() { return entries[at]; },
        get length() { return entries.length; },
        scrollRestoration: 'auto',
        pushState: (state: unknown) => {
            entries.splice(at + 1);
            entries.push(state);
            at += 1;
        },
        go: (step: number) => {
            window.setTimeout(() => {
                at += step;
                window.dispatchEvent(new PopStateEvent('popstate'));
            }, 5);
        },
        position: () => at,
    };
};

describe('back steps', () => {
    let history: ReturnType<typeof fakeHistory>;
    const settle = () => vi.advanceTimersByTime(50);

    beforeEach(() => {
        vi.useFakeTimers();
        history = fakeHistory();
        vi.stubGlobal('history', history);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('closes the window on top first and only then the one under it', () => {
        const closed: string[] = [];
        const removeTable = addBackStep(() => { closed.push('table'); removeTable(); });
        settle();
        const removePlayer = addBackStep(() => { closed.push('player'); removePlayer(); });
        settle();
        expect(history.position()).toBe(2);

        history.go(-1);
        settle();
        expect(closed).toEqual(['player']);
        history.go(-1);
        settle();
        expect(closed).toEqual(['player', 'table']);
        expect(history.position()).toBe(0);
    });

    it('takes its entry back when the window closes another way', () => {
        const close = vi.fn();
        const remove = addBackStep(close);
        settle();
        remove();
        settle();
        expect(history.position()).toBe(0);
        expect(close).not.toHaveBeenCalled();
    });

    it('keeps one entry when a window replaces another, also while the history is still on its way back', () => {
        const removeMenu = addBackStep(vi.fn());
        settle();
        removeMenu();
        vi.advanceTimersByTime(1);
        const close = vi.fn();
        const remove = addBackStep(close);
        settle();
        expect(history.position()).toBe(1);
        expect(close).not.toHaveBeenCalled();
        remove();
        settle();
    });

    it('guards a window that refuses to close again', () => {
        const remove = addBackStep(vi.fn());
        settle();
        history.go(-1);
        settle();
        expect(history.position()).toBe(1);
        remove();
        settle();
    });
});
