interface TouchHandlers {
    start: (event: TouchEvent) => void;
    /** May cancel the browser's own scrolling. */
    move: (event: TouchEvent) => void;
    end: (event: TouchEvent) => void;
    cancel: (event: TouchEvent) => void;
}

/**
 * Listens to the finger on an area. A touch keeps reporting to the element it began on. When that
 * one is replaced meanwhile, for example a loading row by the list, the area hears nothing more and
 * what the finger moved would stay where it is, so the element itself is listened to as well.
 */
export const listenToTouch = (area: HTMLElement, { start, move, end, cancel }: TouchHandlers): (() => void) => {
    let letGo = () => {};
    const follow = (target: EventTarget | null) => {
        letGo();
        if (!(target instanceof Element) || target === area) return;
        const whenLost = (handler: (event: TouchEvent) => void) => (event: Event) => {
            if (!area.contains(target)) handler(event as TouchEvent);
        };
        const lostMove = whenLost(move);
        const lostEnd = whenLost(end);
        const lostCancel = whenLost(cancel);
        target.addEventListener('touchmove', lostMove, { passive: false });
        target.addEventListener('touchend', lostEnd);
        target.addEventListener('touchcancel', lostCancel);
        letGo = () => {
            target.removeEventListener('touchmove', lostMove);
            target.removeEventListener('touchend', lostEnd);
            target.removeEventListener('touchcancel', lostCancel);
        };
    };
    const handleStart = (event: TouchEvent) => {
        follow(event.target);
        start(event);
    };

    area.addEventListener('touchstart', handleStart, { passive: true });
    area.addEventListener('touchmove', move, { passive: false });
    area.addEventListener('touchend', end);
    area.addEventListener('touchcancel', cancel);
    return () => {
        letGo();
        area.removeEventListener('touchstart', handleStart);
        area.removeEventListener('touchmove', move);
        area.removeEventListener('touchend', end);
        area.removeEventListener('touchcancel', cancel);
    };
};
