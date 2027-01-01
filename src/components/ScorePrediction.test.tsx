// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import type { MatchData } from '../types';

let mockUser: User | null = null;
let mockAuthLoading = false;
const listeners = new Map<string, (snapshot: { val: () => unknown; exists: () => boolean }) => void>();
const stored = new Map<string, unknown>();
const mockSubmit = vi.fn();

vi.mock('../contexts/authContextDef', () => ({
    useAuth: () => ({ user: mockUser, loading: mockAuthLoading, signInWithGoogle: vi.fn() })
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown; exists: () => boolean }) => void) => {
        listeners.set(path, callback);
        if (stored.has(path)) callback({ val: () => stored.get(path), exists: () => true });
        return vi.fn();
    },
    get: async (path: string) => ({ val: () => stored.get(path) ?? null, exists: () => stored.has(path) })
}));
vi.mock('../services/api', () => ({
    BACKEND_URL: 'https://api.test',
    submitScorePrediction: (...args: unknown[]) => mockSubmit(...args)
}));

const { default: ScorePrediction } = await import('./ScorePrediction');

const publish = (path: string, value: unknown) => act(() => listeners.get(path)?.({ val: () => value, exists: () => value != null }));

const match = (overrides: Partial<MatchData> = {}): MatchData => ({
    id: 14000001,
    startTimestamp: Math.floor((Date.now() + 2 * 60 * 60 * 1000) / 1000),
    tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { id: 52, name: 'Trendyol Süper Lig' } },
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 3061, name: 'Konyaspor' },
    ...overrides
} as MatchData);

