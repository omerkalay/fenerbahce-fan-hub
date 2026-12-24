import { useEffect, useRef, type RefObject } from 'react';
import { ownsSideways, SCREEN_EDGE } from '../utils/swipeAreas';

const MIN_DISTANCE = 60;
const MAX_DURATION_MS = 700;
/** The sideways part must clearly win, so a slanted scroll never changes the tab. */
const DIRECTION_RATIO = 1.8;

/** Swipes an inner set of tabs already used, so the page around it leaves them alone. */
const usedSwipes = new WeakSet<Event>();

/**
 * Calls back with 1 for a swipe to the left (next) and -1 for one to the right.
 * Return false when there is nothing on that side, and the swipe goes on to the tabs around this one.
 */
export const useSwipeNavigation = (ref: RefObject<HTMLElement | null>, onSwipe: (step: 1 | -1) => boolean, enabled = true): void => {
    const callback = useRef(onSwipe);
    useEffect(() => { callback.current = onSwipe; });

    useEffect(() => {
        const root = ref.current;
        if (!root || !enabled) return;
        let start: { x: number; y: number; at: number } | null = null;

        const handleStart = (event: TouchEvent) => {
            const touch = event.touches[0];
            const usable = event.touches.length === 1
                && touch.clientX > SCREEN_EDGE
                && touch.clientX < window.innerWidth - SCREEN_EDGE
                && !ownsSideways(event.target, root);
            start = usable ? { x: touch.clientX, y: touch.clientY, at: Date.now() } : null;
        };
        const handleEnd = (event: TouchEvent) => {
            if (!start || usedSwipes.has(event)) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            const quick = Date.now() - start.at <= MAX_DURATION_MS;
            start = null;
            if (quick && Math.abs(dx) >= MIN_DISTANCE && Math.abs(dx) > Math.abs(dy) * DIRECTION_RATIO) {
                if (callback.current(dx < 0 ? 1 : -1)) usedSwipes.add(event);
            }
        };
        const cancel = () => { start = null; };

        root.addEventListener('touchstart', handleStart, { passive: true });
        root.addEventListener('touchend', handleEnd, { passive: true });
        root.addEventListener('touchcancel', cancel, { passive: true });
        return () => {
            root.removeEventListener('touchstart', handleStart);
            root.removeEventListener('touchend', handleEnd);
            root.removeEventListener('touchcancel', cancel);
        };
    }, [enabled, ref]);
};
