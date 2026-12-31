// @vitest-environment happy-dom
import { useEffect, useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SwipePager from './SwipePager';

const live = vi.fn();
const rest = vi.fn();
const Page = ({ name }: { name: string }) => {
    useEffect(() => {
        live(name);
        return () => rest(name);
    }, [name]);
    return <p>{name}</p>;
};

const InnerTabs = () => {
    const areaRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState('Kalan');
    return (
        <div ref={areaRef}>
            <h2>Fikstür</h2>
            <SwipePager
                pages={['Kalan', 'Biten'].map((id) => ({ id, content: <Page name={id} /> }))}
                active={active}
                onChange={setActive}
                areaRef={areaRef}
            />
        </div>
    );
};

const Pages = () => {
    const [active, setActive] = useState('Pano');
    return (
        <>
            <output>{active}</output>
            <button onClick={() => setActive('Pano')}>Menü: Pano</button>
            <SwipePager
                pages={[
                    { id: 'Pano', content: <><p>Pano</p><input aria-label="Arama" /></> },
                    { id: 'Fikstür', content: <InnerTabs /> },
                    { id: 'Kadro', content: <Page name="Kadro" /> },
                ]}
                active={active}
                onChange={setActive}
            />
        </>
    );
};

let clock = 1_000;
let caughtAt: number | null = null;
const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', target: HTMLElement, x: number, y: number, ms = 16) => {
    clock += ms;
    const touch = [{ clientX: x, clientY: y }];
    const event = type === 'touchEnd' ? { changedTouches: touch } : { touches: touch, cancelable: true };
    vi.spyOn(Event.prototype, 'timeStamp', 'get').mockReturnValue(clock);
    fireEvent[type](target, event);
};
const drag = (target: HTMLElement, from: number, to: number, { y = 0, hold = 0 } = {}) => {
    send('touchStart', target, from, 300);
    for (let part = 1; part <= 5; part += 1) send('touchMove', target, from + ((to - from) * part) / 5, 300 + (y * part) / 5);
    if (hold > 0) send('touchMove', target, to, 300 + y, hold);
};
const swipe = (target: HTMLElement, from: number, to: number, options = {}) => {
    drag(target, from, to, options);
    send('touchEnd', target, to, 300);
    act(() => { vi.advanceTimersByTime(400); });
};
const flick = (target: HTMLElement, from: number, to: number) => {
    drag(target, from, to);
    send('touchEnd', target, to, 300);
};
const openPage = () => screen.getByRole('status').textContent;

