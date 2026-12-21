// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';

let mockUser: User | null = null;
type Listener = (snapshot: { val: () => unknown }) => void;
const listeners = new Map<string, Listener[]>();

vi.mock('../contexts/authContextDef', () => ({
    useAuth: () => ({ user: mockUser })
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, [...(listeners.get(path) ?? []), callback]);
        return vi.fn();
    }
}));

const { default: PredictionLeague } = await import('./PredictionLeague');
const { getCurrentSeasonStartYear } = await import('../utils/seasons');
const { getRecentMonthKeys, formatMonthKey } = await import('../utils/predictions');

const publish = (path: string, value: unknown) => act(() => listeners.get(path)?.forEach((listener) => listener({ val: () => value })));

describe('PredictionLeague', () => {
    beforeEach(() => {
        listeners.clear();
        mockUser = { uid: 'fan-1' } as unknown as User;
    });

    it('shows the season table with badges, streaks and the fan\'s own badges and history', async () => {
        render(<PredictionLeague />);
        const season = getCurrentSeasonStartYear();
        await waitFor(() => expect(listeners.has(`predictions/leaderboard/${season}`)).toBe(true));
        publish(`predictions/leaderboard/${season}`, {
            'fan-1': { name: 'Ömer K.', points: 12, exact: 2, outcome: 6, played: 8, streak: 3, bestStreak: 4 },
            'fan-2': { name: 'Ayşe Y.', points: 4, exact: 0, outcome: 4, played: 5, streak: 0, bestStreak: 1 }
        });
        publish('predictions/history/fan-1', {
            m1: { fenerbahce: 2, opponent: 1, actualFenerbahce: 2, actualOpponent: 1, points: 3, exact: true, opponentName: 'Konyaspor', fenerbahceIsHome: true, kickoffAt: 2 },
            m2: { fenerbahce: 1, opponent: 0, actualFenerbahce: 0, actualOpponent: 0, points: 0, exact: false, opponentName: 'Kasımpaşa', fenerbahceIsHome: false, kickoffAt: 1 }
        });

        expect(await screen.findByText('Sıran: 1. · 12 puan')).toBeInTheDocument();
        expect(screen.getByTitle('3 maçtır sonucu biliyor')).toHaveTextContent('3');
        expect(screen.getByRole('img', { name: 'Lider' })).toBeInTheDocument();
        expect(screen.getByText('Rozetlerin')).toBeInTheDocument();
        expect(screen.getByText('3 maçtır sonucu biliyorsun')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /2025\/26/ })).not.toBeInTheDocument();
        expect(screen.getByText('KARİYER')).toBeInTheDocument();
        expect(screen.getByText('8 maç · 12 puan · 2 tam skor')).toBeInTheDocument();
        expect(screen.getByText('Şampiyon')).toBeInTheDocument();
        expect(screen.getByText('Tahminlerim')).toBeInTheDocument();
        expect(screen.getByText('2 maç · 3 puan')).toBeInTheDocument();
        expect(screen.getByText(/Tahminin 0-1/)).toBeInTheDocument();
    });

    it('switches to the monthly table', async () => {
        render(<PredictionLeague />);
        const [currentMonth] = getRecentMonthKeys();
        fireEvent.click(screen.getByRole('tab', { name: formatMonthKey(currentMonth) }));
        await waitFor(() => expect(listeners.has(`predictions/monthly/${currentMonth}`)).toBe(true));
        publish(`predictions/monthly/${currentMonth}`, { 'fan-2': { name: 'Ayşe Y.', points: 3, exact: 1, played: 1 } });
        expect(await screen.findByText('Ayşe Y.')).toBeInTheDocument();
    });

    it('explains how the league works', () => {
        render(<PredictionLeague />);
        fireEvent.click(screen.getByRole('button', { name: 'Nasıl oynanır?' }));
        expect(screen.getByText(/İlk düdükle tahminler kilitlenir/)).toBeInTheDocument();
    });
});
