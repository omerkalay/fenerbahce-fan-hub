// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Streaks } from '../../types';
import StreakList from './StreakList';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref, next) => { next({ val: () => stored.value }); return vi.fn(); })
}));

const match = (id: string, league: string, opponentName: string) => ({
    id, league, opponentName, date: '2026-12-13T17:00Z', opponentId: '1', isHome: true, fenerbahceScore: 3, opponentScore: 1
});

it('shows nothing until streaks are stored', () => {
    stored.value = null;
    expect(render(<StreakList />).container).toBeEmptyDOMElement();
});

it('names each streak and opens its matches', async () => {
    stored.value = {
        sinceYear: 2016,
        updatedAt: 1,
        streaks: [
            { kind: 'unbeaten', scope: 'all', best: { length: 20, fromYear: 2023, toYear: 2023 }, matches: [match('1', 'tur.1', 'Trabzonspor'), match('2', 'uefa.champions', 'Liverpool'), match('3', 'tur.1', 'Konyaspor')] },
            { kind: 'scoring', scope: 'leagueHome', best: { length: 3, fromYear: 2025, toYear: 2026 }, matches: [match('1', 'tur.1', 'Trabzonspor'), match('3', 'tur.1', 'Konyaspor'), match('4', 'tur.1', 'Alanyaspor')] }
        ]
    } satisfies Streaks;
    render(<StreakList />);
    expect(screen.getByText('Ligde iç sahada gol atma serisi')).toBeInTheDocument();
    expect(screen.getByText('En uzun serimiz bu')).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /Yenilmezlik serisi/ });
    expect(row).toHaveTextContent('En uzunu 20 maç, 20232 lig, 1 Avrupa');
    await userEvent.click(row);
    expect(within(screen.getByRole('dialog')).getByText('Liverpool')).toBeInTheDocument();
});
