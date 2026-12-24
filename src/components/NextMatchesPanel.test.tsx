// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MatchData } from '../types';
import NextMatchesPanel from './NextMatchesPanel';

vi.mock('../services/api', () => ({
    BACKEND_URL: 'https://test.example.com/api'
}));

const buildMatch = (id: number, day: number, opponent: string): MatchData => ({
    id,
    startTimestamp: Date.UTC(2026, 11, day, 17, 30) / 1000,
    homeTeam: { id: 3052, name: 'Fenerbahce' },
    awayTeam: { id: 900 + id, name: opponent },
    tournament: { name: 'Türkiye Kupası', uniqueTournament: { id: 96, name: 'Türkiye Kupası' } }
});
const current = buildMatch(1, 12, 'Galatasaray');

describe('NextMatchesPanel', () => {
    it('keeps a cup fixture compact while localizing the team names', () => {
        render(<NextMatchesPanel currentMatch={current} next3Matches={[buildMatch(2, 16, 'Besiktas')]} />);

        expect(screen.queryByText('Türkiye Kupası')).not.toBeInTheDocument();
        expect(screen.getByText('Fenerbahçe')).toBeInTheDocument();
        expect(screen.getByText('Beşiktaş')).toBeInTheDocument();
        expect(screen.getByText('16 Ara')).toBeInTheDocument();
    });

    it('lists the three matches after the one on the big card', () => {
        const next = [current, buildMatch(2, 16, 'Konyaspor'), buildMatch(3, 20, 'Rizespor'), buildMatch(4, 24, 'Alanyaspor'), buildMatch(5, 28, 'Antalyaspor')];
        render(<NextMatchesPanel currentMatch={current} next3Matches={next} />);

        expect(screen.queryByText('Galatasaray')).not.toBeInTheDocument();
        expect(screen.getAllByText('Fenerbahçe')).toHaveLength(3);
        expect(screen.queryByText('Antalyaspor')).not.toBeInTheDocument();
    });

    it('takes no space when nothing follows the current match', () => {
        const { container } = render(<NextMatchesPanel currentMatch={current} next3Matches={[current]} />);
        expect(container).toBeEmptyDOMElement();
    });
});
