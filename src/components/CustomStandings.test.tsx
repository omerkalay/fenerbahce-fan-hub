// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchLeagueFixtures = vi.fn();
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('../services/keptValue', () => ({ onKeptValue: () => () => undefined }));
vi.mock('../hooks/useOpponents', () => ({ useOpponents: () => [] }));
vi.mock('../services/api', () => ({
    fetchEspnStandings: vi.fn(),
    fetchTodaysLeagueMatches: vi.fn().mockResolvedValue([]),
    fetchLeagueFixtures: (...args: unknown[]) => fetchLeagueFixtures(...args)
}));

const { default: CustomStandings } = await import('./CustomStandings');

const row = (id: string, name: string, rank: number) => ({
    team: { id, name, logo: '' }, rank, points: 40 - rank, matches: 16,
    wins: 11, draws: 1, losses: 4, goalsFor: 32, goalsAgainst: 12, goalDiff: 20
});
const rows = [row('997', 'Trabzonspor', 1), row('436', 'Fenerbahce', 2), row('7914', 'Istanbul Basaksehir', 3)];
const side = (id: string, name: string) => ({ id, name, shortName: name });
const renderTable = () => render(
    <CustomStandings
        league="superlig" leagueSlug="tur.1" leagueName="Süper Lig" seasonStartYear={2026}
        standingsData={{ id: 'x', name: 'x', rows }} liveScores={{ 436: '2-0' }}
    />
);

describe('CustomStandings', () => {
    beforeEach(() => { fetchLeagueFixtures.mockReset(); });

    it('keeps the running score beside a short team name and reads no matches yet', () => {
        renderTable();
        expect(screen.getByRole('button', { name: /Fenerbahçe.*2-0/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Başakşehir' })).toBeInTheDocument();
        expect(fetchLeagueFixtures).not.toHaveBeenCalled();
    });

    it('opens the tapped team with its last matches and closes again', async () => {
        fetchLeagueFixtures.mockResolvedValue([{
            id: '1', date: '2026-12-13T16:00Z', timeValid: true, postponed: false, completed: true,
            home: side('436', 'Fenerbahce'), away: side('997', 'Trabzonspor'), homeGoals: 3, awayGoals: 1
        }]);
        renderTable();
        await userEvent.click(screen.getByRole('button', { name: 'Trabzonspor' }));

        const sheet = screen.getByRole('dialog', { name: 'Trabzonspor' });
        expect(within(sheet).getByText('1. sıra · 39 puan · Süper Lig')).toBeInTheDocument();
        expect(await within(sheet).findByText('Son 5 maç')).toBeInTheDocument();
        expect(within(sheet).getAllByText('3-1')[0]).toHaveClass('text-rose-400');
        expect(fetchLeagueFixtures).toHaveBeenCalledWith(2026, 'tur.1');

        await userEvent.click(within(sheet).getByRole('button', { name: 'Kapat' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('counts the table again from home matches and from matches among the big clubs', async () => {
        const played = (id: string, home: [string, string], away: [string, string], homeGoals: number, awayGoals: number) => ({
            id, date: '2026-12-13T16:00Z', timeValid: true, postponed: false, completed: true,
            home: side(...home), away: side(...away), homeGoals, awayGoals
        });
        fetchLeagueFixtures.mockResolvedValue([
            played('1', ['436', 'Fenerbahce'], ['997', 'Trabzonspor'], 3, 1),
            played('2', ['7914', 'Istanbul Basaksehir'], ['436', 'Fenerbahce'], 2, 2)
        ]);
        renderTable();
        const teams = () => within(screen.getByRole('table')).getAllByRole('button').map((button) => button.textContent?.match(/^(Fenerbahçe|Başakşehir|Trabzonspor)/)?.[0]);

        await userEvent.click(screen.getByRole('button', { name: 'İç saha' }));
        expect(await screen.findByRole('table')).toBeInTheDocument();
        expect(teams()).toEqual(['Fenerbahçe', 'Başakşehir', 'Trabzonspor']);
        expect(screen.queryByText('Küme Düşme')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Büyükler' }));
        expect(teams()).toEqual(['Fenerbahçe', 'Trabzonspor']);
        expect(within(screen.getByRole('region', { name: 'Oynanan maçlar' })).getAllByRole('listitem')).toHaveLength(1);

        await userEvent.click(screen.getByRole('button', { name: 'Trabzonspor' }));
        expect(screen.getByText('1. sıra · 39 puan · Süper Lig')).toBeInTheDocument();
    });

    it('says so when the matches cannot load', async () => {
        fetchLeagueFixtures.mockResolvedValue(null);
        renderTable();
        await userEvent.click(screen.getByRole('button', { name: 'Trabzonspor' }));
        expect(await screen.findByText('Maçlar şu anda yüklenemedi.')).toBeInTheDocument();
    });
});
