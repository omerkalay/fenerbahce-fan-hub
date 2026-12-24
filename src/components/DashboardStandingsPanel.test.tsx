// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchEspnStandings = vi.fn();
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('../services/api', () => ({
    fetchUefaJourneySummary: vi.fn().mockResolvedValue(null),
    fetchEspnStandings: (...args: unknown[]) => fetchEspnStandings(...args),
}));

const { default: DashboardStandingsPanel } = await import('./DashboardStandingsPanel');

const rows = ['Trabzonspor', 'Beşiktaş', 'Fenerbahçe', 'Göztepe', 'Konyaspor', 'Kasımpaşa', 'Rizespor'].map((name, index) => ({
    team: { id: String(index), name, logo: '' },
    rank: index + 1, points: 40 - index, matches: 16, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 3 - index,
}));

describe('DashboardStandingsPanel', () => {
    beforeEach(() => {
        localStorage.clear();
        fetchEspnStandings.mockReset();
    });

    it('shows the five teams around Fenerbahçe and opens the full table', async () => {
        fetchEspnStandings.mockResolvedValue({ rows });
        const onOpen = vi.fn();
        render(<DashboardStandingsPanel onOpen={onOpen} seasonStartYear={2026} />);

        expect(await screen.findAllByTestId('mini-standings-row')).toHaveLength(5);
        expect(screen.getByText('Konyaspor')).toBeInTheDocument();
        expect(screen.queryByText('Kasımpaşa')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Süper Lig puan durumunu aç' }));
        await userEvent.click(screen.getByRole('button', { name: /Avrupa Yolculuğu/ }));
        expect(onOpen.mock.calls).toEqual([['superlig'], ['uefa']]);
    });

    it('still opens the table when the short one cannot load', async () => {
        fetchEspnStandings.mockResolvedValue(null);
        render(<DashboardStandingsPanel onOpen={vi.fn()} seasonStartYear={2026} />);
        expect(await screen.findByText('Puan durumunu görmek için dokun.')).toBeInTheDocument();
    });
});
