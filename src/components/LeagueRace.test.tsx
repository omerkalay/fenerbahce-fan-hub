// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchEspnStandings, fetchLeagueFixtures } from '../services/api';
import type { LeagueMatch, StandingsRow } from '../types';
import StandingsModal from './StandingsModal';

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(() => vi.fn()) }));
vi.mock('../services/api', () => ({
    fetchUefaJourney: vi.fn(),
    fetchEspnStandings: vi.fn(),
    fetchLeagueFixtures: vi.fn()
}));
vi.mock('../services/api/data-source', () => ({
    DEFAULT_DATA_SOURCE_MODES: { fixtures: 'espn', standings: 'espn', statistics: 'espn' },
    readCachedStandings: vi.fn()
}));
vi.mock('./CustomStandings', () => ({ default: () => <div>Puan tablosu</div> }));
vi.mock('../utils/seasons', async (importOriginal) => ({
    ...await importOriginal<typeof import('../utils/seasons')>(),
    getCurrentSeasonStartYear: () => 2026
}));

const NAMES = ['Galatasaray', 'Besiktas', 'Trabzonspor', 'Fenerbahce', 'Goztepe', 'Konyaspor'];
const rows = NAMES.map((name, index): StandingsRow => ({
    team: { id: name, name, logo: '' }, rank: index + 1, points: 40 - index, matches: 16,
    wins: 0, draws: 0, losses: 0, goalsFor: 30, goalsAgainst: 20, goalDiff: 10
}));
const match = (id: string, home: string, away: string, date: string): LeagueMatch => ({
    id, date, timeValid: true, completed: false, postponed: false, homeGoals: null, awayGoals: null,
    home: { id: home, name: home, shortName: home }, away: { id: away, name: away, shortName: away }
});

const open = async (tab: string, season = 2026) => {
    render(<StandingsModal visible league="superlig" initialSeasonStartYear={season} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: tab }));
};

describe('LeagueRace', () => {
    beforeEach(() => {
        vi.mocked(fetchEspnStandings).mockResolvedValue({ id: 'super-lig', name: 'Süper Lig', rows });
        vi.mocked(fetchLeagueFixtures).mockResolvedValue([
            match('1', 'Fenerbahce', 'Galatasaray', '2027-01-16T17:00Z'),
            match('2', 'Goztepe', 'Konyaspor', '2027-01-17T17:00Z'),
            { ...match('3', 'Konyaspor', 'Fenerbahce', '2027-02-07T20:00Z'), timeValid: false }
        ]);
    });

    it('compares any two teams, starting with Fenerbahçe and the leader', async () => {
        await open('Kalan Maçlar');
        const list = await screen.findByRole('list', { name: 'Kalan maçlar' });
        const weeks = () => within(list).getAllByRole('listitem');
        const left = screen.getByRole('combobox', { name: 'Soldaki takım' });
        const right = screen.getByRole('combobox', { name: 'Sağdaki takım' });
        expect([left, right].map((select) => (select as HTMLSelectElement).value)).toEqual(['Fenerbahce', 'Galatasaray']);
        expect(within(left).getAllByRole('option')).toHaveLength(6);
        expect(weeks()[0]).toHaveTextContent('16-17 OcakGalatasarayİç sahaBirbirleriyleFenerbahçeDeplasmanBirbirleriyle');
        expect(weeks()[1]).toHaveTextContent('7 Şubat haftasıKonyasporDeplasman');

        await userEvent.selectOptions(left, 'Goztepe');
        expect(weeks()).toHaveLength(1);
        expect(weeks()[0]).toHaveTextContent('Konyasporİç sahaFenerbahçeDeplasmanYarış maçı');

        await userEvent.selectOptions(left, 'Galatasaray');
        expect([left, right].map((select) => (select as HTMLSelectElement).value)).toEqual(['Galatasaray', 'Goztepe']);
    });

    it('recalculates the table from an entered score and keeps it across tabs', async () => {
        await open('Ne Olursa');
        await userEvent.click(await screen.findByRole('button', { name: 'Fenerbahçe golünü artır' }));
        const table = screen.getByRole('table', { name: 'Tahmini puan durumu' });
        expect(within(table).getByText('Fenerbahçe').closest('tr')).toHaveTextContent('+340');
        expect(within(table).getByText('Fenerbahçe').closest('tr')).toHaveTextContent('1▲3');

        await userEvent.click(screen.getByRole('button', { name: 'Kalan Maçlar' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ne Olursa' }));
        expect(await screen.findByText('1 maçın skoru eklendi')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Hepsini sil' }));
        expect(within(screen.getByRole('table')).getByText('Fenerbahçe').closest('tr')).toHaveTextContent('37');
    });

    it('shows the chances and what the next match changes', async () => {
        const played = { ...match('0', 'Fenerbahce', 'Goztepe', '2026-09-01T17:00Z'), completed: true, homeGoals: 2, awayGoals: 0 };
        const pending = [match('1', 'Fenerbahce', 'Galatasaray', '2027-01-16T17:00Z')];
        vi.mocked(fetchLeagueFixtures).mockImplementation(async (season) => (season === 2026 ? [played, ...pending] : [played]));
        await open('Şansımız');
        const next = await screen.findByRole('region', { name: 'Sıradaki maç ne değiştirir?' });
        expect(next).toHaveTextContent('16 Ocak, iç saha');
        expect(within(next).getByRole('row', { name: /^Kazanırsak/ })).toHaveTextContent('%100');
        expect(screen.getByRole('region', { name: 'Kaçıncı bitiririz?' })).toHaveTextContent('1. sıra');
    });

    it('explains when ESPN cannot be reached', async () => {
        vi.mocked(fetchLeagueFixtures).mockResolvedValue(null);
        await open('Ne Olursa');
        expect(await screen.findByText(/Maç listesi şu anda yüklenemedi/)).toBeInTheDocument();
    });

    it('offers no race for a finished season', () => {
        render(<StandingsModal visible league="superlig" initialSeasonStartYear={2025} onClose={vi.fn()} />);
        expect(screen.queryByRole('button', { name: 'Ne Olursa' })).not.toBeInTheDocument();
        expect(screen.getByText('Puan tablosu')).toBeInTheDocument();
    });
});
