// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { MatchData } from '../types';

let user: { getIdToken: () => Promise<string> } | null = null;
let publish: ((snapshot: { val: () => unknown }) => void) | null = null;
const submit = vi.fn();
const unsubscribe = vi.fn();
const mockGet = vi.fn();
const mockEndBefore = vi.fn();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user, signInWithGoogle: vi.fn() }) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    query: (path: string) => path,
    endBefore: (key: string) => mockEndBefore(key),
    get: () => mockGet(),
    orderByKey: vi.fn(),
    limitToLast: vi.fn(),
    onValue: (_path: string, callback: typeof publish) => {
        publish = callback;
        return unsubscribe;
    }
}));
vi.mock('../services/api', () => ({ submitMatchReaction: (...args: unknown[]) => submit(...args) }));

const { default: MatchReactions } = await import('./MatchReactions');

const match = { id: 77, startTimestamp: Date.now() / 1000 - 1800 } as MatchData;
const show = (state: 'in' | 'checking' = 'in') => render(
    <MatchReactions matchData={match} liveMatchState={state} liveMatchData={null} />
);

describe('MatchReactions', () => {
    beforeEach(() => {
        user = null;
        publish = null;
        vi.clearAllMocks();
    });

    it('takes no space and opens no connection outside a match', () => {
        const { container } = show('checking');
        expect(container).toBeEmptyDOMElement();
        expect(publish).toBeNull();
    });

    it('shows the live stream to signed-out fans and asks them to sign in to send', () => {
        show();
        act(() => publish?.({ val: () => ({ a: { reaction: 'penalty', name: 'Ali K.', at: 1, minute: "30'" } }) }));
        expect(screen.getByRole('list')).toHaveTextContent("Ali K.· 30'Penaltı!");
        fireEvent.click(screen.getByRole('button', { name: 'Gooool!' }));
        expect(screen.getByText('Tepki göndermek için giriş yap', { selector: 'h3' })).toBeInTheDocument();
        expect(submit).not.toHaveBeenCalled();
    });

    it('sends a reaction and waits before the next one', async () => {
        user = { getIdToken: async () => 'token' };
        submit.mockResolvedValue(10_000);
        show();
        fireEvent.click(screen.getByRole('button', { name: 'Alkış' }));
        await waitFor(() => expect(submit).toHaveBeenCalledWith('77', 'emoji-clap', 'token'));
        expect(await screen.findByText('Gönderildi, birazdan yenisini atabilirsin')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Gooool!' })).toBeDisabled();
    });

    it('shows why a reaction was refused', async () => {
        user = { getIdToken: async () => 'token' };
        submit.mockRejectedValue(new Error('Biraz bekleyip tekrar dene.'));
        show();
        fireEvent.click(screen.getByRole('button', { name: 'Gooool!' }));
        expect(await screen.findByText('Biraz bekleyip tekrar dene.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Gooool!' })).toBeEnabled();
    });

    const reactions = (from: number, to: number) => Object.fromEntries(
        Array.from({ length: to - from + 1 }, (_, index) => {
            const at = from + index;
            return [`k${String(at).padStart(3, '0')}`, { reaction: 'goal', name: `Fan${at}`, at }];
        })
    );

    it('keeps the card short and opens the whole match back to the first reaction', async () => {
        show();
        act(() => publish?.({ val: () => reactions(21, 50) }));
        expect(screen.getAllByRole('listitem')).toHaveLength(4);

        mockGet.mockResolvedValue({ val: () => reactions(1, 20) });
        fireEvent.click(screen.getByRole('button', { name: 'Tüm tepkileri aç' }));
        const sheet = screen.getByRole('dialog', { name: 'Tüm Tepkiler' });
        expect(within(sheet).getAllByRole('listitem')).toHaveLength(30);
        fireEvent.click(within(sheet).getByRole('button', { name: 'Daha eskileri göster' }));
        expect(await within(sheet).findByText('Maçın ilk tepkisine geldin')).toBeInTheDocument();
        expect(mockEndBefore).toHaveBeenCalledWith('k021');
        expect(within(sheet).getAllByRole('listitem')).toHaveLength(50);

        // New reactions join the older ones already loaded.
        act(() => publish?.({ val: () => reactions(22, 51) }));
        expect(within(sheet).getAllByRole('listitem')).toHaveLength(51);
    });

    it('starts again from the newest reactions after a gap', () => {
        show();
        act(() => publish?.({ val: () => reactions(1, 10) }));
        act(() => publish?.({ val: () => reactions(100, 129) }));
        fireEvent.click(screen.getByRole('button', { name: 'Tüm tepkileri aç' }));
        const sheet = screen.getByRole('dialog');
        expect(within(sheet).getAllByRole('listitem')).toHaveLength(30);
        expect(within(sheet).getByRole('button', { name: 'Daha eskileri göster' })).toBeInTheDocument();
    });

    it('lets a fan retry when older reactions fail to load', async () => {
        show();
        act(() => publish?.({ val: () => reactions(21, 50) }));
        fireEvent.click(screen.getByRole('button', { name: 'Tüm tepkileri aç' }));
        mockGet.mockRejectedValue(new Error('offline'));
        fireEvent.click(screen.getByRole('button', { name: 'Daha eskileri göster' }));
        expect(await screen.findByRole('button', { name: 'Yüklenemedi, tekrar dene' })).toBeEnabled();
    });
});
