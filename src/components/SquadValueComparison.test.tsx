// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref: unknown, next) => { next({ val: () => stored.value }); return vi.fn(); })
}));

import SquadValueComparison from './SquadValueComparison';

afterEach(cleanup);
const own = { name: 'Fenerbahçe', updatedAt: 1, total: 250_600_000, players: [{ id: '1', name: 'Mason Greenwood', value: 40_000_000 }] };
const opponent = { name: 'Trabzonspor', updatedAt: 1, total: 183_200_000, players: ['A Bir', 'B İki', 'C Üç', 'D Dört'].map((name, index) => ({ id: name, name, value: 25_000_000 - index })) };

it('compares both totals and lists three players of each club', () => {
    stored.value = { clubs: { 436: own, 997: opponent } };
    render(<SquadValueComparison opponentId="997" />);
    expect(screen.getByText('183,2 milyon €')).toBeInTheDocument();
    expect(screen.getByText('250,6 milyon €')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Bir25 mn €', 'İki25 mn €', 'Üç25 mn €', 'Greenwood40 mn €']);
});

it('shows nothing until both squads are known', () => {
    stored.value = { clubs: { 436: own, 997: { checkedAt: 1 } } };
    expect(render(<SquadValueComparison opponentId="997" />).container).toBeEmptyDOMElement();
    expect(render(<SquadValueComparison opponentId={null} />).container).toBeEmptyDOMElement();
});
