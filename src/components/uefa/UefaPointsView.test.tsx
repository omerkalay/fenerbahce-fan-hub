// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { CountryPoints } from '../../types';
import UefaPointsView from './UefaPointsView';

vi.mock('./CountryPointsView', () => ({ default: () => <p>Ülke listesi</p> }));

const club = (id: string, name: string, rank: number, season: number, total: number) => ({ id, name, rank, season, total });
const points = {
    clubRanking: {
        around: [club('360', 'Manchester United', 25, 12, 70.5), club('436', 'Fenerbahce', 26, 13, 65.75), club('114', 'Napoli', 27, 11, 65)],
        turkish: [club('997', 'Trabzonspor', 103, 11, 19.5)]
    }
} as unknown as CountryPoints;

it('opens on the clubs with the gaps around Fenerbahçe and switches to the countries', async () => {
    render(<UefaPointsView points={points} />);
    expect(screen.getByRole('heading', { name: 'Fenerbahçe 26. sırada' })).toBeInTheDocument();
    expect(screen.getByText(/4,75 puan önde, Napoli 0,75 puan geride\./)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Diğer Türk takımları' })).toHaveTextContent('Trabzonspor');
    await userEvent.click(screen.getByRole('button', { name: 'Ülkeler' }));
    expect(await screen.findByText('Ülke listesi')).toBeInTheDocument();
});

it('shows only the countries until the club ranking is stored', () => {
    render(<UefaPointsView points={{} as CountryPoints} />);
    expect(screen.getByText('Ülke listesi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kulüpler' })).not.toBeInTheDocument();
});
