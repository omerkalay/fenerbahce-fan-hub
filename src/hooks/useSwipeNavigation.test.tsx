// @vitest-environment happy-dom
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSwipeNavigation } from './useSwipeNavigation';

const onSwipe = vi.fn();
const Page = () => {
    const ref = useRef<HTMLDivElement>(null);
    useSwipeNavigation(ref, onSwipe);
    return <div ref={ref}><p>Sayfa</p><div data-no-swipe><p>Saha</p></div></div>;
};

const swipe = (text: string, from: [number, number], to: [number, number]) => {
    const target = screen.getByText(text);
    fireEvent.touchStart(target, { touches: [{ clientX: from[0], clientY: from[1] }] });
    fireEvent.touchEnd(target, { changedTouches: [{ clientX: to[0], clientY: to[1] }] });
};

describe('useSwipeNavigation', () => {
    beforeEach(() => {
        onSwipe.mockClear();
        render(<Page />);
    });

    it('goes forward on a left swipe and back on a right swipe', () => {
        swipe('Sayfa', [300, 200], [180, 210]);
        swipe('Sayfa', [100, 200], [220, 190]);
        expect(onSwipe.mock.calls).toEqual([[1], [-1]]);
    });

    it('ignores scrolling, short moves, the screen edge and areas that opt out', () => {
        swipe('Sayfa', [300, 200], [200, 300]);
        swipe('Sayfa', [300, 200], [260, 200]);
        swipe('Sayfa', [5, 200], [200, 200]);
        swipe('Saha', [300, 200], [150, 200]);
        expect(onSwipe).not.toHaveBeenCalled();
    });
});
