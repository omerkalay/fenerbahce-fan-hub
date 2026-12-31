// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';

let mockUser: User | null = null;
const signInWithGoogle = vi.fn(async () => 'success');
type Listener = (snapshot: { val: () => unknown }) => void;
const listeners = new Map<string, Listener[]>();

vi.mock('../contexts/authContextDef', () => ({
    useAuth: () => ({ user: mockUser, loading: false, signInWithGoogle })
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: Listener) => {
        listeners.set(path, [...(listeners.get(path) ?? []), callback]);
        return () => listeners.set(path, (listeners.get(path) ?? []).filter((listener) => listener !== callback));
    }
}));

vi.mock('./ScorePrediction', () => ({
    default: ({ matchData }: { matchData: { id: number } | null }) => <div>{matchData ? `Skor tahmini kartı ${matchData.id}` : 'Son skor sonucu'}</div>
}));
vi.mock('./XiPredictionCard', () => ({
    default: ({ matchData, onOpenBuilder }: { matchData: { id: number } | null; onOpenBuilder?: () => void }) => (
        matchData ? <button type="button" onClick={onOpenBuilder}>İlk 11 kartı</button> : <div>Son İlk 11 sonucu</div>
    )
}));

vi.mock('./RankPredictionCard', () => ({ default: () => <div>Sezon sonu kartı</div> }));

const { default: PredictionLeague } = await import('./PredictionLeague');
const { getCurrentSeasonStartYear } = await import('../utils/seasons');
const { getRecentMonthKeys } = await import('../utils/predictions');

const publish = (path: string, value: unknown) => act(() => listeners.get(path)?.forEach((listener) => listener({ val: () => value })));

const season = getCurrentSeasonStartYear();
const scoreTable = {
    'fan-1': { name: 'Ömer K.', points: 12, exact: 2, outcome: 6, played: 8, streak: 3, bestStreak: 4 },
    'fan-2': { name: 'Ayşe Y.', points: 4, exact: 0, outcome: 4, played: 5, streak: 0, bestStreak: 1 }
};
const xiTable = {
    'fan-2': { name: 'Ayşe Y.', points: 20, correct: 18, perfect: 0, best: 10, played: 2 },
    'fan-1': { name: 'Ömer K.', points: 7, correct: 7, perfect: 0, best: 7, played: 1 }
};

