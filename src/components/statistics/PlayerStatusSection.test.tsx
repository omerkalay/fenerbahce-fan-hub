// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerStatusEntry } from '../../types';
import PlayerStatusSection from './PlayerStatusSection';

vi.mock('../../firebase', () => ({ database: {} }));

const entry = (values: Partial<PlayerStatusEntry>): PlayerStatusEntry => ({
    playerId: '1', source: 'squad', name: 'Oyuncu', status: 'injured', detail: '', returnDate: '', updatedAt: 0, ...values
});

describe('PlayerStatusSection', () => {
    it('lists who is out first, with photos and what is known', () => {
        const { container } = render(<PlayerStatusSection entries={[
            entry({ playerId: '3', name: 'Sınırdaki', status: 'card-risk', detail: '3 sarı kart', returnDate: 'Eski not' }),
            entry({ playerId: '4', name: 'Hazır', status: 'fit' }),
            entry({ playerId: '2', name: 'Cezalı Oyuncu', status: 'suspended', detail: '4 sarı kart' }),
            entry({ playerId: '1', name: 'Sakat Oyuncu', detail: 'Diz sakatlığı', returnDate: '2 hafta' })
        ]} />);

        const rows = screen.getAllByRole('listitem').map((row) => row.textContent);
        expect(rows).toEqual([
            'Sakat OyuncuDiz sakatlığıTahmini dönüş: 2 haftaSakat',
            'Cezalı Oyuncu4 sarı kartCezalı',
            'Sınırdaki3 sarı kartSınırda'
        ]);
        expect([...container.querySelectorAll('img')].map((image) => image.getAttribute('src')?.split('/').pop())).toEqual(['1', '2', '3']);
        expect(container.querySelectorAll('[role="img"]')).toHaveLength(2);
    });

    it('shows initials for a player typed by hand and nothing when all are fit', () => {
        const { container, rerender } = render(<PlayerStatusSection entries={[entry({ source: 'manual', name: 'Deneme Oyuncu' })]} />);
        expect(container.querySelector('img')).toBeNull();
        expect(screen.getByText('DO')).toBeInTheDocument();

        rerender(<PlayerStatusSection entries={[entry({ status: 'fit' })]} />);
        expect(container).toBeEmptyDOMElement();
    });
});