describe('SwipePager', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(390);
        vi.stubGlobal('innerWidth', 390);
        // Where the page is while the browser moves it: at the spot the last drag or release gave it.
        vi.stubGlobal('DOMMatrixReadOnly', class {
            m41: number;
            constructor(transform: string) { this.m41 = caughtAt ?? (parseFloat(transform.split('(')[1]) || 0); }
        });
        caughtAt = null;
        live.mockClear();
        rest.mockClear();
        render(<Pages />);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('moves both pages with the finger and changes the page only when it lets go', () => {
        const page = screen.getByText('Pano', { selector: 'p' });
        drag(page, 330, 230);
        expect(page.closest<HTMLElement>('.swipe-page')?.style.transform).toBe('translate3d(-80px, 0, 0)');
        expect(screen.getByText('Fikstür').closest<HTMLElement>('.swipe-page')?.style.transform).toBe('translate3d(310px, 0, 0)');
        expect(openPage()).toBe('Pano');

        send('touchEnd', page, 230, 300);
        act(() => { vi.advanceTimersByTime(400); });
        expect(openPage()).toBe('Fikstür');
    });

    it('settles back after a short slow pull, a slanted scroll, a text field and the screen edge', () => {
        const page = screen.getByText('Pano', { selector: 'p' });
        swipe(page, 330, 250, { hold: 300 });
        swipe(page, 330, 230, { y: 100 });
        swipe(screen.getByLabelText('Arama'), 330, 100);
        swipe(page, 385, 100);
        expect(openPage()).toBe('Pano');
        expect(page.closest<HTMLElement>('.swipe-page')?.style.transform).toBe('');
        expect(screen.getByText('Fikstür').closest<HTMLElement>('.swipe-page')?.style.transform).toBe('');
    });

    it('moves the inner tabs first, also from their heading, and then the page', () => {
        swipe(screen.getByText('Pano', { selector: 'p' }), 330, 130);
        swipe(screen.getByText('Fikstür', { selector: 'h2' }), 330, 130);
        expect(openPage()).toBe('Fikstür');
        expect(rest).toHaveBeenCalledWith('Kalan');

        swipe(screen.getByText('Biten'), 330, 130);
        expect(openPage()).toBe('Kadro');
    });

    it('prepares the other pages without starting their work', () => {
        act(() => { vi.advanceTimersByTime(3_000); });
        expect(screen.getByText('Kadro')).toBeInTheDocument();
        expect(live).not.toHaveBeenCalled();
    });

    it('lets the menu win over a page that is still arriving', () => {
        swipe(screen.getByText('Pano', { selector: 'p' }), 330, 130);
        drag(screen.getByText('Fikstür', { selector: 'h2' }), 100, 300);
        send('touchEnd', screen.getByText('Fikstür', { selector: 'h2' }), 300, 300);
        fireEvent.click(screen.getByText('Menü: Pano'));
        act(() => { vi.advanceTimersByTime(400); });
        expect(openPage()).toBe('Pano');
    });

    it('counts every quick flick, also when it catches a page that is still arriving', () => {
        const page = screen.getByText('Pano', { selector: 'p' });
        flick(page, 330, 130);
        caughtAt = -250;
        flick(page, 330, 130);
        act(() => { vi.advanceTimersByTime(1_000); });
        expect(openPage()).toBe('Kadro');
    });

    it('lets a caught page go on after a tap, and back when it is pulled back', () => {
        const page = screen.getByText('Pano', { selector: 'p' });
        flick(page, 330, 130);
        caughtAt = -250;
        send('touchStart', page, 200, 300);
        act(() => { vi.advanceTimersByTime(1_000); });
        expect(openPage()).toBe('Pano');
        send('touchEnd', page, 200, 300);
        act(() => { vi.advanceTimersByTime(400); });
        expect(openPage()).toBe('Fikstür');

        const heading = screen.getByText('Fikstür', { selector: 'h2' });
        flick(heading, 100, 300);
        caughtAt = 250;
        flick(heading, 330, 60);
        act(() => { vi.advanceTimersByTime(400); });
        expect(openPage()).toBe('Fikstür');
    });

    it('leaves nothing moved when the menu closes the page in the middle of an inner swipe', () => {
        swipe(screen.getByText('Pano', { selector: 'p' }), 330, 130);
        const pages = ['Kalan', 'Biten'];
        flick(screen.getByText('Fikstür', { selector: 'h2' }), 330, 130);
        fireEvent.click(screen.getByText('Menü: Pano'));
        act(() => { vi.advanceTimersByTime(400); });
        pages.forEach((name) => {
            const page = screen.getByText(name).closest<HTMLElement>('.swipe-page');
            expect(page?.style.transform).toBe('');
            expect(page?.style.top).toBe('');
        });
    });

    it('goes on with the finger when what it touched is replaced meanwhile', () => {
        const row = screen.getByText('Pano', { selector: 'p' });
        const page = row.closest<HTMLElement>('.swipe-page');
        drag(row, 330, 130);
        row.replaceWith(row.cloneNode(true));
        send('touchEnd', row, 130, 300);
        act(() => { vi.advanceTimersByTime(400); });
        expect(openPage()).toBe('Fikstür');
        expect(page?.style.transform).toBe('');
    });

    it('keeps the next page at the top while the iPhone still bounces there', () => {
        vi.stubGlobal('scrollY', -40);
        drag(screen.getByText('Pano', { selector: 'p' }), 330, 230);
        expect(screen.getByText('Fikstür').closest<HTMLElement>('.swipe-page')?.style.top).toMatch(/^-?0px$/);
    });
});
