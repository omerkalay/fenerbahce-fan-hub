/** Phones use the screen edges for their own back gesture. */
export const SCREEN_EDGE = 24;

/** Areas that use sideways movement themselves keep it. */
export const ownsSideways = (target: EventTarget | null, root: HTMLElement): boolean => {
    let element = target instanceof Element ? target : null;
    while (element && element !== root) {
        if (element.matches('input, textarea, select')) return true;
        if (element.scrollWidth > element.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(element).overflowX)) return true;
        element = element.parentElement;
    }
    return false;
};
