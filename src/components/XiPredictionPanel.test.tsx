// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import type { Player } from '../types';
import { buildAvailabilityMap } from '../utils/playerAvailability';

let mockUser: User | null = null;
const listeners = new Map<string, (snapshot: { val: () => unknown }) => void>();
const mockSubmit = vi.fn();

vi.mock('../contexts/authContextDef', () => ({
    useAuth: () => ({ user: mockUser, signInWithGoogle: vi.fn() })
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    },
    get: async () => ({ val: () => null })
}));
vi.mock('../services/api', () => ({ submitXiPrediction: (...args: unknown[]) => mockSubmit(...args) }));

const { default: XiPredictionPanel } = await import('./XiPredictionPanel');

const players: Player[] = Array.from({ length: 11 }, (_, index) => ({ id: index + 1, name: `Player ${index + 1}`, position: 'M', number: index + 1 }));
const slots = ['GK', 'RB', 'CB1', 'CB2', 'LB', 'CDM1', 'CDM2', 'RAM', 'CAM', 'LAM', 'ST'];
const match = (kickoffInMs: number) => ({
    id: 14000001,
    startTimestamp: Math.floor((Date.now() + kickoffInMs) / 1000),
    tournament: { name: 'Trendyol Süper Lig', uniqueTournament: { id: 52, name: 'Trendyol Süper Lig' } },
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 3061, name: 'Konyaspor' }
});

describe('XiPredictionPanel', () => {
    beforeEach(() => {
        listeners.clear();
        vi.clearAllMocks();
        mockUser = { uid: 'fan', getIdToken: vi.fn().mockResolvedValue('token') } as unknown as User;
    });

    it('saves the eleven on the pitch for the next match', async () => {
        mockSubmit.mockResolvedValue({ playerIds: [], formation: '4-2-3-1', updatedAt: 1 });
        render(<XiPredictionPanel players={players} slots={slots} formation="4-2-3-1" />);
        act(() => listeners.get('cache/nextMatch')?.({ val: () => match(5 * 3_600_000) }));

        fireEvent.click(await screen.findByRole('button', { name: 'İlk 11 tahmini olarak kaydet' }));
        await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith('14000001', players.map((player) => player.id), '4-2-3-1', slots, 'token'));
        expect(await screen.findByText(/Sahadaki 11 tahmin olarak kayıtlı/)).toBeInTheDocument();
    });

    it('can be updated when only places or the formation changed', async () => {
        const open = { val: () => match(5 * 3_600_000) };
        const { rerender } = render(<XiPredictionPanel players={players} slots={slots} formation="4-2-3-1" />);
        act(() => listeners.get('cache/nextMatch')?.(open));
        const saved = { formation: '4-2-3-1', players: players.map(({ id, name }, index) => ({ id, name, slot: slots[index] })) };
        act(() => listeners.get('predictions/xi/matches/14000001/entries/fan')?.({ val: () => saved }));
        expect(screen.getByRole('button', { name: 'Tahmin kaydedildi' })).toBeDisabled();
        const swapped = ['GK', 'LB', 'CB1', 'CB2', 'RB', ...slots.slice(5)];
        rerender(<XiPredictionPanel players={players} slots={swapped} formation="4-2-3-1" />);
        expect(screen.getByRole('button', { name: 'Tahmini güncelle' })).toBeEnabled();
        rerender(<XiPredictionPanel players={players} slots={slots} formation="4-3-3" />);
        expect(screen.getByRole('button', { name: 'Tahmini güncelle' })).toBeEnabled();
    });

    it('asks for the missing players and locks 75 minutes before kickoff', async () => {
        const { rerender } = render(<XiPredictionPanel players={players.slice(0, 9)} slots={slots} formation="4-2-3-1" />);
        act(() => listeners.get('cache/nextMatch')?.({ val: () => match(5 * 3_600_000) }));
        expect(await screen.findByRole('button', { name: 'İlk 11 için 2 oyuncu daha' })).toBeDisabled();

        rerender(<XiPredictionPanel players={players} slots={slots} formation="4-2-3-1" />);
        act(() => listeners.get('cache/nextMatch')?.({ val: () => match(60 * 60_000) }));
        expect(await screen.findByText(/Tahminler kilitlendi/)).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('warns about a league ban for a league match only', async () => {
        const availability = buildAvailabilityMap([
            { playerId: '1', source: 'squad', name: 'Player 1', status: 'suspended', detail: '', returnDate: '', updatedAt: 1 }
        ]);
        render(<XiPredictionPanel players={players} slots={slots} formation="4-2-3-1" availability={availability} />);
        act(() => listeners.get('cache/nextMatch')?.({ val: () => match(5 * 3_600_000) }));
        expect(await screen.findByText(/Player 1 cezalı/)).toBeInTheDocument();
        act(() => listeners.get('cache/nextMatch')?.({
            val: () => ({ ...match(5 * 3_600_000), tournament: { name: 'UEFA Europa League' } })
        }));
        expect(screen.queryByText(/Player 1 cezalı/)).not.toBeInTheDocument();
    });
});
