// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import PenaltyTable from './PenaltyTable';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref, next) => { next({ val: () => stored.value }); return vi.fn(); })
}));

const penalty = (teamId: string, opponentId: string, player: string, scored: boolean) => ({
    matchId: `${teamId}-${opponentId}`, date: '2026-12-05T16:00Z', teamId, opponentId, player, clock: "45'+2'", scored
});
const season = (seasonStartYear: number) => ({
    seasonStartYear, updatedAt: 1, matchIds: ['1', '2'],
    teams: { 436: 'Fenerbahce', 789: 'Goztepe', 7914: 'Istanbul Basaksehir' },
    penalties: [penalty('436', '7914', 'Vedat Muriqi', false), penalty('789', '436', 'Juan', true), penalty('789', '7914', 'Juan', false)]
});

it('stays hidden without penalties of this season', () => {
    stored.value = season(getCurrentSeasonStartYear() - 1);
    expect(render(<PenaltyTable />).container).toBeEmptyDOMElement();
});

it('ranks the clubs, switches sides and opens the penalties of a club', async () => {
    stored.value = season(getCurrentSeasonStartYear());
    render(<PenaltyTable />);
    expect(screen.getByText('Süper Lig, 2 maçta 3 penaltı')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /penaltı,/ }).map((row) => row.getAttribute('aria-label'))).toEqual([
        'Göztepe: 2 penaltı, 1 gol', 'Fenerbahçe: 1 penaltı, 0 gol', 'Başakşehir: 0 penaltı, 0 gol'
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Aleyhine' }));
    await userEvent.click(screen.getByRole('button', { name: 'Fenerbahçe: 1 penaltı, 1 gol' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('Aleyhine 1 penaltı, 1 gol')).toBeInTheDocument();
    expect(within(sheet).getByText(/Göztepe maçı · 5 Aralık · 45\+2'/)).toBeInTheDocument();
});
