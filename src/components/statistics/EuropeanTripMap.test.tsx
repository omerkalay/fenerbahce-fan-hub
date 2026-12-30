// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EUROPE_MAP, toMapPoint } from '../../utils/europeMap';

const match = (id: string, own: number, other: number) => ({
    id, date: '2026-11-25T17:45Z', league: 'uefa.champions', opponentId: id, opponentName: `Club ${id}`, isHome: false, fenerbahceScore: own, opponentScore: other
});
let trips: unknown = null;
vi.mock('../../hooks/useEuropeanTrips', () => ({ useEuropeanTrips: () => trips }));
vi.mock('../../services/api', () => ({ BACKEND_URL: '' }));
const { default: EuropeanTripMap } = await import('./EuropeanTripMap');

it('opens on the last trip and picks the city closest to the tap', () => {
    const { container, rerender } = render(<EuropeanTripMap />);
    expect(container.innerHTML).toBe('');

    trips = { sinceYear: 2016, updatedAt: 1, cities: [
        { name: 'Londra', lat: 51.51, lon: -0.13, matches: [match('1', 1, 0)] },
        { name: 'Prag', lat: 50.08, lon: 14.44, matches: [match('2', 0, 2), match('3', 1, 1)] }
    ] };
    rerender(<EuropeanTripMap />);
    expect(screen.getByRole('heading', { name: 'Londra' })).toBeTruthy();
    expect(screen.getByText('2016’dan beri 2 şehirde 3 maç')).toBeTruthy();
    expect(screen.getByText('Kazandığımız 1 şehir')).toBeTruthy();

    const map = screen.getByRole('img', { name: /kazandık/ });
    map.getBoundingClientRect = () => ({ left: 0, top: 0, ...EUROPE_MAP }) as DOMRect;
    const { x, y } = toMapPoint({ lat: 50.08, lon: 14.44 });
    fireEvent.click(map, { clientX: x + 5, clientY: y - 5 });
    expect(screen.getByRole('heading', { name: 'Prag' })).toBeTruthy();
    expect(screen.getByText('2 - 0')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Önceki şehir'));
    expect(screen.getByRole('heading', { name: 'Londra' })).toBeTruthy();
});

it('keeps places outside the frame inside the map', () => {
    const { x, y } = toMapPoint({ lat: 27, lon: 77 });
    expect(x).toBeLessThan(EUROPE_MAP.width);
    expect(y).toBeLessThan(EUROPE_MAP.height);
});
