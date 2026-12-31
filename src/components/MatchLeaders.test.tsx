// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveMatchData, MatchLeaderRow } from '../types';
import { fetchOpponentPlayers, fetchSquadWithFormer } from '../services/api';
import LiveMatchScore from './LiveMatchScore';
import MatchLeaders from './MatchLeaders';

vi.mock('../services/api', () => ({
    fetchOpponentPlayers: vi.fn().mockResolvedValue([]),
    fetchSquadWithFormer: vi.fn().mockResolvedValue([{ id: 1, name: 'Mason Greenwood', photo: 'https://example.com/greenwood.png' }])
}));

const leaders: MatchLeaderRow[] = [
    { stat: 'totalShots', home: { name: 'Mason Greenwood', value: 4 }, away: { name: 'Ernest Muçi', value: 2, tiedWith: ['Ozan Tufan', 'Pina'] } },
    { stat: 'goalAssists', home: { name: 'Archie Brown', value: 2 }, away: null },
];

const match = (matchState: LiveMatchData['matchState']): LiveMatchData => ({
    matchState,
    homeTeam: { id: '436', name: 'Fenerbahçe', score: '3' },
    awayTeam: { id: '997', name: 'Trabzonspor', score: '1' },
    leaders,
});

describe('MatchLeaders', () => {
    beforeEach(() => vi.mocked(fetchSquadWithFormer).mockClear());

    it('shows both sides, shared leads and an empty side', async () => {
        const { container } = render(<MatchLeaders leaders={leaders} squadSide="home" />);
        const [shots, assists] = screen.getAllByRole('listitem');
        expect(shots).toHaveTextContent('Greenwood');
        expect(within(shots).getByText('Muçi')).toBeInTheDocument();
        expect(screen.queryByText('Tufan')).not.toBeInTheDocument();
        expect(assists).toHaveTextContent('Brown');
        expect(within(assists).getByText('Yok')).toBeInTheDocument();
        await vi.waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(1));
    });

    it('shows the first of level players by surname and opens all of them in a window', () => {
        render(<MatchLeaders leaders={[{ stat: 'totalShots', home: null, away: { name: 'Ozan Tufan', value: 2, tiedWith: ['Paul Onuachu', 'Ernest Muçi'] } }]} squadSide="home" />);
        expect(screen.queryByText('Tufan')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Muçi/ }));
        const sheet = within(screen.getByRole('dialog', { name: 'Şut' }));
        expect(sheet.getByText('3 oyuncu eşit')).toBeInTheDocument();
        expect(sheet.getAllByRole('listitem').map((item) => item.querySelector('.truncate')?.textContent)).toEqual(['Ernest Muçi', 'Paul Onuachu', 'Ozan Tufan']);
        fireEvent.click(sheet.getByRole('button', { name: 'Kapat' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows the stored photo of an opponent', async () => {
        const leaders: MatchLeaderRow[] = [{ stat: 'totalShots', home: null, away: { name: 'Ernest Muçi', value: 2 } }];
        vi.mocked(fetchOpponentPlayers).mockResolvedValueOnce([{ id: 9, name: 'Ernest Muci', photo: 'https://example.com/muci.png' }]);
        const { container } = render(<MatchLeaders leaders={leaders} squadSide="home" opponentId="997" />);
        await vi.waitFor(() => expect(container.querySelector('img[src="https://example.com/muci.png"]')).not.toBeNull());
        expect(fetchOpponentPlayers).toHaveBeenCalledWith('997');
    });

    it('renders nothing without player numbers and leaves the squad alone for past seasons', () => {
        const { container, rerender } = render(<MatchLeaders leaders={null} squadSide="home" />);
        expect(container).toBeEmptyDOMElement();
        rerender(<MatchLeaders leaders={leaders} squadSide={null} />);
        expect(screen.getByText('Maçın enleri')).toBeInTheDocument();
        expect(fetchSquadWithFormer).not.toHaveBeenCalled();
    });

    it('waits for the final whistle in Maç Merkezi', () => {
        const { rerender } = render(<LiveMatchScore data={match('in')} initialSection="stats" />);
        expect(screen.queryByText('Maçın enleri')).not.toBeInTheDocument();
        rerender(<LiveMatchScore data={match('post')} initialSection="stats" />);
        expect(screen.getByText('Maçın enleri')).toBeInTheDocument();
    });
});
