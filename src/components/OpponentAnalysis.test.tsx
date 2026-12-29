// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpponentAnalysisData } from '../types';

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(() => vi.fn()) }));

const { onValue } = await import('firebase/database');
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

    it('draws the last answer with the page, but only for the same match', () => {
        const first = render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} />);
        expect(screen.queryByText('Rakip Analizi')).not.toBeInTheDocument();
        const answer = vi.mocked(onValue).mock.lastCall![1] as unknown as (snapshot: { val: () => unknown }) => void;
        act(() => answer({ val: () => analysis }));
        first.unmount();

        const second = render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} />);
        expect(screen.getByText('Konyaspor · 12. sıra · 18 puan')).toBeInTheDocument();
        second.unmount();
        render(<OpponentAnalysis matchId={14000002} kickoffMs={kickoff} />);
        expect(screen.queryByText('Rakip Analizi')).not.toBeInTheDocument();
    });

    it('keeps the card short and opens the rest in a sheet', async () => {
        render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={analysis} />);
        expect(screen.getByText('Konyaspor · 12. sıra · 18 puan')).toBeInTheDocument();
        expect(screen.getByText('Son 2 maçı')).toBeInTheDocument();
        expect(screen.queryByText(/Aradaki son 1 maç/)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Konyaspor analizini büyüt' }));
        const sheet = within(screen.getByRole('dialog', { name: 'Rakip Analizi' }));
        expect(sheet.getByText('Konyaspor · 12. sıra · 18 puan')).toBeInTheDocument();
        expect(sheet.queryByText(/30 puan/)).not.toBeInTheDocument();
        expect(sheet.getByText(/Alanyaspor/)).toHaveTextContent('Alanyaspor deplasman');
        expect(sheet.getByText('2-1')).toBeInTheDocument();
        expect(screen.queryByText(/^[GBM]$/)).not.toBeInTheDocument();
        expect(sheet.getByText(/Aradaki son 1 maç/)).toBeInTheDocument();
    });

    it('lists past meetings with scorers instead of the plain head-to-head rows', async () => {
        const matches = Array.from({ length: 6 }, (_, index) => ({
            id: String(index), date: `202${6 - index}-02-09T17:00Z`, league: 'tur.1', opponentId: '7648', opponentName: 'Konyaspor',
            isHome: true, fenerbahceScore: 2, opponentScore: 0,
            goals: index === 0 ? [
                { isGoal: true, team: '436', player: 'Anderson Talisca', clock: "12'" },
                { isGoal: true, team: '436', player: 'Anderson Talisca', clock: "45'+2'", isPenalty: true }
            ] : undefined
        }));
        render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={{
            ...analysis, pastMeetings: { sinceYear: 2016, record: { played: 21, won: 9, drawn: 5, lost: 7 }, matches }
        }} />);
        await userEvent.click(screen.getByRole('button', { name: 'Konyaspor analizini büyüt' }));
        expect(screen.getByText('Lig ve Avrupa, 2016’dan beri 21 maç: 9 galibiyet, 5 beraberlik, 7 mağlubiyet')).toBeInTheDocument();
        expect(screen.getByText(/^Talisca/)).toBeInTheDocument();
        expect(screen.queryByText(/Aradaki son/)).not.toBeInTheDocument();
        expect(screen.getAllByText(/Süper Lig/)).toHaveLength(5);
        await userEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
        expect(screen.getAllByText(/Süper Lig/)).toHaveLength(6);
    });

    it('lists players of both clubs, the best known first', async () => {
        const sharedPlayers = Array.from({ length: 9 }, (_, index) => ({
            name: `Oyuncu ${index + 1}`, fenerbahceYears: '2004-2006', opponentYears: '2018-?'
        }));
        render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={{ ...analysis, sharedPlayers }} />);
        await userEvent.click(screen.getByRole('button', { name: 'Konyaspor analizini büyüt' }));
        expect(screen.getByText('9 oyuncu, en tanınanlar üstte')).toBeInTheDocument();
        expect(screen.queryByText('Oyuncu 9')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
        expect(screen.getByText('Oyuncu 9')).toBeInTheDocument();
    });

    it('shows the last eleven and the top scorers in the sheet only', async () => {
        const starters = Array.from({ length: 11 }, (_, index) => ({ name: `Ad Soyad${index + 1}`, jersey: String(index + 1), position: '', formationPlace: index + 1 }));
        const extended: OpponentAnalysisData = {
            ...analysis,
            lastLineup: { date: '2026-12-21T17:00Z', opponentName: 'Besiktas', formation: '4-3-3', formationSource: 'espn', starters },
            topScorers: [{ name: 'Mohamed Salah', goals: 11, assists: 4 }]
        };
        const { rerender } = render(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={extended} />);
        expect(screen.queryByText('Son 11’i')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Konyaspor analizini büyüt' }));
        expect(screen.getByText('Beşiktaş maçı, 21 Aralık')).toBeInTheDocument();
        expect(screen.getByText('4-3-3')).toBeInTheDocument();
        expect(screen.getByText('Soyad11')).toBeInTheDocument();
        expect(screen.getByText('Mohamed Salah').closest('li')).toHaveTextContent('11 gol4 asist');

        rerender(<OpponentAnalysis matchId={14000001} kickoffMs={kickoff} preview={{ ...extended, lastLineup: null, topScorers: null }} />);
        expect(screen.queryByText('Son 11’i')).not.toBeInTheDocument();
        expect(screen.queryByText('Gol yükü')).not.toBeInTheDocument();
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
