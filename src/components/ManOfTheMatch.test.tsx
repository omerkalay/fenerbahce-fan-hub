// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import type { MotmBallot } from '../types';

let mockUser: User | null = null;
const listeners = new Map<string, (snapshot: { val: () => unknown }) => void>();
const mockGet = vi.fn();
const mockSubmitMotmVote = vi.fn();

vi.mock('../contexts/authContextDef', () => ({
    useAuth: () => ({ user: mockUser, loading: false, signInWithGoogle: vi.fn() })
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    },
    get: (...args: unknown[]) => mockGet(...args)
}));
vi.mock('../services/api', () => ({
    fetchSquad: vi.fn().mockResolvedValue([]),
    submitMotmVote: (...args: unknown[]) => mockSubmitMotmVote(...args)
}));

const { default: ManOfTheMatch } = await import('./ManOfTheMatch');

const candidate = (key: string, name: string, extra = {}) => ({
    key, name, jersey: key, goals: 0, assists: 0, yellowCards: 0, redCards: 0, ...extra
});

const ballot = (overrides: Partial<MotmBallot> = {}): MotmBallot => ({
    matchId: '700001',
    opponentName: 'Kasımpaşa',
    fenerbahceIsHome: false,
    score: { fenerbahce: '3', opponent: '1' },
    kickoffAt: Date.now() - 3 * 60 * 60 * 1000,
    opensAt: Date.now() - 60 * 60 * 1000,
    closesAt: Date.now() + 20 * 60 * 60 * 1000,
    candidates: [
        candidate('9', 'Striker Nine', { goals: 2, rating: 8.8 }),
        candidate('7', 'Winger Seven', { assists: 1, rating: 8.1 }),
        candidate('20', 'Sub Twenty', { goals: 1, rating: 7.6 }),
        candidate('4', 'Back Four', { rating: 7.4 }),
        candidate('1', 'Keeper One', { rating: 6.9 })
    ],
    featuredKeys: ['9', '7', '20', '4'],
    featuredBy: 'rating',
    ...overrides
});

const publish = (path: string, value: unknown) => listeners.get(path)?.({ val: () => value });

describe('ManOfTheMatch', () => {
    beforeEach(() => {
        listeners.clear();
        vi.clearAllMocks();
        mockUser = null;
    });

    const renderWithBallot = (value: MotmBallot, hideAfterMs: number | null = null) => {
        render(<ManOfTheMatch hideAfterMs={hideAfterMs} />);
        act(() => publish('motm/current', value.matchId));
        act(() => {
            publish(`motm/matches/${value.matchId}/ballot`, value);
            publish(`motm/matches/${value.matchId}/ballotState/votes`, { 9: 3, 7: 1 });
        });
    };

    it('shows four featured players and keeps the rest behind a toggle', async () => {
        renderWithBallot(ballot());
        expect(await screen.findByText('Maçın Oyuncusu')).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: /için oy ver/ })).toHaveLength(4);
        expect(screen.getByText(/Kasımpaşa 1-3 Fenerbahçe/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Diğer oyuncular (1)' }));
        expect(screen.getAllByRole('button', { name: /için oy ver/ })).toHaveLength(5);
    });

    it('asks a signed-out fan to sign in instead of voting', async () => {
        renderWithBallot(ballot());
        fireEvent.click(await screen.findByRole('button', { name: 'Striker Nine için oy ver' }));
        expect(mockSubmitMotmVote).not.toHaveBeenCalled();
    });

    it('submits a signed-in vote and shows the results', async () => {
        mockUser = { uid: 'fan-1', getIdToken: vi.fn().mockResolvedValue('token') } as unknown as User;
        mockGet.mockResolvedValue({ exists: () => false });
        mockSubmitMotmVote.mockResolvedValue({ alreadyVoted: false, userVote: '7', votes: { 9: 3, 7: 2 } });
        renderWithBallot(ballot());

        fireEvent.click(await screen.findByRole('button', { name: 'Winger Seven için oy ver' }));
        await waitFor(() => expect(mockSubmitMotmVote).toHaveBeenCalledWith('700001', '7', 'token'));
        expect(await screen.findByText('Oyunuz kullanıldı')).toBeInTheDocument();
        expect(screen.getByText('%60')).toBeInTheDocument();
        expect(screen.getByText('%40')).toBeInTheDocument();
    });

    it('lists every player when nothing is featured', async () => {
        renderWithBallot(ballot({ featuredKeys: [], featuredBy: 'contributions' }));
        expect(await screen.findAllByRole('button', { name: /için oy ver/ })).toHaveLength(5);
        expect(screen.queryByRole('button', { name: /Diğer oyuncular/ })).not.toBeInTheDocument();
    });

    it('shows the winner after closing until the next match kicks off', async () => {
        const closed = ballot({ closesAt: Date.now() - 1000 });
        renderWithBallot(closed, Date.now() + 2 * 24 * 60 * 60 * 1000);
        expect(await screen.findByText('Maçın oyuncusu: Striker Nine')).toBeInTheDocument();
    });

    it('hides a closed ballot once the next match has started', () => {
        const closed = ballot({ closesAt: Date.now() - 1000 });
        renderWithBallot(closed, Date.now() - 1000);
        expect(screen.queryByText('Maçın Oyuncusu')).not.toBeInTheDocument();
    });

    it('shows the recorded winner and their season count', async () => {
        const closed = ballot({ closesAt: Date.now() - 1000 });
        renderWithBallot(closed, Date.now() + 2 * 24 * 60 * 60 * 1000);
        act(() => publish('motm/matches/700001/result', {
            winnerKey: '7', winnerName: 'Winger Seven', totalVotes: 4, seasonStartYear: 2026, seasonCount: 3
        }));
        expect(await screen.findByText('Maçın oyuncusu: Winger Seven · bu sezon 3. kez')).toBeInTheDocument();
    });
});
