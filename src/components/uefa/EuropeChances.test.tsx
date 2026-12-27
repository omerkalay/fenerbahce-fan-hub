// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fetchLeagueFixtures } from '../../services/api';
import type { LeagueMatch, StandingsRow } from '../../types';
import { calculateEuropeChances } from '../../utils/europeChances';
import EuropeChances from './EuropeChances';

vi.mock('../../services/api', () => ({ fetchLeagueFixtures: vi.fn() }));
vi.mock('../../utils/europeChances', () => ({ calculateEuropeChances: vi.fn(async () => null) }));

const team = (id: string) => ({ id, name: `Takım ${id}`, shortName: `Takım ${id}` });
const match = (id: string, completed: boolean): LeagueMatch => ({
    id, date: '2027-01-27T20:00Z', timeValid: true, completed, postponed: false,
    home: team('436'), away: team('9'), homeGoals: completed ? 1 : null, awayGoals: completed ? 0 : null
});
const row = (id: string, rank: number) => ({ rank, team: { id, name: `Takım ${id}` }, matches: 1, points: 0 }) as StandingsRow;

describe('EuropeChances', () => {
    it('says that the league phase is over when no match is left', async () => {
        vi.mocked(fetchLeagueFixtures).mockResolvedValue([match('1', true)]);
        render(<EuropeChances slug="uefa.champions" rows={[]} seasonStartYear={2026} />);
        expect(await screen.findByText('Lig aşaması bitti, hesaplanacak maç kalmadı.')).toBeInTheDocument();
        expect(screen.queryByText(/hesaplanamadı/)).not.toBeInTheDocument();
    });

    it('lists the play-off opponents by the table with today\'s scores', async () => {
        const table = (own: number) => Array.from({ length: 25 }, (_, index) => row(index + 1 === own ? '436' : String(index + 1000), index + 1));
        const pair = { top24: 0.5, top8: 0.1 };
        vi.mocked(fetchLeagueFixtures).mockResolvedValue([match('next', false)]);
        vi.mocked(calculateEuropeChances).mockResolvedValue({
            now: pair, places: new Array(25).fill(1 / 25), next: null, points: 9, ownRemaining: 1, remaining: 1, enough: []
        });
        render(<EuropeChances slug="uefa.champions" rows={table(20)} tableRows={table(12)} seasonStartYear={2026} />);
        expect((await screen.findByRole('rowheader', { name: '11-12.' })).closest('tr')).toHaveClass('text-yellow-400');
        expect(screen.getByRole('rowheader', { name: '19-20.' }).closest('tr')).not.toHaveClass('text-yellow-400');
    });
});
