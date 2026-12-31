// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClubPlayer, ClubPlayerNumbers } from '../../types';

const api = vi.hoisted(() => ({
    fetchClubPlayer: vi.fn(),
    fetchClubSquad: vi.fn(),
    fetchClubTable: vi.fn(),
    fetchEspnStandings: vi.fn(),
    fetchLeagueFixtures: vi.fn(),
    fetchOpponentPlayers: vi.fn(),
    fetchPastResults: vi.fn(),
    fetchPlayerDirectory: vi.fn(),
    fetchTodaysLeagueMatches: vi.fn(),
    findClubPlayerId: vi.fn()
}));
const kept = vi.hoisted(() => ({ squadValues: null as unknown }));
const loadFixtureList = vi.hoisted(() => vi.fn());
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('../../services/keptValue', () => ({
    onKeptValue: (path: string, onData: (snapshot: { val: () => unknown }) => void) => {
        onData({ val: () => (path === 'cache/squadValues' ? kept.squadValues : null) });
        return () => undefined;
    }
}));
vi.mock('../../services/api', () => api);
vi.mock('../../hooks/useFixtureData', () => ({ loadFixtureList }));
vi.mock('../player/PlayerSheet', () => ({ default: ({ target }: { target: { name: string } }) => <p>Sayfa: {target.name}</p> }));

import { PlayerSheetProvider } from '../../contexts/PlayerSheetContext';
import PlayerButton from '../player/PlayerButton';
import TeamButton from './TeamButton';

const row = { team: { id: '997', name: 'Trabzonspor', logo: '' }, rank: 3, points: 34, matches: 16, wins: 11, draws: 1, losses: 4, goalsFor: 32, goalsAgainst: 12, goalDiff: 20 };
const numbers = (goals: number): ClubPlayerNumbers => ({ starts: 9, goals, assists: 4, shots: 30, shotsOnTarget: 12, yellowCards: 2, saves: 0, conceded: 0, cleanSheets: 0 });
const salah: ClubPlayer = {
    id: '5', jersey: '10', position: 'F', age: 34, league: numbers(11), europe: numbers(2), lastMatches: [],
    againstUs: [{ id: 'm', date: '2026-12-13T16:00Z', competition: 'Süper Lig', opponent: { id: '436', name: 'Fenerbahce', logo: '' }, isHome: false, score: '3-1', result: 'L', started: null, goals: 1, assists: 0, yellowCards: 0, redCards: 0 }],
    formerClubs: []
};

