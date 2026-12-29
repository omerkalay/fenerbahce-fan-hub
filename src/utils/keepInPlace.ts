import { flushSync } from 'react-dom';

/** What moves when the element is scrolled: the window it is in, or the page. */
const findScroller = (element: HTMLElement): Element => {
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
    }
    return document.scrollingElement ?? document.documentElement;
};

const scrollInstantly = (scroller: Element, top: number) => scroller.scrollTo?.({ top, behavior: 'instant' });

const topOf = (element: HTMLElement) => element.getBoundingClientRect().top;

/** Draws a change below or above the element without moving the screen. */
export const changeWithoutScroll = (element: HTMLElement, change: () => void) => {
    const scroller = findScroller(element);
    const before = scroller.scrollTop;
    flushSync(change);
    scrollInstantly(scroller, before);
};

/** Draws a change and keeps the element at the same height on the screen, or puts it at `top`. */
export const changeInPlace = (element: HTMLElement, change: () => void, top = topOf(element)) => {
    const scroller = findScroller(element);
    flushSync(change);
    scrollInstantly(scroller, scroller.scrollTop + topOf(element) - top);
};
