import { Activity, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ownsSideways, SCREEN_EDGE } from '../utils/swipeAreas';

/** Finger travel before the drag picks a direction. */
const SLOP = 8;
/** The sideways part must clearly win, so a slanted scroll never moves the page. */
const DIRECTION_RATIO = 1.5;
/** Past this part of the width the page changes even without speed. */
const COMMIT_PART = 0.4;
/** Pixels per millisecond that count as a flick. */
const FLICK_SPEED = 0.3;
const SPEED_WINDOW_MS = 100;
const MIN_SETTLE_MS = 220;
const MAX_SETTLE_MS = 380;
/** A page that quick flicks only pass by. */
const PASSING_MS = 140;
/** How fast the page may leave the finger, as distance per time of the whole move. */
const MIN_START_SLOPE = 1.2;
const MAX_START_SLOPE = 3.6;
/** How far a page gives way when nothing is on that side. */
const EDGE_RESISTANCE = 0.25;
const PREPARE_MS = 2_500;
/** A flick has come to rest after this. */
const GLIDE_MS = 1_500;

/** Drags an inner pager already took, so the one around it stays still. */
const takenDrags = new WeakSet<Event>();

interface CaughtMove {
    /** Where the open page was at that moment. */
    x: number;
    /** The step it was about to finish, or null when it was going back. */
    step: 1 | -1 | null;
    /** Pages that quick flicks still had waiting after that one. */
    onward: number;
}

interface Drag {
    startX: number;
    startY: number;
    /** Where the sideways move began; null until the direction is clear. */
    originX: number | null;
    /** Set when the finger caught a page that was still moving. */
    caught: CaughtMove | null;
    dx: number;
    width: number;
    samples: { x: number; at: number }[];
}

export interface SwipePage<Id extends string> {
    id: Id;
    content: ReactNode;
}

interface SwipePagerProps<Id extends string> {
    pages: SwipePage<Id>[];
    active: Id;
    onChange: (id: Id) => void;
    /** Called when the finger lets go and the next page is certain, before it has arrived. */
    onSettle?: (id: Id) => void;
    /** The area that listens to the finger, when it is larger than the moving part. */
    areaRef?: RefObject<HTMLElement | null>;
    /** A bar above the pages that stays on screen, so a page opens right under it. */
    headRef?: RefObject<HTMLElement | null>;
    /** Every page fills the pager and scrolls by itself, instead of with what is around it. */
    ownScroll?: boolean;
    /**
     * A small set of tabs in the middle of a page. Changing them never scrolls that page, a swipe
     * past the last one stays with them, and what is below moves along with their height.
     */
    inPlace?: boolean;
    /** With inPlace: a swipe past the last tab goes on to the page around them. */
    passOn?: boolean;
    /** Space between two pages while they move. */
    gap?: number;
    /** Draws the other pages in the background, so that a swipe finds them ready. */
    prepare?: boolean;
    pageClassName?: string;
}

/**
 * Pages side by side: the page follows the finger and the next one comes in with it.
 * Only the open page is live. The others keep their content, but their timers and
 * listeners rest until they come into view.
 */
