// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Player } from '../../types';
import Contracts from './Contracts';

const api = vi.hoisted(() => ({ players: [] as Player[] }));
vi.mock('../../services/api', () => ({ fetchPlayerDirectory: async () => api.players }));
vi.mock('../player/PlayerButton', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const player = (id: number, year: number): Player => ({ id, name: `Oyuncu ${id}`, position: 'M', contractUntil: Date.UTC(year, 5, 30) });

beforeEach(() => vi.useFakeTimers({ now: Date.UTC(2026, 11, 30), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

it('puts the contracts of this season first and closes the list at three', async () => {
    api.players = [player(1, 2030), player(2, 2027), player(3, 2028), player(4, 2029)];
    render(<Contracts />);
    expect(await screen.findByText('1 oyuncunun sözleşmesi bu sezon sonunda bitiyor. 1 Ocak’tan sonra başka kulüplerle görüşebilirler.')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        expect.stringContaining('Haziran 2027'), expect.stringContaining('Haziran 2028'), expect.stringContaining('Haziran 2029')
    ]);
    expect(screen.getByRole('button', { name: /Daha Fazla/ })).toBeInTheDocument();
});

it('stays hidden without contract dates', async () => {
    api.players = [{ id: 1, name: 'Oyuncu 1', position: 'M' }];
    const { container } = render(<Contracts />);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
});
