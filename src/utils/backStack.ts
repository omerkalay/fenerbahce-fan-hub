/**
 * Open windows and the phone's back button (or back swipe).
 *
 * Every open window adds one entry to the browser history, so going back closes the
 * window on top instead of leaving the site. The history is only brought in line after
 * React is done, so one window that replaces another uses the entry that is already there.
 */
const STATE_KEY = 'fbhubWindows';

type Close = () => void;
const stack: { close: Close }[] = [];

const readDepth = (): number => Number(window.history.state?.[STATE_KEY]) || 0;

let depth = 0;
/** Our own way back through the history is running; it must not close anything. */
let returning = false;
let goingBack = false;
let syncTimer: number | undefined;
let listening = false;

const sync = () => {
    syncTimer = undefined;
    if (returning) return;
    while (depth < stack.length) {
        depth += 1;
        window.history.pushState({ ...window.history.state, [STATE_KEY]: depth }, '');
    }
    if (depth > stack.length) {
        returning = true;
        window.history.go(stack.length - depth);
    }
};
const scheduleSync = () => {
    if (syncTimer === undefined) syncTimer = window.setTimeout(sync);
};

const handlePopState = () => {
    depth = readDepth();
    if (returning) {
        returning = false;
    } else if (depth < stack.length) {
        goingBack = true;
        stack.slice(depth).reverse().forEach(({ close }) => close());
        window.setTimeout(() => { goingBack = false; });
    }
    // Also covers a window that stayed open, and the forward button.
    scheduleSync();
};

const listen = () => {
    if (listening) return;
    listening = true;
    depth = readDepth();
    // The site places the scroll itself; the browser's own memory would jump.
    window.history.scrollRestoration = 'manual';
    window.addEventListener('popstate', handlePopState);
};

/** True while the back button closes a window. */
export const isGoingBack = (): boolean => goingBack;

/** Makes the next step back call `close`; returns what takes it off again. */
export const addBackStep = (close: Close): (() => void) => {
    listen();
    const step = { close };
    stack.push(step);
    scheduleSync();
    return () => {
        const index = stack.indexOf(step);
        if (index >= 0) stack.splice(index, 1);
        scheduleSync();
    };
};
