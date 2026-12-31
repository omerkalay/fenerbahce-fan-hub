import { useEffect, useRef, type KeyboardEvent } from 'react';

/**
 * Keyboard use of a bottom sheet: it takes the focus while open and gives it
 * back afterwards, Tab stays inside and Escape closes. Spread the handler on
 * the element that gets the ref.
 */
export const useSheetFocus = (onClose: () => void) => {
    const sheetRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        sheetRef.current?.focus({ preventScroll: true });
        return () => {
            previouslyFocused?.focus({ preventScroll: true });
        };
    }, []);

    const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        // Dialogs underneath listen for Escape and trap Tab on the document.
        event.stopPropagation();
        if (event.key === 'Escape') onClose();
        if (event.key !== 'Tab') return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, input'));
        const edge = event.shiftKey ? controls[0] : controls[controls.length - 1];
        if (document.activeElement !== edge && document.activeElement !== event.currentTarget) return;
        event.preventDefault();
        (event.shiftKey ? controls[controls.length - 1] : controls[0]).focus();
    };

    return { sheetRef, handleKeyDown };
};
