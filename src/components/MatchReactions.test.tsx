// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MatchData } from '../types';

let user: { getIdToken: () => Promise<string> } | null = null;
let publish: ((snapshot: { val: () => unknown }) => void) | null = null;
const submit = vi.fn();
const unsubscribe = vi.fn();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user, signInWithGoogle: vi.fn() }) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    query: (path: string) => path,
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
});
