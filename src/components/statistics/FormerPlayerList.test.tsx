// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { FormerPlayer } from '../../types';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import FormerPlayerList from './FormerPlayerList';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../services/api', () => ({ fetchPlayerDirectory: vi.fn().mockResolvedValue([]) }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((_database: unknown, path: string) => path),
    onValue: vi.fn((path: string, next) => { next({ val: () => (path === 'cache/formerPlayers' ? stored.value : null) }); return vi.fn(); })
}));
afterEach(cleanup);

const player = (id: string, name: string, extra: Partial<FormerPlayer> = {}): FormerPlayer => ({
    id, name, teamId: '86', teamName: 'Real Madrid', league: 'esp.1', isKeeper: false, goals: 5, assists: 8, matches: 18, ...extra
});
const players = [
    player('1', 'Arda Güler', { lastMatches: [{ id: 'm', date: '2026-12-13T20:00Z', opponentId: '97', opponentName: 'Osasuna', score: 5, opponentScore: 0, goals: 1, assists: 2 }] }),
    player('2', 'Ferdi Kadioglu'), player('3', 'Edin Dzeko'), player('4', 'Berke Özer', { isKeeper: true, league: 'xyz.1', teamName: 'Lille' })
];
const show = (seasonStartYear: number) => {
    stored.value = { seasonStartYear, updatedAt: 1, players };
    return render(<FormerPlayerList />);
};

it('shows nothing for a past season', () => {
    expect(show(getCurrentSeasonStartYear() - 1).container).toBeEmptyDOMElement();
});

it('lists three players and opens everyone with the last matches', async () => {
    show(getCurrentSeasonStartYear());
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Ferdi Kadıoğlu')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Arda Güler/ }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('Son 1 lig maçı')).toBeInTheDocument();
    expect(sheet.getByText('1 gol, 2 asist')).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: /Berke Özer/ })).toHaveTextContent('Lille18 maç');

    await userEvent.click(sheet.getByRole('button', { name: /Berke Özer/ }));
    expect(sheet.getByText('Maç listesi yok')).toBeInTheDocument();
});
