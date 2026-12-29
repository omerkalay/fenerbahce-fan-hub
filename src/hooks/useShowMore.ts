import { useCallback, useRef, useState, type MouseEvent } from 'react';
import { changeInPlace, changeWithoutScroll } from '../utils/keepInPlace';

export interface ShowMore {
    expanded: boolean;
    onToggle: (event: MouseEvent<HTMLElement>) => void;
}

/**
 * A shortened list. Opening it leaves the screen still, closing it brings the screen back to
 * where it was opened. Tabs of one section share a single one.
 */
export const useShowMore = (): ShowMore => {
    const [expanded, setExpanded] = useState(false);
    const openedAt = useRef<number | undefined>(undefined);

    const onToggle = useCallback(({ currentTarget: button }: MouseEvent<HTMLElement>) => {
        if (expanded) {
            changeInPlace(button, () => setExpanded(false), openedAt.current);
        } else {
            openedAt.current = button.getBoundingClientRect().top;
            changeWithoutScroll(button, () => setExpanded(true));
        }
    }, [expanded]);

    return { expanded, onToggle };
};
