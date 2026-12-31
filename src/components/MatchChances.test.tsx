// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import MatchChances from './MatchChances';

vi.mock('../services/api', () => ({ fetchLeagueFixtures: () => Promise.resolve([]) }));
vi.mock('../utils/matchChances', () => ({
    calculateMatchChances: () => ({}),
    toWholePercentages: () => [41, 24, 35],
}));

it('says what the chances are for only when a draw does not end the match', async () => {
    const props = { league: 'tur.1', opponentId: '997', opponentName: 'Trabzonspor', venue: 'neutral' } as const;
    const { rerender } = render(<MatchChances {...props} />);
    expect(await screen.findByText('%41')).toBeInTheDocument();
    expect(screen.queryByText(/90 dakika/)).toBeNull();
    rerender(<MatchChances {...props} isKnockout />);
    expect(screen.getByText('90 dakika sonucu')).toBeInTheDocument();
});
