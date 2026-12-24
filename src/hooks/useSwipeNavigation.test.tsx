// @vitest-environment happy-dom
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSwipeNavigation } from './useSwipeNavigation';

const onSwipe = vi.fn(() => true);
const onInnerSwipe = vi.fn((step: number) => step === 1);
const InnerTabs = () => {
    const ref = useRef<HTMLDivElement>(null);
    useSwipeNavigation(ref, onInnerSwipe);
    return <div ref={ref}><p>İç sekme</p></div>;
};
const Page = () => {
    const ref = useRef<HTMLDivElement>(null);
    useSwipeNavigation(ref, onSwipe);
    return <div ref={ref}><p>Sayfa</p><input aria-label="Arama" /><InnerTabs /></div>;
};

const swipe = (target: HTMLElement, from: [number, number], to: [number, number]) => {
    fireEvent.touchStart(target, { touches: [{ clientX: from[0], clientY: from[1] }] });
    fireEvent.touchEnd(target, { changedTouches: [{ clientX: to[0], clientY: to[1] }] });
};

describe('useSwipeNavigation', () => {
    beforeEach(() => {
        onSwipe.mockClear();
        onInnerSwipe.mockClear();
        render(<Page />);
    });

    it('goes forward on a left swipe and back on a right swipe', () => {
        swipe(screen.getByText('Sayfa'), [300, 200], [180, 210]);
        swipe(screen.getByText('Sayfa'), [100, 200], [220, 190]);
        expect(onSwipe.mock.calls).toEqual([[1], [-1]]);
    });

    it('ignores scrolling, short moves, the screen edge and text fields', () => {
        const page = screen.getByText('Sayfa');
        swipe(page, [300, 200], [200, 300]);
        swipe(page, [300, 200], [260, 200]);
        swipe(page, [5, 200], [200, 200]);
        swipe(screen.getByLabelText('Arama'), [300, 200], [150, 200]);
        expect(onSwipe).not.toHaveBeenCalled();
    });

    it('moves the inner tabs first and the page only when they have nothing on that side', () => {
        const inner = screen.getByText('İç sekme');
        swipe(inner, [300, 200], [150, 200]);
        expect(onSwipe).not.toHaveBeenCalled();
        swipe(inner, [150, 200], [300, 200]);
        expect(onInnerSwipe.mock.calls).toEqual([[1], [-1]]);
        expect(onSwipe.mock.calls).toEqual([[-1]]);
    });
});
