import { isGoingBack } from './backStack';

const EXIT_MS = 220;
/** An iPhone slides the page away itself during its back swipe. */
export const isAppleTouch = () => window.CSS?.supports?.('-webkit-touch-callout', 'none') ?? false;

/**
 * Lets a window that has just closed slide away. React removes it at once, so a still copy
 * makes the last move; whatever closed the window does not have to wait for it.
 */
export const slideAway = (backdrop: HTMLElement): void => {
    const sheet = backdrop.querySelector<HTMLElement>('.modal-viewport > :first-child');
    if (!sheet || typeof backdrop.animate !== 'function' || sheet.dataset.pulledAway !== undefined
        || window.matchMedia('(prefers-reduced-motion: reduce)').matches
        || backdrop.querySelector('iframe, video')
        || (isGoingBack() && isAppleTouch())) return;

    const copy = backdrop.cloneNode(true) as HTMLElement;
    const scrolled = Array.from(backdrop.querySelectorAll('*'), (element, index) => ({ index, top: element.scrollTop, left: element.scrollLeft }))
        .filter(({ top, left }) => top > 0 || left > 0);

    queueMicrotask(() => {
        // Still there: only its effects ran again, the window did not close.
        if (backdrop.isConnected) return;
        copy.inert = true;
        copy.setAttribute('aria-hidden', 'true');
        copy.dataset.leaving = '';
        document.body.append(copy);
        const elements = copy.querySelectorAll('*');
        scrolled.forEach(({ index, top, left }) => elements[index].scrollTo({ top, left, behavior: 'instant' }));

        const isPhone = window.matchMedia('(max-width: 639px)').matches;
        const timing = { duration: EXIT_MS, easing: 'cubic-bezier(0.4, 0, 0.9, 0.6)', fill: 'forwards' } as const;
        if (isPhone) copy.querySelector('.modal-viewport > :first-child')?.animate([{}, { transform: 'translateY(110%)' }], timing);
        const fade = copy.animate(isPhone ? [{}, { backgroundColor: 'transparent' }] : [{}, { opacity: 0 }], timing);
        const remove = () => copy.remove();
        fade.finished.then(remove, remove);
    });
};
