// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import type { MatchData } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

let mockUser: User | null = null;
const listeners = new Map<string, (snapshot: { val: () => unknown; exists: () => boolean }) => void>();
const stored = new Map<string, unknown>();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user: mockUser }) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown; exists: () => boolean }) => void) => {
        listeners.set(path, callback);
        if (path.includes('/entries/') && !path.includes('broken')) callback({ val: () => stored.get(path) ?? null, exists: () => stored.has(path) });
        return vi.fn();
    },
    get: async (path: string) => ({ val: () => stored.get(path) ?? null, exists: () => stored.has(path) })
}));

vi.mock('../services/api', () => ({
    fetchPlayerDirectory: async () => names.map((name, index) => ({ id: index + 1, name, number: index + 1, position: 'M' }))
}));

// The last three are not in the fan's eleven.
const names = ['Ederson', 'Mert Müldür', 'Milan Škriniar', 'Nathan Aké', 'Archie Brown', 'Fred', 'İsmail Yüksek',
    'Mason Greenwood', 'Marco Asensio', 'Kerem Aktürkoğlu', 'Vedat Muriqi', 'Nélson Semedo', 'Oğuz Aydın', 'Levent Mercan', 'Anderson Talisca'];
const eleven = { formation: '4-2-3-1', players: names.slice(0, 11).map((name, index) => ({ id: index + 1, name, number: index + 1 })) };
const starters = (ids: number[]) => ids.map((id) => ({ id, name: names[id - 1] }));
const SEASON = getCurrentSeasonStartYear();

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
        render(<XiPredictionCard matchData={null} />);
        await waitFor(() => expect(listeners.has('predictions/xi/latest')).toBe(true));
        act(() => listeners.get('predictions/xi/latest')?.({ val: () => '13999999', exists: () => true }));
        expect(await screen.findByText('+11 puan')).toBeInTheDocument();
        expect(screen.getByText('11 oyuncudan 9’unu bildin')).toBeInTheDocument();
        expect(screen.getByText('Fenerbahçe - Kasımpaşa')).toBeInTheDocument();
        expect(screen.getByText(/ortalama 7,4 doğru · 1 kişi 11'de 11/)).toBeInTheDocument();
    });

    const announce = async (picks: unknown) => {
        stored.set('predictions/xi/matches/14000001/entries/fan', eleven);
        render(<XiPredictionCard matchData={match(50 * 60_000)} showResult={false} />);
        expect(await screen.findByText(/Tahminin kilitlendi/)).toBeInTheDocument();
        const path = `cache/xiPicks/${SEASON}/14000001`;
        await waitFor(() => expect(listeners.has(path)).toBe(true));
        act(() => listeners.get(path)?.({ val: () => picks, exists: () => true }));
    };

    it('shows how the eleven did once the lineup is out, and opens it on the pitch', async () => {
        await announce({ predictions: 14, picks: { 1: 14, 2: 5, 12: 9 }, starters: starters([1, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13]) });
        const card = await screen.findByRole('button', { name: /11 oyuncudan 9’unu bildin/ });
        expect(card).toHaveTextContent('+11 puan');
        expect(card).toHaveTextContent('Başlamadı: Müldür, Aktürkoğlu');
        expect(card).toHaveTextContent('Sende yoktu: Semedo, Aydın');
        fireEvent.click(card);
        const sheet = screen.getByRole('dialog', { name: 'İlk 11 tahminin' });
        expect(sheet).toHaveTextContent('Ederson%100');
        expect(sheet).toHaveTextContent('Nélson Semedo%64');
    });

    it('follows a prediction changed on another device, and never shows the eleven of the account before', async () => {
        const all = starters([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
        stored.set('predictions/xi/matches/14000001/entries/fan', eleven);
        const props = { matchData: match(50 * 60_000), showResult: false };
        const { rerender } = render(<XiPredictionCard {...props} />);
        const path = `cache/xiPicks/${SEASON}/14000001`;
        await waitFor(() => expect(listeners.has(path)).toBe(true));
        act(() => listeners.get(path)?.({ val: () => ({ predictions: 1, starters: all }), exists: () => true }));
        expect(await screen.findByRole('button', { name: /hepsini bildin/ })).toBeInTheDocument();

        const changed = { ...eleven, players: [...eleven.players.slice(0, 10), { id: 15, name: 'Anderson Talisca', number: 15 }] };
        act(() => listeners.get('predictions/xi/matches/14000001/entries/fan')?.({ val: () => changed, exists: () => true }));
        expect(screen.getByRole('button', { name: /11 oyuncudan 10’unu bildin/ })).toBeInTheDocument();

        mockUser = { uid: 'broken' } as unknown as User;
        rerender(<XiPredictionCard {...props} />);
        expect(screen.queryByRole('button', { name: /bildin/ })).not.toBeInTheDocument();
    });

    it('leaves the names out when four or more are wrong, and percentages while few predicted', async () => {
        await announce({ predictions: 3, starters: starters([1, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15]) });
        const card = await screen.findByRole('button', { name: /11 oyuncudan 7’sini bildin/ });
        expect(card).not.toHaveTextContent('Başlamadı');
        fireEvent.click(card);
        expect(screen.getByRole('dialog')).not.toHaveTextContent('%');
    });
});
