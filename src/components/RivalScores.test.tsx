// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { LiveLeagueMatch } from '../types';
import RivalScores from './RivalScores';

const match: LiveLeagueMatch = {
    id: '1', date: '2027-01-15T17:00Z', timeValid: true, completed: false, postponed: false,
    home: { id: '1895', name: 'Besiktas', shortName: 'Besiktas' }, away: { id: '9', name: 'Goztepe', shortName: 'Goztepe' },
    homeGoals: 2, awayGoals: 1, state: 'live', clock: "67'", homeLogo: null, awayLogo: null
};

it('shows nothing when no rival plays', () => {
    const { container } = render(<RivalScores matches={[]} place={null} standings={null} onOpenTable={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
});

it('shows the score, the minute and our place, and opens the table', async () => {
    const onOpenTable = vi.fn();
    render(<RivalScores
        matches={[match, { ...match, id: '2', state: 'finished', clock: null }]}
        place={{ direction: 'same', place: 'Skorlar böyle kalırsa yine 6. sıradayız', gap: 'Liderle fark 11 puan' }}
        standings={null}
        onOpenTable={onOpenTable}
    />);
    expect(screen.getAllByText('Beşiktaş')).toHaveLength(2);
    expect(screen.getAllByText('2 - 1')).toHaveLength(2);
    expect(screen.getByText("67'")).toBeInTheDocument();
    expect(screen.getByText('Bitti')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Puan durumunu aç/ }));
    expect(onOpenTable).toHaveBeenCalledOnce();
});
