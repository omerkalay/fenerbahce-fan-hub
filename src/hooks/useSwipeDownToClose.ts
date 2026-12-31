import { useEffect, useRef, type RefObject } from 'react';

/** A pull closes after this share of the window's height, within these limits. Shorter ones spring back. */
const CLOSE_SHARE = 0.3;
const MIN_CLOSE_DISTANCE = 130;
const MAX_CLOSE_DISTANCE = 200;
/** Until then the window follows more slowly than the finger, so it feels held. */
const RESISTANCE = 0.55;
/** A quick flick closes sooner, in pixels per millisecond over the last moments of the pull. */
const FLICK_DISTANCE = 70;
const FLICK_SPEED = 0.5;
const SPEED_WINDOW_MS = 60;
/** A finger on its way back up has changed its mind. */
const RETURN_SPEED = -0.15;
/** A list that has only just stopped: the next swipe still means the list, not the window. */
const LIST_REST_MS = 500;
const SETTLE_MS = 200;
/** Finger travel before the pull picks a direction, and until when it can still turn out to be a sideways move. */
const SLOP = 3;
const UNDECIDED = 12;

const closeDistance = (root: HTMLElement): number =>
    Math.min(MAX_CLOSE_DISTANCE, Math.max(MIN_CLOSE_DISTANCE, root.offsetHeight * CLOSE_SHARE));

const isScrollable = (element: Element): boolean =>
    element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);

/** Whether the finger is on a list that scrolls, not on the header of the window. */
const isOnList = (target: EventTarget | null, root: HTMLElement): boolean => {
    let element = target instanceof Element && root.contains(target) ? target : null;
    while (element && element !== root) {
        if (isScrollable(element)) return true;
        element = element.parentElement;
    }
    return false;
};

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
 * It holds back a little, so that a stray swipe or one meant for the list does not close it.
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
        let start: { x: number; y: number; closeAt: number; onList: boolean } | null = null;
        let recent: { y: number; at: number }[] = [];
        let listMovedAt = -Infinity;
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
        const handleScroll = (event: Event) => {
            if (event.target instanceof Element && isScrollable(event.target)) listMovedAt = Date.now();
        };
        const release = () => {
            if (dragging) place(0, true);
            start = null;
            dragging = false;
        };
        const handleStart = (event: TouchEvent) => {
            if (event.touches.length !== 1) return release();
            if (closeTimer !== undefined || isScrolledDown(event.target, root)) return;
            const onList = isOnList(event.target, root);
            if (onList && Date.now() - listMovedAt < LIST_REST_MS) return;
            const touch = event.touches[0];
            start = { x: touch.clientX, y: touch.clientY, closeAt: closeDistance(root), onList };
            recent = [];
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
            // The time of the touch itself: on a busy phone the handler may run late.
            const now = event.timeStamp;
            recent = [...recent.filter(({ at }) => now - at <= SPEED_WINDOW_MS), { y: event.touches[0].clientY, at: now }];
            const held = Math.min(Math.max(0, dy), start.closeAt);
            place(held * RESISTANCE + Math.max(0, dy - start.closeAt), false);
        };
        const handleEnd = (event: TouchEvent) => {
            if (!start || !dragging) return release();
            const distance = event.changedTouches[0].clientY - start.y;
            const [from] = recent;
            const last = recent[recent.length - 1];
            // A finger that rested before it was lifted has no speed left.
            const isResting = event.timeStamp - last.at > SPEED_WINDOW_MS;
            const speed = isResting ? 0 : (last.y - from.y) / Math.max(1, last.at - from.at);
            const isFlick = !start.onList && distance >= FLICK_DISTANCE && speed >= FLICK_SPEED;
            if (speed < RETURN_SPEED || (distance < start.closeAt && !isFlick)) return release();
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
        root.addEventListener('scroll', handleScroll, { capture: true, passive: true });
        return () => {
            window.clearTimeout(closeTimer);
            area.removeEventListener('touchstart', handleStart);
            area.removeEventListener('touchmove', handleMove);
            area.removeEventListener('touchend', handleEnd);
            area.removeEventListener('touchcancel', release);
            root.removeEventListener('scroll', handleScroll, { capture: true });
        };
    }, [enabled, ref]);
};
