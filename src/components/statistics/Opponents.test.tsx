// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { OpponentRecord } from '../../types';

const api = vi.hoisted(() => ({ fetchOpponentMatches: vi.fn() }));
let clubs: OpponentRecord[] = [];
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('../../services/api', () => api);
vi.mock('../../hooks/useOpponents', () => ({ useOpponents: () => clubs }));
vi.mock('../player/PlayerSheet', () => ({ default: () => null }));

import { PlayerSheetProvider } from '../../contexts/PlayerSheetContext';
import AllMeetingsRow from '../clubs/AllMeetingsRow';
import Opponents from './Opponents';

const club = (id: string, name: string, won: number, lost = 0): OpponentRecord => ({
    id, name, home: { won, drawn: 1, lost: 0 }, away: { won: 0, drawn: 0, lost }
});
const show = () => render(<PlayerSheetProvider><Opponents /><AllMeetingsRow teamId="5" /></PlayerSheetProvider>);

beforeEach(() => {
    clubs = [club('7648', 'Konyaspor', 9), club('6870', 'Kasimpasa', 12), club('997', 'Trabzonspor', 1), club('1895', 'Besiktas', 2), club('432', 'Galatasaray', 3, 2)];
    api.fetchOpponentMatches.mockResolvedValue([{
        id: '1', date: '2024-05-19T17:00Z', league: 'tur.1', opponentId: '432', opponentName: 'Galatasaray', isHome: false, fenerbahceScore: 1, opponentScore: 0,
        goals: [{ isGoal: true, team: '436', player: 'Caglar Söyüncü', clock: "71'" }]
    }]);
});

it('starts with the rivals, finds any club and opens its matches', async () => {
    show();
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
        'Galatasaray6 maç, 3 galibiyet', 'Beşiktaş3 maç, 2 galibiyet', 'Trabzonspor2 maç, 1 galibiyet'
    ]);
    await userEvent.click(screen.getByRole('button', { name: /^Rakiplerimiz/ }));
    const list = within(screen.getByRole('dialog', { name: 'Rakiplerimiz' }));
    expect(list.getAllByRole('listitem')[3]).toHaveTextContent('Kasımpaşa13 maç');
    await userEvent.type(list.getByLabelText('Takım ara'), 'galata');
    await userEvent.click(list.getByRole('button', { name: /Galatasaray/ }));

    const sheet = within(await screen.findByRole('dialog', { name: 'Galatasaray' }));
    expect(sheet.getByText('2016’dan beri, lig ve Avrupa')).toBeInTheDocument();
    expect(sheet.getByText('Deplasman').parentElement).toHaveTextContent('2 maç, 0 galibiyet');
    expect(await sheet.findByText('0-1')).toBeInTheDocument();
    expect(api.fetchOpponentMatches).toHaveBeenCalledWith('432');
});

it('stays hidden until the clubs are counted, and for a club we have not met', () => {
    clubs = [];
    expect(show().container).toBeEmptyDOMElement();
});