describe('PredictionLeague', () => {
    beforeEach(() => {
        listeners.clear();
        mockUser = { uid: 'fan-1' } as unknown as User;
    });

    it('shows the overall table, badges, streaks and the fan\'s history', async () => {
        render(<PredictionLeague />);
        await waitFor(() => expect(listeners.has(`predictions/xiLeaderboard/${season}`)).toBe(true));
        publish(`predictions/leaderboard/${season}`, scoreTable);
        publish(`predictions/xiLeaderboard/${season}`, xiTable);
        publish('predictions/history/fan-1', {
            m1: { fenerbahce: 2, opponent: 1, actualFenerbahce: 2, actualOpponent: 1, points: 3, exact: true, opponentName: 'Konyaspor', fenerbahceIsHome: true, kickoffAt: 2 },
            m2: { fenerbahce: 1, opponent: 0, actualFenerbahce: 0, actualOpponent: 0, points: 0, exact: false, opponentName: 'Kasımpaşa', fenerbahceIsHome: false, kickoffAt: 1 }
        });
        publish('predictions/xiHistory/fan-1', { m1: { correct: 7, points: 7, opponentName: 'Konyaspor', fenerbahceIsHome: true, kickoffAt: 2 } });

        expect(await screen.findByText('Sıran: 1. · 15,5 puan')).toBeInTheDocument();
        expect(screen.getByTitle('3 maçtır sonucu biliyor')).toHaveTextContent('3');
        expect(screen.getByText('3 maçtır sonucu biliyorsun')).toBeInTheDocument();
        expect(screen.getByText('Kariyer')).toBeInTheDocument();
        expect(screen.getByText('8 maç · 12 puan · 2 tam skor')).toBeInTheDocument();
        expect(screen.getByText('3 tahmin · 10 puan')).toBeInTheDocument();
        expect(screen.getByText(/Skor tahminin 0-1/)).toBeInTheDocument();
        expect(screen.getByText(/İlk 11 tahminin 7\/11 doğru/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /2025\/26/ })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Skor' }));
        expect(await screen.findByText('Sıran: 1. · 12 puan')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Lider' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'İlk 11' }));
        expect(await screen.findByText('Sıran: 2. · 7 puan')).toBeInTheDocument();
        expect(screen.getByText('en iyi 10/11')).toBeInTheDocument();
    });

    it('shows ten fans of a crowded table, the fan\'s own row and the rest on request', async () => {
        const crowd = Object.fromEntries(Array.from({ length: 60 }, (_, index) => [
            `fan-${index === 39 ? 1 : index + 100}`,
            { name: index === 39 ? 'Ömer K.' : `Kişi ${index + 1}.`, points: 100 - index, exact: 0, outcome: 1, played: 1, streak: 0, bestStreak: 0 }
        ]));
        render(<PredictionLeague />);
        await waitFor(() => expect(listeners.has(`predictions/xiLeaderboard/${season}`)).toBe(true));
        publish(`predictions/leaderboard/${season}`, crowd);
        publish(`predictions/xiLeaderboard/${season}`, null);

        expect(await screen.findByText('Kişi 10.')).toBeInTheDocument();
        expect(screen.queryByText('Kişi 11.')).not.toBeInTheDocument();
        expect(screen.getByText('Ömer K.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
        expect(screen.getByText('Kişi 50.')).toBeInTheDocument();
        expect(screen.queryByText('Kişi 51.')).not.toBeInTheDocument();
        expect(screen.getAllByText('Ömer K.')).toHaveLength(1);
    });

    it('adds season-end points to the overall season table and the history', async () => {
        render(<PredictionLeague />);
        await waitFor(() => expect(listeners.has(`predictions/rankLeaderboard/${season}`)).toBe(true));
        publish(`predictions/leaderboard/${season}`, scoreTable);
        publish(`predictions/xiLeaderboard/${season}`, xiTable);
        publish(`predictions/rankLeaderboard/${season}`, { 'fan-1': { name: 'Ömer K.', points: 20 }, 'fan-3': { name: 'Can A.', points: 8 } });
        publish('predictions/history/fan-1', null);
        publish('predictions/rankHistory/fan-1', { '2026-summer': { seasonStartYear: 2026, round: 'summer', rank: 2, actualRank: 2, points: 20, scoredAt: 5 } });

        expect(await screen.findByText('Sıran: 1. · 35,5 puan')).toBeInTheDocument();
        expect(screen.getByText('Can A.')).toBeInTheDocument();
        expect(screen.getByText(/Eylül tahminin 2\./)).toBeInTheDocument();
    });

    it('opens a fan\'s profile from the table without reading their private history', async () => {
        render(<PredictionLeague />);
        await waitFor(() => expect(listeners.has(`predictions/xiLeaderboard/${season}`)).toBe(true));
        publish(`predictions/leaderboard/${season}`, scoreTable);
        publish(`predictions/xiLeaderboard/${season}`, xiTable);
        fireEvent.click(await screen.findByRole('button', { name: /Ayşe Y\./ }));
        publish(`predictions/leaderboard/${season}`, scoreTable);
        publish(`predictions/xiLeaderboard/${season}`, xiTable);
        publish(`predictions/rankLeaderboard/${season}`, null);

        const sheet = screen.getByRole('dialog', { name: 'Ayşe Y.' });
        expect(sheet).toHaveTextContent('Genel sıralamada 2.');
        expect(sheet).toHaveTextContent('%80');
        expect(sheet).toHaveTextContent('Skor tahminlerinden4 puan');
        expect(sheet).toHaveTextContent('İlk 11 tahminlerinden10 puan');
        expect(sheet).not.toHaveTextContent('Sezon sonu tahmininden');
        expect(sheet).toHaveTextContent('Henüz rozet yok');
        expect([...listeners.keys()].filter((path) => /istory\/fan-2|entries/.test(path))).toEqual([]);

        fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('switches to the monthly tables', async () => {
        render(<PredictionLeague />);
        const [currentMonth] = getRecentMonthKeys();
        fireEvent.change(screen.getByLabelText('Tablo dönemi'), { target: { value: currentMonth } });
        await waitFor(() => expect(listeners.has(`predictions/xiMonthly/${currentMonth}`)).toBe(true));
        publish(`predictions/monthly/${currentMonth}`, { 'fan-2': { name: 'Ayşe Y.', points: 3, exact: 1, played: 1 } });
        publish(`predictions/xiMonthly/${currentMonth}`, {});
        expect(await screen.findByText('Ayşe Y.')).toBeInTheDocument();
    });

    it('lets fans predict the next match from the league tab', () => {
        const onOpenBuilder = vi.fn();
        const { rerender } = render(<PredictionLeague />);
        expect(screen.queryByText(/Skor tahmini kartı/)).toBeNull();

        rerender(<PredictionLeague matchData={{ id: 42 } as never} onOpenBuilder={onOpenBuilder} />);
        expect(screen.getByText('Skor tahmini kartı 42')).toBeTruthy();
        fireEvent.click(screen.getByText('İlk 11 kartı'));
        expect(onOpenBuilder).toHaveBeenCalledTimes(1);
    });

    it('explains both games at the top of the page', () => {
        render(<PredictionLeague matchData={{ id: 42 } as never} />);
        const howTo = screen.getByRole('button', { name: 'Nasıl oynanır?' });
        const order = [howTo, ...['Son skor sonucu', 'Son İlk 11 sonucu', 'Skor tahmini kartı 42', 'İlk 11 kartı'].map((text) => screen.getByText(text))];
        order.slice(1).forEach((card, index) => {
            expect(order[index].compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        });
        fireEvent.click(howTo);
        expect(screen.getByText(/ilk düdükle tahminler kilitlenir/)).toBeInTheDocument();
        expect(screen.getByText(/9 ya da 10 doğruya \+2/)).toBeInTheDocument();
    });

    it('lets a signed-out fan sign in right from the table', async () => {
        mockUser = null;
        render(<PredictionLeague />);
        await waitFor(() => expect(listeners.has(`predictions/xiLeaderboard/${season}`)).toBe(true));
        publish(`predictions/leaderboard/${season}`, scoreTable);
        publish(`predictions/xiLeaderboard/${season}`, xiTable);

        fireEvent.click(screen.getByRole('button', { name: 'Sıranı görmek için giriş yap' }));
        fireEvent.click(await screen.findByRole('button', { name: /Google ile Giriş Yap/ }));
        await waitFor(() => expect(screen.queryByRole('button', { name: /Google ile Giriş Yap/ })).toBeNull());
        expect(signInWithGoogle).toHaveBeenCalledOnce();
    });
});
