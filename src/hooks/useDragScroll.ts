import { useEffect, type RefObject } from 'react';

/** A press that moves less than this is still a click. */
const DRAG_START = 5;

/**
 * Lets a mouse pull a sideways list along, the way a finger already does. The
 * click that ends such a pull does not open what lies under it.
 */
export const useDragScroll = (ref: RefObject<HTMLElement | null>, enabled = true): void => {
    useEffect(() => {
        const root = ref.current;
        if (!root || !enabled) return;
        let start: { x: number; left: number } | null = null;
        let dragging = false;

        const handleMove = (event: PointerEvent) => {
            if (!start) return;
            const distance = event.clientX - start.x;
            if (!dragging && Math.abs(distance) < DRAG_START) return;
            dragging = true;
            root.classList.add('is-dragging');
            root.scrollLeft = start.left - distance;
        };
        const stop = () => {
            start = null;
            root.classList.remove('is-dragging');
            window.removeEventListener('pointermove', handleMove);
            window.removeEventListener('pointerup', stop);
            window.removeEventListener('pointercancel', stop);
            // The click follows at once, before this runs.
            window.setTimeout(() => { dragging = false; });
        };
        const handleDown = (event: PointerEvent) => {
            if (event.pointerType !== 'mouse' || event.button !== 0 || root.scrollWidth <= root.clientWidth) return;
            start = { x: event.clientX, left: root.scrollLeft };
            window.addEventListener('pointermove', handleMove);
            window.addEventListener('pointerup', stop);
            window.addEventListener('pointercancel', stop);
        };
        const handleClick = (event: MouseEvent) => {
            if (!dragging) return;
            event.preventDefault();
            event.stopPropagation();
        };
        // Otherwise the browser picks up the picture itself.
        const handleDragStart = (event: DragEvent) => event.preventDefault();

        root.addEventListener('pointerdown', handleDown);
        root.addEventListener('click', handleClick, true);
        root.addEventListener('dragstart', handleDragStart);
        return () => {
            stop();
            root.removeEventListener('pointerdown', handleDown);
            root.removeEventListener('click', handleClick, true);
            root.removeEventListener('dragstart', handleDragStart);
        };
    }, [enabled, ref]);
};
