// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PlayerSelectionModal from './PlayerSelectionModal';
import type { Player } from '../types';

const squad: Player[] = [
    { id: 1, name: 'Center Back', position: 'D', role: 'CB', number: 4 },
    { id: 2, name: 'Right Winger', position: 'M', role: 'RW', number: 11 },
    { id: 3, name: 'Both Sides', position: 'M', role: 'W', number: 70 },
    { id: 4, name: 'Placed Winger', position: 'M', role: 'RW', number: 45 }
];

describe('PlayerSelectionModal suggestions', () => {
    it('lists players who play in the tapped place first and keeps everyone selectable', () => {
        const onSelect = vi.fn();
        render(<PlayerSelectionModal visible squad={squad} slot="RAM" activePitchPlayers={{ LAM: squad[3] }} onSelect={onSelect} onClose={vi.fn()} />);

        const suggestions = within(screen.getByRole('region', { name: 'Sağ kanat için öneriler' })).getAllByRole('button');
        expect(suggestions.map((button) => button.textContent)).toEqual(['11Right WingerSağ kanat11', '70Both SidesKanat70']);
        fireEvent.click(screen.getByRole('button', { name: /Back/ }));
        expect(onSelect).toHaveBeenCalledWith(squad[0]);
    });

    it('shows one plain list while searching', () => {
        render(<PlayerSelectionModal visible squad={squad} slot="RAM" activePitchPlayers={{}} onSelect={vi.fn()} onClose={vi.fn()} />);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'back' } });
        expect(screen.queryByRole('region')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Back/ })).toBeInTheDocument();
    });

    it('counts recent starts by name and puts regular starters first', () => {
        render(<PlayerSelectionModal visible squad={squad} slot="RAM" activePitchPlayers={{}} recentStarts={[{ name: 'Winger Placed', starts: 4 }, { name: 'Both Sides', starts: 1 }]} onSelect={vi.fn()} onClose={vi.fn()} />);
        const suggestions = within(screen.getByRole('region', { name: 'Sağ kanat için öneriler' })).getAllByRole('button');
        expect(suggestions.map((button) => button.textContent?.slice(-3))).toEqual(['4/5', '1/5', '0/5']);
        expect(suggestions[0]).toHaveTextContent('Placed Winger');
    });
});