const SwipePager = <Id extends string>({
    pages, active, onChange, onSettle, areaRef, headRef, ownScroll = false, inPlace = false, passOn = false, gap = 0, prepare = true, pageClassName = '',
}: SwipePagerProps<Id>) => {
    const trackRef = useRef<HTMLDivElement>(null);
    const pageElements = useRef(new Map<Id, HTMLDivElement>());
    const [beside, setBeside] = useState<Id | null>(null);
    const [prepared, setPrepared] = useState(false);
    const [opened, setOpened] = useState<Id[]>([active]);
    const shown = [active, beside].filter((id): id is Id => id !== null && !opened.includes(id));
    if (shown.length > 0) setOpened([...opened, ...shown]);

    const latest = useRef({ pages, active, onChange, onSettle, gap });
    useLayoutEffect(() => { latest.current = { pages, active, onChange, onSettle, gap }; });

    /** Another way to change the page, such as the menu, ends a move that is still running. */
    const stop = useRef<() => void>(() => undefined);
    /** Puts a page that opens without a swipe at its beginning. */
    const openAtTop = useRef<() => void>(() => undefined);
    const lastActive = useRef(active);
    useLayoutEffect(() => {
        stop.current();
        if (lastActive.current !== active) openAtTop.current();
        lastActive.current = active;
    }, [active]);

    /** Puts both pages where the drag is; also run when the page beside has just appeared. */
    const place = useRef<() => void>(() => undefined);
    useLayoutEffect(() => { place.current(); }, [beside]);

    useEffect(() => {
        if (!prepare) return;
        const timer = window.setTimeout(() => setPrepared(true), PREPARE_MS);
        return () => window.clearTimeout(timer);
    }, [prepare]);

    useEffect(() => {
        const track = trackRef.current;
        const area = areaRef?.current ?? track;
        if (!track || !area) return;

        // Inside a window the content scrolls, not the page.
        const scroller = track.closest<HTMLElement>('[data-scroll-area]');
        const scrollNow = () => (scroller ? scroller.scrollTop : window.scrollY);
        const scrollTo = (top: number) => (scroller ?? window).scrollTo({ top, behavior: 'instant' });
        const trackTop = () => track.getBoundingClientRect().top - (scroller?.getBoundingClientRect().top ?? 0) + scrollNow();

        // A short page still fills the window, so that changing to it never moves the bar above.
        if (scroller && !ownScroll && !inPlace) track.style.minHeight = `${scroller.clientHeight - (headRef?.current?.offsetHeight ?? 0)}px`;

        let drag: Drag | null = null;
        let besideId: Id | null = null;
        let besideStep: 1 | -1 = 1;
        let offset = 0;
        let finish: (() => void) | null = null;
        let finishTimer = 0;
        /** The step the move that is still running will finish, or null when it goes back. */
        let leaving: 1 | -1 | null = null;
        /** How many more pages follow after it. */
        let waiting = 0;
        /** Only when the next page opens further down than this one: how far the bar above still rises. */
        let climb = 0;
        /** The same, for a whole page: the site's header leaves together with the page it stands on. */
        let headerLeaves = false;
        /** The way back: the next page opens at its top and brings the hidden header along. */
        let headerArrives = false;
        /** The same while the header is still partly in view: how far everything comes down. */
        let drop = 0;
        /** Where the page beside starts to show, so that its rows never lie on the header. */
        let besideClip = 0;

        const shell = scroller ? null : track.closest<HTMLElement>('.app-shell');
        const header = shell?.querySelector<HTMLElement>('.app-header') ?? undefined;
        const safeTop = () => (shell ? parseFloat(getComputedStyle(shell).paddingTop) || 0 : 0);

        const elementOf = (id: Id | null) => (id === null ? undefined : pageElements.current.get(id));
        const neighbour = (step: 1 | -1): Id | null => {
            const { pages: list, active: current } = latest.current;
            return list[list.findIndex(({ id }) => id === current) + step]?.id ?? null;
        };

        /**
         * The scroll position the next page opens at. The site's pages open at the very top, tabs under
         * a bar where the bar stays put.
         * A page with a data-opens-here element opens with that one in the middle.
         */
        const openingScroll = (id = besideId) => {
            if (ownScroll || inPlace) return scrollNow();
            const page = elementOf(id);
            const mark = page?.querySelector('[data-opens-here]')?.getBoundingClientRect();
            if (page && mark?.height) {
                const middle = mark.top - page.getBoundingClientRect().top + mark.height / 2;
                return Math.max(0, trackTop() + middle - (scroller?.clientHeight ?? window.innerHeight) / 2);
            }
            if (shell && !headRef) return 0;
            const top = trackTop() - safeTop() - (headRef?.current?.offsetHeight ?? 0);
            return Math.max(0, Math.min(scrollNow(), top));
        };

        /** The curve of a settling page: it goes on at the speed the finger had, then slows down. */
        let curve = 'cubic-bezier(0.22, 0.8, 0.3, 1)';

        const move = (element: HTMLElement | null | undefined, x: number, ms: number, y = 0) => {
            if (!element) return;
            const timing = `${ms}ms ${curve}`;
            element.style.transition = ms > 0 ? `transform ${timing}, clip-path ${timing}` : 'none';
            element.style.transform = `translate3d(${x}px, ${y === 0 ? 0 : `${y}px`}, 0)`;
        };
        const show = (x: number, ms = 0) => {
            offset = x;
            const width = track.clientWidth + latest.current.gap;
            const part = Math.min(1, Math.abs(x) / width);
            const page = elementOf(latest.current.active);
            const next = elementOf(besideId);
            move(page, x, ms, (drop - climb) * part);
            move(next, x + besideStep * width, ms, -drop * (1 - part));
            if (headerLeaves) move(header, x, ms);
            if (headerArrives) move(header, x + besideStep * width, ms, scrollNow());
            if (drop > 0) move(header, 0, ms, drop * part);
            if (climb > 0) {
                move(header, 0, ms, -climb * part);
                move(headRef?.current, 0, ms, -climb * part);
                if (next) next.style.clipPath = `inset(${besideClip - climb * part}px -1rem 0)`;
            }
            if (!inPlace || !next || !page) return;
            track.style.transition = ms > 0 ? `height ${ms}ms ${curve}` : 'none';
            track.style.height = `${page.offsetHeight + (next.offsetHeight - page.offsetHeight) * part}px`;
        };
        const clear = (element: HTMLElement | undefined) => {
            if (!element) return;
            element.style.transition = '';
            element.style.transform = '';
            element.style.top = '';
            element.style.clipPath = '';
        };
        const clearHead = () => {
            if (climb > 0 || drop > 0 || headerLeaves || headerArrives) {
                [header, headRef?.current].forEach((element) => {
                    if (!element) return;
                    element.style.transition = '';
                    element.style.transform = '';
                });
            }
            climb = 0;
            drop = 0;
            headerLeaves = false;
            headerArrives = false;
        };

        place.current = () => {
            const element = elementOf(besideId);
            if (!element) return;
            clearHead();
            const jump = openingScroll() - scrollNow();
            element.style.top = `${-jump}px`;
            if (jump < 0 && shell && !headRef && scrollNow() + jump === 0) {
                if (-jump < trackTop()) drop = -jump;
                else headerArrives = true;
            }
            if (jump > 0 && shell) {
                const bar = headRef?.current?.getBoundingClientRect();
                if (bar) {
                    climb = Math.max(0, Math.min(jump, bar.top - safeTop()));
                    besideClip = bar.top - track.getBoundingClientRect().top + jump;
                } else {
                    headerLeaves = true;
                }
            }
            show(offset);
        };

        /** A list that still glides after a flick would go on gliding in the page that replaces it. */
        const holdAt = (top: number) => {
            scrollTo(top);
            let isHeld = true;
            const inputs = ['touchstart', 'wheel', 'keydown', 'pointerdown'];
            const back = () => { if (Math.abs(scrollNow() - top) > 1) scrollTo(top); };
            const letGo = () => {
                if (!isHeld) return;
                isHeld = false;
                target.removeEventListener('scroll', back);
                inputs.forEach((name) => window.removeEventListener(name, letGo, true));
            };
            const target = scroller ?? window;
            target.addEventListener('scroll', back);
            inputs.forEach((name) => window.addEventListener(name, letGo, true));
            window.setTimeout(letGo, GLIDE_MS);
        };

        openAtTop.current = () => {
            if (ownScroll || inPlace) return;
            const { active: id } = latest.current;
            // Under a bar only the pages change; a whole page shows its header again.
            // A list behind another tab also holds the mark, but takes no space.
            const hasMark = Boolean(elementOf(id)?.querySelector('[data-opens-here]')?.getBoundingClientRect().height);
            holdAt(headRef || hasMark ? openingScroll(id) : 0);
        };

        const rest = () => {
            pageElements.current.forEach(clear);
            clearHead();
            if (inPlace) {
                track.style.transition = '';
                track.style.height = '';
            }
            besideId = null;
            offset = 0;
            document.documentElement.removeAttribute('data-swiping');
            track.removeAttribute('data-gliding');
        };
        const finishNow = () => {
            window.clearTimeout(finishTimer);
            const run = finish;
            finish = null;
            run?.();
        };

        stop.current = () => {
            window.clearTimeout(finishTimer);
            finish = null;
            drag = null;
            if (besideId !== null) setBeside(null);
            rest();
        };

        /** Ends a move: the target becomes the open page, or everything goes back to rest. */
        const complete = (target: Id | null) => {
            leaving = null;
            const scroll = openingScroll();
            // Hiding a page takes it off the list, so what the move left on it goes by this copy.
            const moved = [...pageElements.current.values()];
            flushSync(() => {
                setBeside(null);
                if (target !== null) latest.current.onChange(target);
            });
            rest();
            moved.forEach(clear);
            // The scroll moves in the same frame, so the new page does not jump.
            if (target !== null && !ownScroll && !inPlace) scrollTo(scroll);
        };

        /** Two quick flicks are two pages, also when the second one came while the first page was arriving. */
        const glideOn = (speed: number, onward: number) => {
            const step = besideStep;
            const next = neighbour(step);
            if (next === null) return;
            besideId = next;
            besideStep = step;
            document.documentElement.setAttribute('data-swiping', '');
            flushSync(() => setBeside(next));
            // The browser has to know where both pages start before it can move them.
            track.getBoundingClientRect();
            settle(true, speed, onward);
        };

        const settle = (commit: boolean, speed = 0, onward = 0) => {
            const target = commit ? besideId : null;
            // A page caught on its way in and pulled back out: its tab no longer lights up.
            if (target === null && leaving !== null) latest.current.onSettle?.(latest.current.active);
            const width = track.clientWidth + latest.current.gap;
            const goal = target === null ? 0 : -besideStep * width;
            const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const part = Math.min(1, Math.abs(goal - offset) / width);
            const ms = still || goal === offset ? 0 : onward > 0 ? PASSING_MS : Math.round(MIN_SETTLE_MS + (MAX_SETTLE_MS - MIN_SETTLE_MS) * part);
            const distance = goal - offset;
            const slope = distance === 0 ? MIN_START_SLOPE : (speed * ms) / distance;
            curve = `cubic-bezier(0.25, ${(0.25 * Math.max(MIN_START_SLOPE, Math.min(MAX_START_SLOPE, slope))).toFixed(3)}, 0.35, 1)`;
            show(goal, ms);
            track.setAttribute('data-gliding', '');
            leaving = target === null ? null : besideStep;
            waiting = onward;

            finish = () => {
                complete(target);
                if (onward > 0) glideOn(speed, onward - 1);
            };
            if (ms === 0) {
                finishNow();
                return;
            }
            finishTimer = window.setTimeout(finishNow, ms + 20);
            if (target !== null) {
                // After the first frame of the move, so drawing the menu cannot hold it up.
                requestAnimationFrame(() => window.setTimeout(() => {
                    if (finish) latest.current.onSettle?.(target);
                }));
            }
        };

        /** A finger on a page that is still moving holds it where it is. */
        const hold = (): CaughtMove | null => {
            const page = elementOf(latest.current.active);
            if (!finish || !page) return null;
            const { m41: x } = new DOMMatrixReadOnly(getComputedStyle(page).transform);
            window.clearTimeout(finishTimer);
            finish = null;
            show(x);
            return { x, step: leaving, onward: waiting };
        };
        /** The finger let go without a swipe: the caught page goes on to where it was going. */
        const goOn = (caught: CaughtMove | null) => {
            if (caught) settle(caught.step !== null);
        };

        /** The finger has pulled the next page all the way in and goes on: from here the drag belongs to that page. */
        const passPage = () => {
            const going = drag;
            const target = besideId;
            if (!going || target === null) return;
            const distance = besideStep * (track.clientWidth + latest.current.gap);
            complete(target);
            // Opening a page ends the move before it, but this finger is still down.
            drag = { ...going, caught: { x: (going.caught?.x ?? 0) + distance, step: null, onward: 0 } };
            document.documentElement.setAttribute('data-swiping', '');
        };

        const handleStart = (event: TouchEvent) => {
            if (drag && drag.originX !== null) {
                // A second finger ends the drag.
                drag = null;
                settle(false);
                return;
            }
            const caught = drag?.caught ?? hold();
            const touch = event.touches[0];
            const usable = event.touches.length === 1
                && (window.visualViewport?.scale ?? 1) <= 1.01
                && touch.clientX > SCREEN_EDGE
                && touch.clientX < window.innerWidth - SCREEN_EDGE
                // A finger on a whole page that is still moving means that page, not the tabs inside it.
                && !track.parentElement?.closest('[data-gliding]')
                && !ownsSideways(event.target, area);
            drag = usable
                ? { startX: touch.clientX, startY: touch.clientY, originX: null, caught, dx: 0, width: track.clientWidth, samples: [] }
                : null;
            if (!drag) goOn(caught);
        };

        const handleMove = (event: TouchEvent) => {
            if (!drag) return;
            const touch = event.touches[0];
            if (drag.originX === null) {
                const dx = touch.clientX - drag.startX;
                const dy = touch.clientY - drag.startY;
                if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
                const step = dx < 0 ? 1 : -1;
                const goesOn = (!inPlace || passOn || latest.current.pages.length < 2)
                    && Boolean(track.parentElement?.closest('[data-swipe-pager]'));
                // A move the browser already scrolls with cannot be cancelled any more.
                if (Math.abs(dx) <= Math.abs(dy) * DIRECTION_RATIO || !event.cancelable
                    || takenDrags.has(event) || (goesOn && neighbour(step) === null)) {
                    const { caught } = drag;
                    drag = null;
                    goOn(caught);
                    return;
                }
                drag.originX = touch.clientX;
                document.documentElement.setAttribute('data-swiping', '');
            }
            event.preventDefault();
            takenDrags.add(event);

            drag.samples = [...drag.samples.filter(({ at }) => event.timeStamp - at <= SPEED_WINDOW_MS), { x: touch.clientX, at: event.timeStamp }];
            const width = drag.width + latest.current.gap;
            let dx = (drag.caught?.x ?? 0) + touch.clientX - drag.originX;
            if (drag.caught && besideId !== null && -dx * besideStep >= width) {
                passPage();
                dx = drag.caught.x + touch.clientX - drag.originX;
            }
            if (dx !== 0) {
                const step = dx < 0 ? 1 : -1;
                const next = neighbour(step);
                if (next !== besideId) {
                    clear(elementOf(besideId));
                    clearHead();
                    besideId = next;
                    besideStep = step;
                    setBeside(next);
                }
            }
            drag.dx = dx;
            show(besideId === null ? dx * EDGE_RESISTANCE : Math.max(-drag.width, Math.min(drag.width, dx)));
        };

        const handleEnd = (event: TouchEvent) => {
            const done = drag;
            drag = null;
            if (!done) return;
            if (done.originX === null) {
                goOn(done.caught);
                return;
            }
            const samples = done.samples.filter(({ at }) => event.timeStamp - at <= SPEED_WINDOW_MS);
            const first = samples[0];
            const last = samples[samples.length - 1];
            const speed = first && last.at > first.at ? (last.x - first.x) / (last.at - first.at) : 0;
            const forward = -besideStep;
            const flick = speed * forward > FLICK_SPEED;
            const back = speed * forward < -FLICK_SPEED;
            settle(besideId !== null && !back && (flick || Math.abs(done.dx) > done.width * COMMIT_PART), speed, flick && done.caught?.step === besideStep ? done.caught.onward + 1 : 0);
        };
        const handleCancel = () => {
            const stopped = drag;
            drag = null;
            if (stopped?.originX != null) settle(false);
            else goOn(stopped?.caught ?? null);
        };

        area.addEventListener('touchstart', handleStart, { passive: true });
        area.addEventListener('touchmove', handleMove, { passive: false });
        area.addEventListener('touchend', handleEnd, { passive: true });
        area.addEventListener('touchcancel', handleCancel, { passive: true });
        return () => {
            area.removeEventListener('touchstart', handleStart);
            area.removeEventListener('touchmove', handleMove);
            area.removeEventListener('touchend', handleEnd);
            area.removeEventListener('touchcancel', handleCancel);
            window.clearTimeout(finishTimer);
            rest();
            setBeside(null);
            place.current = () => undefined;
            stop.current = () => undefined;
            openAtTop.current = () => undefined;
        };
    }, [areaRef, headRef, inPlace, ownScroll, passOn]);

    return (
        <div ref={trackRef} data-swipe-pager className={`relative ${ownScroll ? 'h-full' : inPlace ? 'section-pager' : 'flex-1'}`}>
            {pages.map(({ id, content }) => {
                const isActive = id === active;
                const isBeside = !isActive && id === beside;
                if (!isActive && !isBeside && !(prepare && prepared) && !opened.includes(id)) return null;
                return (
                    <Activity key={id} mode={isActive || isBeside ? 'visible' : 'hidden'}>
                        <div
                            ref={(element) => {
                                if (element) pageElements.current.set(id, element);
                                else pageElements.current.delete(id);
                            }}
                            className={`swipe-page ${isBeside ? 'is-beside' : ''} ${ownScroll ? 'has-own-scroll' : ''} ${pageClassName}`}
                            aria-hidden={isBeside || undefined}
                        >
                            {content}
                        </div>
                    </Activity>
                );
            })}
        </div>
    );
};

export default SwipePager;
