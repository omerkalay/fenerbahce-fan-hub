// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpponentAnalysisData } from '../types';

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(() => vi.fn()) }));

const { default: OpponentAnalysis } = await import('./OpponentAnalysis');

const analysis: OpponentAnalysisData = {
    matchId: '14000001',
    opponent: { id: '7648', name: 'Konyaspor', logo: null, standing: { rank: 12, points: 18, played: 16 } },
    fenerbahceStanding: { rank: 5, points: 30, played: 16 },
    form: [
        { result: 'L', date: '2026-11-22T13:00Z', isHome: true, opponentName: 'Besiktas', teamScore: 2, opponentScore: 4 },
        { result: 'W', date: '2026-11-27T17:00Z', isHome: false, opponentName: 'Alanyaspor', teamScore: 2, opponentScore: 1 }
    ],
    headToHead: [
        { date: '2026-08-22T18:30:00Z', homeName: 'Fenerbahce', awayName: 'Konyaspor', homeScore: 4, awayScore: 2, fenerbahceResult: 'W', fenerbahceIsHome: true }
    ],
    updatedAt: 1
};

describe('OpponentAnalysis', () => {
    const kickoff = Date.now() + 60 * 60 * 1000;

    it('keeps the card short and opens the rest in a sheet', async () => {
        render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={analysis} />);
        expect(screen.getByText('Konyaspor · 12. sıra · 18 puan')).toBeInTheDocument();
        expect(screen.getByText('Son 2 maçı')).toBeInTheDocument();
        expect(screen.queryByText(/Aradaki son 1 maç/)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Konyaspor analizini büyüt' }));
        const sheet = within(screen.getByRole('dialog', { name: 'Rakip Analizi' }));
        expect(sheet.getByText('5. sıra · 30 puan')).toBeInTheDocument();
        expect(sheet.getByText(/Alanyaspor/)).toHaveTextContent('Alanyaspor deplasman2-1');
        expect(sheet.getByText(/Aradaki son 1 maç/)).toBeInTheDocument();
    });

    it('hides for another match, after kickoff and without data', () => {
        const { container, rerender } = render(<OpponentAnalysis matchId={99} kickoffMs={kickoff} preview={analysis} />);
        expect(container).toBeEmptyDOMElement();
        rerender(<OpponentAnalysis matchId={14000001} kickoffMs={Date.now() - 1000} preview={analysis} />);
        expect(container).toBeEmptyDOMElement();
        rerender(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={{ ...analysis, form: [], headToHead: [], opponent: { ...analysis.opponent, standing: null } }} />);
        expect(container).toBeEmptyDOMElement();
    });
});
