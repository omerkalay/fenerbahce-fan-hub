// @vitest-environment happy-dom
import { useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SectionTabs from './SectionTabs';
import SwipePager from './SwipePager';

const TABS = [{ id: 'own', label: 'Fenerbahçe' }, { id: 'league', label: 'Süper Lig' }];

const Section = ({ passOn }: { passOn?: boolean }) => {
    const areaRef = useRef<HTMLElement>(null);
    const [tab, setTab] = useState('own');
    return (
        <section ref={areaRef}>
            <h3>Gol Krallığı</h3>
            <SectionTabs tabs={TABS} value={tab} onChange={setTab} renderTab={(id) => <p>{id} listesi</p>} areaRef={areaRef} passOn={passOn} />
        </section>
    );
};

const Pages = ({ passOn }: { passOn?: boolean }) => {
    const [active, setActive] = useState('İstatistikler');
    return (
        <>
            <output>{active}</output>
            <SwipePager
                pages={[{ id: 'İstatistikler', content: <Section passOn={passOn} /> }, { id: 'Tahmin', content: <p>Tahmin</p> }]}
                active={active}
                onChange={setActive}
            />
        </>
    );
};

const swipeLeft = () => {
    const target = screen.getByText('Gol Krallığı');
    const at = (x: number) => [{ clientX: x, clientY: 300 }];
    fireEvent.touchStart(target, { touches: at(330) });
    [280, 200, 120, 60].forEach((x) => fireEvent.touchMove(target, { touches: at(x), cancelable: true }));
    fireEvent.touchEnd(target, { changedTouches: at(60) });
    act(() => { vi.advanceTimersByTime(400); });
};
const openTab = () => screen.getAllByRole('button').find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent;

describe('SectionTabs', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(390);
        vi.stubGlobal('innerWidth', 390);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('moves only its own tabs, also past the last one', () => {
        render(<Pages />);
        swipeLeft();
        expect(openTab()).toBe('Süper Lig');
        expect(screen.getByText('league listesi')).toBeVisible();
        swipeLeft();
        expect(openTab()).toBe('Süper Lig');
        expect(screen.getByRole('status').textContent).toBe('İstatistikler');
    });

    it('hands the swipe on past the last tab when it fills the page', () => {
        render(<Pages passOn />);
        swipeLeft();
        expect(screen.getByRole('status').textContent).toBe('İstatistikler');
        swipeLeft();
        expect(screen.getByRole('status').textContent).toBe('Tahmin');
    });

    it('changes with a tap', () => {
        render(<Pages />);
        fireEvent.click(screen.getByRole('button', { name: 'Süper Lig' }));
        expect(screen.getByText('league listesi')).toBeVisible();
        expect(screen.getByText('own listesi')).not.toBeVisible();
    });
});
