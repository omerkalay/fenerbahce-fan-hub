// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { LeagueMatch, LiveLeagueMatch } from '../types';

const fetchLeagueFixtures = vi.fn();
vi.mock('../services/api', () => ({ BACKEND_URL: '', fetchLeagueFixtures }));
const { default: HomeWeekMatches } = await import('./HomeWeekMatches');

let comeNear: () => void = () => {};
beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) { comeNear = () => callback([{ isIntersecting: true }]); }
        observe() {}
        disconnect() {}
    });
    fetchLeagueFixtures.mockReset();
});

const match = (order: number, extra: Partial<LeagueMatch> = {}): LeagueMatch => ({
    id: String(order), date: `2027-01-15T1${order}:00Z`, timeValid: true, completed: false, postponed: false,
    home: { id: `h${order}`, name: `Home ${order}`, shortName: `Home ${order}` },
    away: { id: `a${order}`, name: `Away ${order}`, shortName: `Away ${order}` },
    homeGoals: null, awayGoals: null, ...extra
});
const done = { completed: true, homeGoals: 1, awayGoals: 0 };

it('reads the matches only near the screen, then shows the next three and opens the week', async () => {
    fetchLeagueFixtures.mockResolvedValue([match(1, done), match(2), match(3), match(4), match(5)]);
    const onOpen = vi.fn();
    render(<HomeWeekMatches seasonStartYear={2026} today={[]} onOpen={onOpen} />);
    expect(fetchLeagueFixtures).not.toHaveBeenCalled();
    act(() => comeNear());
    expect(await screen.findByText('1. hafta, 15 Ocak')).toBeTruthy();
    expect(screen.getAllByText(/^Home/).map((item) => item.textContent)).toEqual(['Home 2', 'Home 3', 'Home 4']);
    fireEvent.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledOnce();
});

it('keeps a running match with its score and moves on after the whistle', async () => {
    fetchLeagueFixtures.mockResolvedValue([1, 2, 3, 4].map((order) => match(order)));
    const live: LiveLeagueMatch = { ...match(1), state: 'live', clock: "12'", homeGoals: 2, awayGoals: 0, homeLogo: null, awayLogo: null };
    const { rerender } = render(<HomeWeekMatches seasonStartYear={2026} today={[live]} onOpen={vi.fn()} />);
    act(() => comeNear());
    expect(await screen.findByText('2 - 0')).toBeTruthy();
    expect(screen.getByText("12'")).toBeTruthy();
    rerender(<HomeWeekMatches seasonStartYear={2026} today={[{ ...live, completed: true, state: 'finished', clock: null }]} onOpen={vi.fn()} />);
    expect(screen.queryByText('Home 1')).toBeNull();
    expect(screen.getByText('Home 4')).toBeTruthy();
});
