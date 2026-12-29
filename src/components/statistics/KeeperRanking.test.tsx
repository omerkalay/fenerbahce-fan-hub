// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { LeagueKeeper } from '../../types';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import KeeperRanking from './KeeperRanking';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../services/api', () => ({ fetchPlayerDirectory: vi.fn().mockResolvedValue([]) }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref: unknown, next) => { next({ val: () => stored.value }); return vi.fn(); })
}));

const keepers: LeagueKeeper[] = Array.from({ length: 12 }, (_, index) => ({
    id: String(index), name: index === 4 ? 'Ederson' : `Keeper ${index + 1}`, teamId: index === 4 ? '436' : `9${index}`, teamName: 'Team', matches: 10, saves: 40 - index, conceded: 10
}));
const show = (seasonStartYear: number) => {
    stored.value = { seasonStartYear, updatedAt: 1, keepers };
    return render(<KeeperRanking />);
};

it('shows nothing before the first count or for a past season', () => {
    stored.value = null;
    expect(render(<KeeperRanking />).container).toBeEmptyDOMElement();
    expect(show(getCurrentSeasonStartYear() - 1).container).toBeEmptyDOMElement();
});

it('lists three keepers, then ten with Fenerbahçe’s at his real place', async () => {
    show(getCurrentSeasonStartYear());
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByText('Ederson')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getAllByRole('listitem')[4]).toHaveTextContent('5EEderson%78Team, 36 kurtarış, 10 gol yedi');
});
