// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';

let mockUser: User | null = null;
let data: Record<string, unknown> = {};
const submitRankPrediction = vi.fn();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user: mockUser, loading: false, signInWithGoogle: vi.fn() }) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        callback({ val: () => data[path] ?? null });
        return () => undefined;
    }
}));
vi.mock('../services/api', () => ({ submitRankPrediction: (...args: unknown[]) => submitRankPrediction(...args) }));

const { default: RankPredictionCard } = await import('./RankPredictionCard');
const winter = 'predictions/rank/2026/rounds/winter';
const showAt = (iso: string) => {
    vi.setSystemTime(new Date(iso));
    return render(<RankPredictionCard />);
};

describe('RankPredictionCard', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        mockUser = { uid: 'fan', getIdToken: async () => 'token' } as unknown as User;
        data = {};
        submitRankPrediction.mockReset().mockResolvedValue(3);
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('stays hidden before the round opens', () => {
        const { container } = showAt('2027-02-14T12:00:00Z');
        expect(container).toBeEmptyDOMElement();
    });

    it('offers every place in the table and saves the chosen one', async () => {
        data['cache/dataSnapshots/2026/standings/data/rows'] = Array.from({ length: 19 }, (_, index) => ({ rank: index + 1, matches: 22, team: { id: index === 5 ? '436' : String(index) } }));
        showAt('2027-02-16T12:00:00Z');
        expect(screen.getAllByRole('radio')).toHaveLength(19);
        expect(screen.getByText('28 Şubat gecesine kadar açık')).toBeInTheDocument();
        expect(screen.getByText(/Şu an 6\. sırada.*Doğru sıra 10, bir sıra farkla 4 puan/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('radio', { name: '3. sıra' }));
        await act(async () => fireEvent.click(screen.getByRole('button', { name: '3. oluruz' })));
        await waitFor(() => expect(submitRankPrediction).toHaveBeenCalledWith(3, 'token'));
    });

    it('shows the saved answer with a way to change it', () => {
        data[`${winter}/entries/fan`] = { rank: 2 };
        showAt('2027-02-16T12:00:00Z');
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
        fireEvent.click(screen.getByRole('button', { name: 'Değiştir' }));
        expect(screen.getByRole('radio', { name: '2. sıra' })).toBeChecked();
    });

    it('asks signed-out fans to sign in', () => {
        mockUser = null;
        showAt('2027-02-16T12:00:00Z');
        fireEvent.click(screen.getByRole('radio', { name: '1. sıra' }));
        fireEvent.click(screen.getByRole('button', { name: '1. oluruz' }));
        expect(screen.getByText('Tahmin için giriş yap')).toBeInTheDocument();
        expect(submitRankPrediction).not.toHaveBeenCalled();
    });

    it('keeps the answers in view after closing and shows the points at the end', () => {
        data['predictions/rank/2026/rounds/summer/entries/fan'] = { rank: 1 };
        data[`${winter}/entries/fan`] = { rank: 2 };
        data[`${winter}/distribution`] = { total: 4, picks: [null, 1, 3] };
        showAt('2027-04-01T12:00:00Z');
        expect(screen.getByText('Eylül tahminin 1. · Şubat tahminin 2.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { expanded: false }));
        expect(screen.getByText('%75')).toBeInTheDocument();
        cleanup();

        data['predictions/rank/2026/rounds/summer/entries/fan'] = { rank: 1, points: 8 };
        data[`${winter}/entries/fan`] = { rank: 2, points: 10 };
        data['predictions/rank/2026/result'] = { rank: 2 };
        showAt('2027-05-25T12:00:00Z');
        expect(screen.getByText('Fenerbahçe ligi 2. bitirdi')).toBeInTheDocument();
        expect(screen.getByText('+18 puan')).toBeInTheDocument();
    });
});
