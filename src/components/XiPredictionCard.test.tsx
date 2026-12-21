// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import type { MatchData } from '../types';

let mockUser: User | null = null;
const listeners = new Map<string, (snapshot: { val: () => unknown; exists: () => boolean }) => void>();
const stored = new Map<string, unknown>();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user: mockUser }) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown; exists: () => boolean }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    },
    get: async (path: string) => ({ val: () => stored.get(path) ?? null, exists: () => stored.has(path) })
}));

const { default: XiPredictionCard } = await import('./XiPredictionCard');

const match = (kickoffInMs: number): MatchData => ({
    id: 14000001,
    startTimestamp: Math.floor((Date.now() + kickoffInMs) / 1000),
    tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { id: 52, name: 'Trendyol Süper Lig' } },
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 3061, name: 'Konyaspor' }
} as MatchData);

describe('XiPredictionCard', () => {
    beforeEach(() => {
        listeners.clear();
        stored.clear();
        mockUser = { uid: 'fan' } as unknown as User;
    });

    it('opens the builder before the lock', async () => {
        const onOpenBuilder = vi.fn();
        render(<XiPredictionCard matchData={match(5 * 3_600_000)} onOpenBuilder={onOpenBuilder} />);
        act(() => listeners.get('predictions/xi/matches/14000001/count')?.({ val: () => 4, exists: () => true }));
        fireEvent.click(await screen.findByRole('button', { name: /Kadro Kur'da 11'ini diz ve kaydet.*4 kişi tahmin etti/ }));
        expect(onOpenBuilder).toHaveBeenCalled();
    });

    it('shows the last scored result for a day', async () => {
        const kickoffAt = Date.now() - 3 * 3_600_000;
        stored.set('predictions/xi/matches/13999999/meta', { matchId: '13999999', kickoffAt, opponentName: 'Kasımpaşa', fenerbahceIsHome: true, lockAt: 0, seasonStartYear: 2026 });
        stored.set('predictions/xi/matches/13999999/result', { predictions: 12, perfect: 1, averageCorrect: 7.4, scoredAt: 1 });
        stored.set('predictions/xi/matches/13999999/entries/fan', { players: [], correct: 9, points: 11 });
        render(<XiPredictionCard matchData={match(5 * 3_600_000)} />);
        await waitFor(() => expect(listeners.has('predictions/xi/latest')).toBe(true));
        act(() => listeners.get('predictions/xi/latest')?.({ val: () => '13999999', exists: () => true }));
        expect(await screen.findByText('+11 puan')).toBeInTheDocument();
        expect(screen.getByText(/9\/11 doğru/)).toBeInTheDocument();
        expect(screen.getByText(/ortalama 7,4 doğru · 1 kişi 11'de 11/)).toBeInTheDocument();
    });
});
