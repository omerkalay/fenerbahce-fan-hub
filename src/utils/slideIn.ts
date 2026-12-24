/** A short sideways move after a swipe, in the direction the page came from. */
export const slideIn = (element: HTMLElement | null, step: 1 | -1): void => {
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.animate?.(
        [{ opacity: 0.3, transform: `translateX(${step * 28}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 200, easing: 'ease-out' },
    );
};
