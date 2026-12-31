// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Statistics from './Statistics';

const section = vi.hoisted(() => (name: string) => ({
    default: ({ title, seasonStartYear }: { title?: string; seasonStartYear?: number }) => <p>{title ?? name} {seasonStartYear}</p>
}));

vi.mock('../services/api', () => ({
    fetchPlayerStats: vi.fn(async () => []),
    fetchUefaJourney: vi.fn(async () => null),
    subscribePlayerStatus: (onData: (entries: never[]) => void) => { onData([]); return () => undefined; }
}));
vi.mock('../services/api/data-source', () => ({ readCachedStatistics: vi.fn(async () => ({ players: [] })) }));
vi.mock('../contexts/dataSourceContextDef', () => ({ useDataSource: () => ({ modes: { statistics: 'cache' } }) }));
vi.mock('../utils/seasons', () => ({
    getCurrentSeasonStartYear: () => 2026,
    getRecentSeasonOptions: () => [{ startYear: 2026, label: '2026/27' }, { startYear: 2025, label: '2025/26' }]
}));
vi.mock('./player/PlayerSearch', () => section('Oyuncu ara'));
vi.mock('./statistics/PlayerRankingSection', () => section('Sıralama'));
vi.mock('./statistics/MotmLeaderboard', () => section('Maçın Oyuncusu'));
vi.mock('./statistics/SquadAppearances', () => section('Kim Ne Kadar Oynadı?'));
vi.mock('./statistics/RecentForm', () => section('Son Form'));
vi.mock('./statistics/PointsRace', () => section('Puan Yarışı'));
vi.mock('./statistics/SameFixtures', () => section('Geçen Sezon Aynı Maçlar'));
vi.mock('./statistics/CoachRecords', () => section('Hocaların Karnesi'));
vi.mock('./statistics/Opponents', () => section('Rakiplerimiz'));
vi.mock('./statistics/StreakList', () => section('Seriler'));
vi.mock('./statistics/EuropeanGoalMap', () => section('Avrupa’daki Goller'));
vi.mock('./statistics/EuropeanTripMap', () => section('Avrupa Deplasmanları'));
vi.mock('./statistics/LeaguePlaces', () => section('Ligde Kaçıncıyız?'));
vi.mock('./statistics/DroppedPoints', () => section('Kaçan Puanlar'));
vi.mock('./statistics/PenaltyTable', () => section('Penaltı Tablosu'));
vi.mock('./statistics/KeeperRanking', () => section('Kaleciler'));
vi.mock('./Transfers', () => section('Transferler'));
vi.mock('./statistics/Contracts', () => section('Sözleşmeler'));
vi.mock('./statistics/SquadValue', () => section('Kadro Değeri'));
vi.mock('./statistics/FormerPlayerList', () => section('Eski Futbolcularımız'));

describe('Statistics', () => {
    it('shows one tab at a time', () => {
        render(<Statistics />);
        expect(screen.getByText(/Gol Krallığı/)).toBeVisible();
        expect(screen.queryByText(/Kaleciler/)).toBeNull();

        fireEvent.click(screen.getByRole('tab', { name: 'Lig' }));
        expect(screen.getByRole('tab', { name: 'Lig' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByText(/Kaleciler/)).toBeVisible();
        expect(screen.getByText(/Gol Krallığı/)).not.toBeVisible();
    });

    it('changes everything in the players tab with the season', () => {
        render(<Statistics />);
        fireEvent.change(screen.getByRole('combobox', { name: 'Sezon seç' }), { target: { value: '2025' } });
        ['Gol Krallığı', 'Asist Krallığı', 'Maçın Oyuncusu', 'Kim Ne Kadar Oynadı?'].forEach((title) => {
            expect(screen.getByText(`${title} 2025`)).toBeVisible();
        });
    });

    it('opens the Kadro tab for injury and ban news', () => {
        window.history.replaceState(null, '', '/?bolum=kadro');
        render(<Statistics />);
        expect(screen.getByRole('tab', { name: 'Kadro' })).toHaveAttribute('aria-selected', 'true');
        expect(window.location.search).toBe('');
    });
});
