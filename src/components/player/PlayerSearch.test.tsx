// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PlayerSearch from './PlayerSearch';
import { PlayerSheetContext } from '../../contexts/playerSheetContextDef';

vi.mock('../../services/api', () => ({
    fetchPlayerDirectory: () => Promise.resolve([
        { id: 1, name: 'Vedat Muriqi', position: 'F', role: 'ST', number: 19 },
        { id: 2, name: 'Milan Škriniar', position: 'D', role: 'CB', number: 37 },
        { id: 3, name: 'Fred', position: 'M', number: 13, former: true }
    ])
}));

it('lists the squad by position and opens the player who is searched for', async () => {
    const openPlayer = vi.fn();
    render(<PlayerSheetContext.Provider value={openPlayer}><PlayerSearch statuses={[]} /></PlayerSheetContext.Provider>);
    fireEvent.click(screen.getByRole('button', { name: 'Oyuncu ara' }));
    expect(await screen.findByRole('button', { name: /Milan Škriniar/ })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Defans', 'Forvet']);
    expect(screen.queryByRole('button', { name: /Fred/ })).not.toBeInTheDocument();

    const field = screen.getByRole('textbox', { name: 'Oyuncu ara' });
    fireEvent.change(field, { target: { value: 'fred' } });
    expect(screen.getByRole('button', { name: /Fred/ })).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'skrin' } });
    expect(screen.queryByRole('button', { name: /Muriqi/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Milan Škriniar/ }));
    expect(openPlayer).toHaveBeenCalledWith({ name: 'Milan Škriniar', playerId: 2 });
});
