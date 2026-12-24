import { useEffect, useRef, type RefObject } from 'react';

/** A short pull springs back; this far, or a quick flick, closes. */
const CLOSE_DISTANCE = 110;
const FLICK_DISTANCE = 40;
const FLICK_SPEED = 0.5;
const SETTLE_MS = 200;

/** Content that is scrolled down first scrolls back to its top. */
const isScrolledDown = (target: EventTarget | null, root: HTMLElement): boolean => {
    let element = target instanceof Element ? target : null;
    while (element && element !== root) {
        if (element.scrollTop > 0) return true;
        element = element.parentElement;
    }
    return false;
};

/**
 * Lets a full-screen window follow the finger down and close, like a story.
 * The backdrop fades with it, unless `fades` is off. Taps and sideways moves are left alone.
 */
export const useSwipeDownToClose = (ref: RefObject<HTMLElement | null>, onClose: () => void, fades = true): void => {
    const callback = useRef(onClose);
    useEffect(() => { callback.current = onClose; });

    useEffect(() => {
        const root = ref.current;
        if (!root) return;
        const backdrop = fades ? root.closest<HTMLElement>('.modal-backdrop') : null;
        let start: { x: number; y: number; at: number } | null = null;
        let dragging = false;
        let closeTimer: number | undefined;

        const place = (distance: number, animated: boolean) => {
            root.style.transition = animated ? `transform ${SETTLE_MS}ms ease-out` : 'none';
            root.style.transform = distance > 0 ? `translateY(${distance}px)` : '';
            backdrop?.style.setProperty('--drag-fade', `${Math.min(80, (distance / window.innerHeight) * 130)}%`);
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
                if (dx === 0 && dy === 0) return;
                if (dy <= Math.abs(dx) || !event.cancelable) {
                    start = null;
                    return;
                }
                dragging = true;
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
            place(window.innerHeight, true);
            closeTimer = window.setTimeout(() => callback.current(), SETTLE_MS);
        };

        root.addEventListener('touchstart', handleStart, { passive: true });
        root.addEventListener('touchmove', handleMove, { passive: false });
        root.addEventListener('touchend', handleEnd);
        root.addEventListener('touchcancel', release);
        return () => {
            window.clearTimeout(closeTimer);
            root.removeEventListener('touchstart', handleStart);
            root.removeEventListener('touchmove', handleMove);
            root.removeEventListener('touchend', handleEnd);
            root.removeEventListener('touchcancel', release);
        };
    }, [fades, ref]);
};
