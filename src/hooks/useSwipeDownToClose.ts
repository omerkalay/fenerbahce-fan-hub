import { useEffect, useRef, type RefObject } from 'react';

/** A short pull springs back; this far, or a quick flick, closes. */
const CLOSE_DISTANCE = 110;
const FLICK_DISTANCE = 40;
const FLICK_SPEED = 0.5;
const SETTLE_MS = 200;
/** Finger travel before the pull picks a direction, and until when it can still turn out to be a sideways move. */
const SLOP = 3;
const UNDECIDED = 12;

/** Content that is scrolled down first scrolls back to its top. */
const isScrolledDown = (target: EventTarget | null, root: HTMLElement): boolean => {
    if (!(target instanceof Element) || !root.contains(target)) return false;
    let element: Element | null = target;
    while (element && element !== root) {
        if (element.scrollTop > 0) return true;
        element = element.parentElement;
    }
    return false;
};

/**
 * Lets a window follow the finger down and close, like a story. The backdrop, when the
 * window has one of its own, fades with it, and a pull may also start on it. Taps and sideways moves are left alone.
 */
export const useSwipeDownToClose = (ref: RefObject<HTMLElement | null>, onClose: () => void, enabled = true): void => {
    const callback = useRef(onClose);
    useEffect(() => { callback.current = onClose; });

    useEffect(() => {
        const root = ref.current;
        if (!root || !enabled) return;
        const viewport = root.parentElement;
        const backdrop = viewport?.classList.contains('modal-viewport') ? viewport.parentElement : null;
        const area = backdrop ?? root;
        let backdropColor: string | null = null;
        let start: { x: number; y: number; at: number } | null = null;
        let dragging = false;
        let closeTimer: number | undefined;

        const place = (distance: number, animated: boolean) => {
            root.style.transition = animated ? `transform ${SETTLE_MS}ms ease-out` : 'none';
            root.style.transform = distance > 0 ? `translateY(${distance}px)` : '';
            if (!backdrop) return;
            backdropColor ??= getComputedStyle(backdrop).backgroundColor;
            const faded = Math.min(80, (distance / window.innerHeight) * 130);
            backdrop.style.backgroundColor = distance > 0 ? `color-mix(in srgb, ${backdropColor}, transparent ${faded}%)` : '';
        };
        const release = () => {
            if (dragging) place(0, true);
            start = null;
            dragging = false;
        };
        const handleStart = (event: TouchEvent) => {
            if (event.touches.length !== 1) return release();
            if (closeTimer !== undefined || isScrolledDown(event.target, root)) return;
            const touch = event.touches[0];
            start = { x: touch.clientX, y: touch.clientY, at: Date.now() };
        };
        const handleMove = (event: TouchEvent) => {
            if (!start) return;
            const dx = event.touches[0].clientX - start.x;
            const dy = event.touches[0].clientY - start.y;
            if (!dragging) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
                if (dy <= Math.abs(dx) || !event.cancelable) {
                    start = null;
                    return;
                }
                dragging = true;
            } else if (Math.max(Math.abs(dx), dy) < UNDECIDED && Math.abs(dx) > dy) {
                release();
                return;
            }
            // Keeps the page from scrolling or refreshing, and the lifted finger from counting as a tap.
            if (event.cancelable) event.preventDefault();
            place(Math.max(0, dy), false);
        };
        const handleEnd = (event: TouchEvent) => {
            if (!start || !dragging) return release();
            const distance = event.changedTouches[0].clientY - start.y;
            const speed = distance / Math.max(1, Date.now() - start.at);
            if (distance < CLOSE_DISTANCE && (distance < FLICK_DISTANCE || speed < FLICK_SPEED)) return release();
            start = null;
            dragging = false;
            root.dataset.pulledAway = '';
            place(window.innerHeight, true);
            closeTimer = window.setTimeout(() => callback.current(), SETTLE_MS);
        };

        area.addEventListener('touchstart', handleStart, { passive: true });
        area.addEventListener('touchmove', handleMove, { passive: false });
        area.addEventListener('touchend', handleEnd);
        area.addEventListener('touchcancel', release);
        return () => {
            window.clearTimeout(closeTimer);
            area.removeEventListener('touchstart', handleStart);
            area.removeEventListener('touchmove', handleMove);
            area.removeEventListener('touchend', handleEnd);
            area.removeEventListener('touchcancel', release);
        };
    }, [enabled, ref]);
};
