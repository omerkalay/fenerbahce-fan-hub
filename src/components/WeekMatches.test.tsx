// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { LeagueMatch, LiveLeagueMatch } from '../types';

const fetchLeagueFixtures = vi.fn();
let today: LiveLeagueMatch[] = [];
vi.mock('../services/api', () => ({ BACKEND_URL: '', fetchLeagueFixtures }));
vi.mock('../hooks/useLiveTable', () => ({ useTodaysMatches: () => today }));
const { default: WeekMatches } = await import('./WeekMatches');

const team = (id: string, name: string) => ({ id, name, shortName: name });
const FENER = team('436', 'Fenerbahce');
const KONYA = team('2', 'Konyaspor');
const match = (id: string, date: string, extra: Partial<LeagueMatch> = {}): LeagueMatch => ({
    id, date, timeValid: true, completed: false, postponed: false, home: FENER, away: KONYA, homeGoals: null, awayGoals: null, ...extra
});

describe('WeekMatches', () => {
    beforeEach(() => { today = []; fetchLeagueFixtures.mockReset(); });

    it('opens with the coming week and goes back to the results', async () => {
        fetchLeagueFixtures.mockResolvedValue([
            match('1', '2026-12-18T17:00Z', { completed: true, homeGoals: 2, awayGoals: 1 }), match('2', '2027-01-15T17:00Z')
        ]);
        render(<WeekMatches seasonStartYear={2026} />);
        expect(await screen.findByText('2. hafta')).toBeTruthy();
        expect(screen.getByLabelText('Sonraki hafta')).toHaveProperty('disabled', true);
        fireEvent.click(screen.getByLabelText('Önceki hafta'));
        expect(screen.getByText('1. hafta')).toBeTruthy();
        expect(screen.getByText('2 - 1')).toBeTruthy();
    });

    it('shows the running score and minute over the season list', async () => {
        const kickoff = match('2', '2027-01-15T17:00Z');
        fetchLeagueFixtures.mockResolvedValue([kickoff]);
        today = [{ ...kickoff, state: 'live', clock: "63'", homeGoals: 1, awayGoals: 0, homeLogo: null, awayLogo: null }];
        render(<WeekMatches seasonStartYear={2026} />);
        expect(await screen.findByText('1 - 0')).toBeTruthy();
        expect(screen.getByText("63'")).toBeTruthy();
    });

    it('names postponed matches and ones without a kickoff time', async () => {
        fetchLeagueFixtures.mockResolvedValue([
            match('1', '2027-01-15T17:00Z', { postponed: true }),
            match('2', '2027-01-16T17:00Z', { timeValid: false, home: team('3', 'Rizespor'), away: team('4', 'Goztepe') })
        ]);
        render(<WeekMatches seasonStartYear={2026} />);
        expect(await screen.findByText('Ertelendi')).toBeTruthy();
        expect(screen.getByText('Günü ve saati belli değil')).toBeTruthy();
    });

    it('says so when the list cannot be loaded', async () => {
        fetchLeagueFixtures.mockResolvedValue(null);
        render(<WeekMatches seasonStartYear={2026} />);
        expect(await screen.findByText(/yüklenemedi/)).toBeTruthy();
    });
});
