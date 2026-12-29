// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ShootoutKicks from './ShootoutKicks';

const teams = { home: { name: 'Trabzonspor', logo: null }, away: { name: 'Fenerbahçe', logo: null } };

describe('ShootoutKicks', () => {
    it('lists the kicks of each team with its goals', () => {
        render(<ShootoutKicks {...teams} shootout={{ home: 1, away: 0, kicks: [
            { side: 'home', player: 'Paul Onuachu', scored: true }, { side: 'away', player: 'Fred', scored: false }
        ] }} />);
        const [home, away] = screen.getAllByRole('listitem');
        expect(within(home).getByText('1')).toBeInTheDocument();
        expect(home).toHaveTextContent('Onuachu gol');
        expect(away).toHaveTextContent('Fred kaçırdı');
    });

    it('stays away while only the score is known', () => {
        const { container } = render(<ShootoutKicks {...teams} shootout={{ home: 1, away: 0 }} />);
        expect(container).toBeEmptyDOMElement();
    });
});