describe('club cards', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        kept.squadValues = null;
        api.fetchClubTable.mockResolvedValue({ row, rows: [row], leagueSlug: 'tur.1', leagueName: 'Süper Lig' });
        api.fetchClubSquad.mockResolvedValue([{ id: '5', name: 'Mohamed Salah', jersey: '10', position: 'F', matches: 16, goals: 11, assists: 4 }]);
        api.fetchClubPlayer.mockResolvedValue(salah);
        api.fetchLeagueFixtures.mockResolvedValue([]);
        api.fetchTodaysLeagueMatches.mockResolvedValue([]);
        api.fetchOpponentPlayers.mockResolvedValue([]);
        api.fetchPlayerDirectory.mockResolvedValue([]);
        api.fetchPastResults.mockResolvedValue([]);
    });

    it('opens the club, its player and closes one card at a time', async () => {
        render(<PlayerSheetProvider><TeamButton teamId="997">Arma</TeamButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Arma' }));
        const club = await screen.findByRole('dialog', { name: 'Trabzonspor' });
        await userEvent.click(await within(club).findByRole('button', { name: /Mohamed Salah.*11 gol.*4 asist/ }));
        const player = await screen.findByRole('dialog', { name: 'Mohamed Salah' });
        expect(await within(player).findByText('10 numara · Forvet · 34 yaşında')).toBeInTheDocument();
        expect(within(player).getByRole('region', { name: 'Bize karşı bu sezon' })).toHaveTextContent('3-1');
        // 11 in the league and 2 in Europe.
        expect(within(player).getByText('13')).toBeInTheDocument();
        await userEvent.click(within(player).getByRole('button', { name: /kapat/i }));
        expect(screen.queryByRole('dialog', { name: 'Mohamed Salah' })).toBeNull();
        expect(screen.getByRole('dialog', { name: 'Trabzonspor' })).toBeInTheDocument();
    });

    it('puts the squad and market values in the head of the cards', async () => {
        kept.squadValues = { clubs: { 997: { name: 'Trabzonspor', total: 98_400_000, players: [{ id: '77', name: 'Mohamed Salah', value: 27_500_000 }] } } };
        render(<PlayerSheetProvider><TeamButton teamId="997">Arma</TeamButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Arma' }));
        const club = await screen.findByRole('dialog', { name: 'Trabzonspor' });
        expect(within(club).getByRole('banner')).toHaveTextContent('98,4 milyon €kadro değeri');
        await userEvent.click(await within(club).findByRole('button', { name: /Mohamed Salah/ }));
        const player = await screen.findByRole('dialog', { name: 'Mohamed Salah' });
        expect(within(player).getByRole('banner')).toHaveTextContent('27,5 milyon €piyasa değeri');
        expect(within(player).getAllByText('27,5 milyon €')).toHaveLength(1);
    });

    it('finds a player without an ESPN id by name, and says so when nobody fits', async () => {
        api.findClubPlayerId.mockResolvedValue(null);
        render(<PlayerSheetProvider><PlayerButton name="M. Salah" club={{ teamId: '997' }}>Salah</PlayerButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Salah' }));
        expect(await screen.findByText('Bu oyuncunun sezonu şu anda yok.')).toBeInTheDocument();
        expect(api.findClubPlayerId).toHaveBeenCalledWith('997', 'M. Salah');
        expect(api.fetchClubPlayer).not.toHaveBeenCalled();
    });

    it('keeps our own players on their page and leaves unknown clubs plain', async () => {
        render(
            <PlayerSheetProvider>
                <PlayerButton name="Fred" club={{ teamId: 436 }}>Fred</PlayerButton>
                <PlayerButton name="Biri" club={{ teamId: null }}>Biri</PlayerButton>
            </PlayerSheetProvider>
        );
        expect(screen.queryByRole('button', { name: 'Biri' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Fred' }));
        expect(screen.getByText('Sayfa: Fred')).toBeInTheDocument();
    });

    it('never takes a SofaScore id for an ESPN one: a cup opponent is looked up by name', async () => {
        const matchDate = Date.parse('2027-01-13T17:30:00Z');
        loadFixtureList.mockResolvedValue({ matches: [{ source: 'sofascore', date: '2027-01-13T17:30:00Z', opponentTeam: { id: '3050' } }] });
        api.fetchEspnStandings.mockResolvedValue({ rows: [row] });
        render(<PlayerSheetProvider><TeamButton opponent={{ matchDate, name: 'Trabzonspor' }}>Rakip</TeamButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Rakip' }));
        await screen.findByText('3. sıra · 34 puan · Süper Lig');
        expect(api.fetchClubTable).toHaveBeenCalledWith('997');
    });

    const fixture = (over: object) => ({
        id: '1', source: 'espn', date: '2026-07-21T18:00Z', timeValid: true, competitionKey: 'uefa.champions_qual', competitionGroup: 'europe',
        competitionLabel: 'UEFA Şampiyonlar Ligi Elemeleri', status: { state: 'post', completed: true }, isFbHome: true,
        fbTeam: { id: '436', name: 'Fenerbahce', score: '1' }, opponentTeam: { id: '8180', name: 'Gornik Zabrze', logo: null, score: '0' }, ...over
    });

    it('shows our meetings with a club that has no table', async () => {
        api.fetchClubTable.mockResolvedValue(null);
        loadFixtureList.mockResolvedValue({ matches: [fixture({}), fixture({ id: '9', opponentTeam: { id: '5', name: 'Biri', score: '4' } })] });
        api.fetchPastResults.mockResolvedValue([
            { id: '0', date: '2018-08-01T18:00Z', league: 'uefa.europa_qual', opponentId: '8180', opponentName: 'Gornik Zabrze', isHome: false, fenerbahceScore: 0, opponentScore: 2 },
            { id: '3', date: '2018-08-09T18:00Z', league: 'tur.1', opponentId: '77', opponentName: 'Biri', isHome: false, fenerbahceScore: 0, opponentScore: 2 }
        ]);
        render(<PlayerSheetProvider><TeamButton teamId="8180" matchDate={Date.parse('2026-07-21T18:00Z')}>Arma</TeamButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Arma' }));
        expect(await screen.findByText(/2 maç: 1 galibiyet, 0 beraberlik, 1 mağlubiyet/)).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
        expect(screen.queryByText('Bu takımın bilgisi şu anda yok.')).toBeNull();
    });

    it('finds a lower league cup opponent by name, with the match still to come', async () => {
        loadFixtureList.mockResolvedValue({ matches: [fixture({
            source: 'sofascore', date: '2026-12-22T17:30:00Z', competitionLabel: 'Türkiye Kupası', status: { state: 'pre', completed: false },
            opponentTeam: { id: '3050', name: 'Erzincanspor', logo: null, score: null }
        })] });
        api.fetchEspnStandings.mockResolvedValue({ rows: [row] });
        render(<PlayerSheetProvider><TeamButton opponent={{ matchDate: Date.parse('2026-12-22T17:30:00Z'), name: 'Erzincanspor' }}>Rakip</TeamButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Rakip' }));
        expect(await screen.findByText('Sıradaki maçımız')).toBeInTheDocument();
        expect(screen.getByText('Türkiye Kupası · İç saha')).toBeInTheDocument();
        expect(api.fetchClubTable).not.toHaveBeenCalled();
    });

    it('says so when nothing is known about a club', async () => {
        api.fetchClubTable.mockRejectedValue(new Error('ESPN club fetch failed: 500'));
        loadFixtureList.mockResolvedValue(null);
        render(<PlayerSheetProvider><TeamButton teamId="1">Arma</TeamButton></PlayerSheetProvider>);
        await userEvent.click(screen.getByRole('button', { name: 'Arma' }));
        expect(await screen.findByText('Bu takımın bilgisi şu anda yok.')).toBeInTheDocument();
    });
});