describe('ScorePrediction', () => {
    beforeEach(() => {
        listeners.clear();
        stored.clear();
        vi.clearAllMocks();
        mockUser = null;
        mockAuthLoading = false;
    });

    it('takes its place while the account is still being read', () => {
        mockAuthLoading = true;
        render(<ScorePrediction matchData={match()} />);
        expect(screen.getByRole('button', { name: 'Tahmin et' })).toBeDisabled();
        expect(screen.queryByText('Tahmin için giriş yap')).not.toBeInTheDocument();
    });

    it('lets a signed-in fan set a score with the counters and save it', async () => {
        mockUser = { uid: 'fan-1', getIdToken: vi.fn().mockResolvedValue('token') } as unknown as User;
        mockSubmit.mockResolvedValue({ fenerbahce: 2, opponent: 1, updatedAt: 1 });
        render(<ScorePrediction matchData={match()} />);

        fireEvent.click(await screen.findByRole('button', { name: 'Fenerbahçe golünü artır' }));
        fireEvent.click(screen.getByRole('button', { name: 'Konyaspor golünü artır' }));
        fireEvent.click(screen.getByRole('button', { name: 'Tahmin et' }));

        await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith('14000001', 2, 1, 'token'));
        expect(await screen.findByText(/Tahminin 2-1 · Maç başına kadar değiştirebilirsin/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Tahmin kaydedildi/ })).toBeDisabled();
    });

    it('saves the goals for the right side when Fenerbahçe plays away', async () => {
        mockUser = { uid: 'fan-1', getIdToken: vi.fn().mockResolvedValue('token') } as unknown as User;
        mockSubmit.mockResolvedValue({ fenerbahce: 2, opponent: 0, updatedAt: 1 });
        const { homeTeam, awayTeam } = match();
        render(<ScorePrediction matchData={match({ homeTeam: awayTeam, awayTeam: homeTeam })} />);

        fireEvent.click(await screen.findByRole('button', { name: 'Fenerbahçe golünü artır' }));
        fireEvent.click(screen.getByRole('button', { name: 'Tahmin et' }));

        await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith('14000001', 2, 0, 'token'));
        expect(await screen.findByText(/Tahminin 0-2/)).toBeInTheDocument();
    });

    it('does not submit for a signed-out fan', async () => {
        render(<ScorePrediction matchData={match()} />);
        fireEvent.click(await screen.findByRole('button', { name: 'Tahmin et' }));
        expect(mockSubmit).not.toHaveBeenCalled();
    });

    it('is offered for cup matches', () => {
        render(<ScorePrediction matchData={match({ tournament: { name: 'Türkiye Kupası', uniqueTournament: { id: 96, name: 'Türkiye Kupası' } } } as Partial<MatchData>)} />);
        expect(screen.getByText('Skor Tahmini')).toBeInTheDocument();
    });

    it.each([
        { fenerbahce: 3, opponent: 1, points: 3, verdict: 'Tam bildin' },
        { fenerbahce: 1, opponent: 0, points: 1, verdict: 'Sonucu bildin' },
        { fenerbahce: 1, opponent: 1, points: 0, verdict: 'Tutmadı' }
    ])('shows $points points as "$verdict" for a day after kickoff', async ({ verdict, ...prediction }) => {
        mockUser = { uid: 'fan-1', getIdToken: vi.fn() } as unknown as User;
        const kickoffAt = Date.now() - 3 * 60 * 60 * 1000;
        stored.set('predictions/matches/13999999/meta', { matchId: '13999999', kickoffAt, opponentName: 'Kasımpaşa', fenerbahceIsHome: false, seasonStartYear: 2026 });
        stored.set('predictions/matches/13999999/result', { fenerbahce: 3, opponent: 1, predictions: 40, exact: 4, outcome: 20 });
        stored.set('predictions/matches/13999999/entries/fan-1', prediction);
        render(<ScorePrediction matchData={match()} />);
        publish('predictions/latest', '13999999');

        expect(await screen.findByText(`+${prediction.points} puan`)).toBeInTheDocument();
        expect(screen.getByText(verdict)).toBeInTheDocument();
        // The teams stand in the order of the score.
        expect(screen.getByText('Kasımpaşa - Fenerbahçe')).toBeInTheDocument();
        expect(screen.getByText('1-3', { selector: 'p:nth-child(2) span' })).toBeInTheDocument();
        expect(screen.getByText(/40 tahmin · 4 tam skor/)).toBeInTheDocument();
    });

    it('follows a result that is corrected after the whistle', async () => {
        mockUser = { uid: 'fan-1' } as User;
        const root = 'predictions/matches/77';
        stored.set(`${root}/meta`, { kickoffAt: Date.now() - 2 * 60 * 60 * 1000, opponentName: 'Trabzonspor', fenerbahceIsHome: false });
        stored.set(`${root}/result`, { fenerbahce: 1, opponent: 0, predictions: 2, exact: 0 });
        stored.set(`${root}/entries/fan-1`, { fenerbahce: 2, opponent: 0, points: 1 });
        render(<ScorePrediction matchData={match()} />);
        publish('predictions/latest', '77');
        expect(await screen.findByText('+1 puan')).toBeInTheDocument();

        publish(`${root}/result`, { fenerbahce: 2, opponent: 0, predictions: 2, exact: 1 });
        publish(`${root}/entries/fan-1`, { fenerbahce: 2, opponent: 0, points: 3 });
        expect(screen.getByText('+3 puan')).toBeInTheDocument();
        expect(screen.getByText('0-2', { selector: 'p:nth-child(2) span' })).toBeInTheDocument();
    });

    it('shows how fans predicted once the match kicks off', async () => {
        render(<ScorePrediction matchData={match({ startTimestamp: Math.floor((Date.now() - 10 * 60 * 1000) / 1000) })} />);
        await waitFor(() => expect(listeners.has('predictions/matches/14000001/distribution')).toBe(true));
        publish('predictions/matches/14000001/distribution', {
            total: 10, fenerbahce: 7, draw: 2, opponent: 1,
            topScores: [{ fenerbahce: 2, opponent: 0, count: 4 }, { fenerbahce: 1, opponent: 0, count: 2 }]
        });

        expect(await screen.findByText('Taraftar ne dedi?')).toBeInTheDocument();
        expect(screen.getByText('%70')).toBeInTheDocument();
        expect(screen.getByText('%20')).toBeInTheDocument();
        expect(screen.getByText('2-0')).toBeInTheDocument();
        expect(screen.getByText('4 kişi')).toBeInTheDocument();
        expect(screen.getByText(/Tahminler kilitlendi/)).toBeInTheDocument();
    });

    it('says predictions are about 90 minutes and shows how extra time ended', async () => {
        mockUser = { uid: 'fan-1' } as User;
        const root = 'predictions/matches/77';
        stored.set(`${root}/meta`, { kickoffAt: Date.now() - 3 * 60 * 60 * 1000, opponentName: 'Lille', fenerbahceIsHome: true });
        stored.set(`${root}/result`, { fenerbahce: 1, opponent: 0, extraTimeScore: { fenerbahce: 1, opponent: 1 }, predictions: 2, exact: 1 });
        stored.set(`${root}/entries/fan-1`, { fenerbahce: 1, opponent: 0, points: 3 });
        render(<ScorePrediction matchData={match()} />);
        expect(screen.getByText('90 dakika sonucu')).toBeInTheDocument();

        publish('predictions/latest', '77');
        expect(await screen.findByText('Uzatma sonunda 1-1')).toBeInTheDocument();
        expect(screen.getByText('Tam bildin')).toBeInTheDocument();
    });

    it('explains the game from the prediction card', async () => {
        render(<ScorePrediction matchData={match()} />);
        fireEvent.click(await screen.findByRole('button', { name: 'Nasıl oynanır?' }));
        expect(screen.getByText(/Tam skoru bilirsen 3 puan/)).toBeInTheDocument();
    });

    it('hides the score of the last fan from another account but keeps it when signing in', async () => {
        const counter = () => screen.getByRole('button', { name: 'Fenerbahçe golünü azalt' }).nextElementSibling?.textContent;
        stored.set('predictions/matches/14000001/entries/fan-1', { fenerbahce: 4, opponent: 2 });
        const view = render(<ScorePrediction matchData={match()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Fenerbahçe golünü artır' }));
        mockUser = { uid: 'fan-3' } as User;
        view.rerender(<ScorePrediction matchData={match()} />);
        await act(async () => {});
        expect(counter()).toBe('2');

        mockUser = { uid: 'fan-1' } as User;
        view.rerender(<ScorePrediction matchData={match()} />);
        await waitFor(() => expect(counter()).toBe('4'));
        mockUser = { uid: 'fan-2' } as User;
        view.rerender(<ScorePrediction matchData={match()} />);
        await act(async () => {});
        expect(counter()).toBe('1');
        expect(screen.getByRole('button', { name: 'Tahmin et' })).toBeEnabled();
    });

    it('keeps a score that is not saved yet when the page is left and opened again', async () => {
        mockUser = { uid: 'fan-1', getIdToken: vi.fn() } as unknown as User;
        stored.set('predictions/matches/14000001/entries/fan-1', { fenerbahce: 2, opponent: 1 });
        const page = (mode: 'visible' | 'hidden', matchData = match()) => <Activity mode={mode}><ScorePrediction matchData={matchData} /></Activity>;
        const { rerender } = render(page('visible'));
        expect(await screen.findByRole('button', { name: /Tahmin kaydedildi/ })).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Fenerbahçe golünü artır' }));

        rerender(page('hidden'));
        rerender(page('visible'));
        await act(async () => {});
        expect(screen.getByRole('button', { name: 'Tahmini güncelle' })).toBeEnabled();
        mockSubmit.mockResolvedValue({ fenerbahce: 3, opponent: 1, updatedAt: 1 });
        fireEvent.click(screen.getByRole('button', { name: 'Tahmini güncelle' }));
        await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith('14000001', 3, 1, undefined));

        // The next match starts clean.
        rerender(page('visible', match({ id: 14000002 })));
        expect(await screen.findByRole('button', { name: 'Tahmin et' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Fenerbahçe golünü azalt' }).nextElementSibling).toHaveTextContent('1');
    });

    it('has nothing to update once the saved score is picked again', async () => {
        mockUser = { uid: 'fan-1', getIdToken: vi.fn() } as unknown as User;
        stored.set('predictions/matches/14000001/entries/fan-1', { fenerbahce: 3, opponent: 1 });
        render(<ScorePrediction matchData={match()} />);
        await screen.findByRole('button', { name: /Tahmin kaydedildi/ });
        fireEvent.click(screen.getByRole('button', { name: 'Fenerbahçe golünü artır' }));
        expect(screen.getByRole('button', { name: 'Tahmini güncelle' })).toBeEnabled();
        fireEvent.click(screen.getByRole('button', { name: 'Fenerbahçe golünü azalt' }));
        expect(screen.getByRole('button', { name: /Tahmin kaydedildi/ })).toBeDisabled();
    });
});
