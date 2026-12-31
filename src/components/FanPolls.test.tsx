// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { FanPoll } from '../types';

let isAdmin = false;
let authLoading = false;
let user: { uid: string; getIdToken: () => Promise<string> } | null = null;
let signedOut = false;
let ownVote: string | null = null;
const listeners = new Map<string, (snapshot: { val: () => unknown }) => void>();
const submitVote = vi.fn();
const deletePoll = vi.fn();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ isAdmin, user, loading: authLoading, signInWithGoogle: vi.fn() }) }));
vi.mock('../firebase', () => ({ database: {}, auth: { get currentUser() { return signedOut ? null : user; } } }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    },
    get: vi.fn(async () => ({ val: () => ownVote }))
}));
vi.mock('../services/api', () => ({ submitFanPollVote: (...args: unknown[]) => submitVote(...args) }));
vi.mock('../services/admin', () => ({ deleteAdminFanPoll: (...args: unknown[]) => deletePoll(...args) }));

const { hasPollVoteOnDevice } = await import('../utils/ownPollVotes');
const { default: FanPolls } = await import('./FanPolls');

const DAY = 86_400_000;
const poll = (id: string, extra: Partial<FanPoll> = {}): FanPoll => ({
    id, question: `Soru ${id}`, createdAt: Date.now() - DAY, closesAt: Date.now() + 6 * DAY + 60_000,
    options: [{ key: 'o1', label: 'Stoper' }, { key: 'o2', label: 'Sol bek' }], ...extra
});
const emit = (path: string, value: unknown) => act(() => listeners.get(path)?.({ val: () => value }));
const publish = (...polls: FanPoll[]) => emit('fanPolls/items', Object.fromEntries(polls.map((item) => [item.id, item])));
const optionButton = (name: RegExp) => screen.getByRole('button', { name });

describe('FanPolls', () => {
    beforeEach(() => {
        localStorage.clear();
        authLoading = false;
        isAdmin = false;
        user = { uid: 'fan', getIdToken: async () => 'token' };
        ownVote = null;
        signedOut = false;
        listeners.clear();
        vi.clearAllMocks();
        window.history.replaceState(null, '', '/');
    });

    it('takes no space without polls or after the result time is over', () => {
        const { container } = render(<FanPolls />);
        publish(poll('old', { closesAt: Date.now() - 3 * DAY }));
        expect(container).toBeEmptyDOMElement();
    });

    it('draws the last polls and the own vote before the answers arrive', async () => {
        ownVote = 'o1';
        const first = render(<FanPolls />);
        publish(poll('a'));
        await waitFor(() => expect(screen.queryByRole('button', { name: /^Sol bek/ })).not.toBeInTheDocument());
        first.unmount();

        authLoading = true;
        user = null;
        render(<FanPolls />);
        expect(screen.getByText('Soru a')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Sol bek/ })).not.toBeInTheDocument();
    });

    it('does not show the vote of another account on the same device', () => {
        localStorage.setItem('fb_copy_pollVotes', JSON.stringify([{ pollId: 'a', uid: 'other', option: 'o1' }]));
        render(<FanPolls />);
        publish(poll('a'));
        expect(optionButton(/^Sol bek/)).toBeEnabled();
    });

    it('keeps the height of a voted poll until the account is known, without showing the choice', () => {
        authLoading = true;
        localStorage.setItem('fb_copy_pollVotes', JSON.stringify([{ pollId: 'a', uid: 'other', option: 'o1' }]));
        render(<FanPolls />);
        publish(poll('a'));
        expect(screen.getByRole('button', { expanded: false })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Sol bek/ })).not.toBeInTheDocument();
    });

    it('hides the result until the fan votes', async () => {
        submitVote.mockResolvedValue({ userVote: 'o1', votes: { o1: 3, o2: 1 } });
        render(<FanPolls />);
        publish(poll('a'));
        emit('fanPolls/ballots/a/votes', { o1: 2, o2: 1 });
        expect(screen.getByText('6 gün kaldı')).toBeInTheDocument();
        expect(screen.queryByText(/%/)).not.toBeInTheDocument();
        fireEvent.click(optionButton(/^Stoper/));
        expect(await screen.findByText('%75')).toBeInTheDocument();
        expect(submitVote).toHaveBeenCalledWith('a', 'o1', 'token');
        expect(optionButton(/^Stoper Senin oyun/)).toBeDisabled();
        expect(screen.queryByText('Anketi kaldır')).not.toBeInTheDocument();
    });

    it('keeps no vote on the phone when the answer comes after signing out', async () => {
        let answer: (value: unknown) => void = () => undefined;
        submitVote.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        const { unmount } = render(<FanPolls />);
        publish(poll('a'));
        await act(async () => { fireEvent.click(optionButton(/^Stoper/)); });
        signedOut = true;
        unmount();
        await act(async () => answer({ userVote: 'o1', votes: { o1: 1 } }));
        expect(hasPollVoteOnDevice('a')).toBe(false);
    });

    it('asks a signed-out fan to sign in first', () => {
        user = null;
        render(<FanPolls />);
        publish(poll('a'));
        fireEvent.click(optionButton(/^Stoper/));
        expect(screen.getByText('Oy vermek için giriş yap')).toBeInTheDocument();
        expect(submitVote).not.toHaveBeenCalled();
    });

    it('folds a poll the fan already answered, and a closed one', async () => {
        ownVote = 'o2';
        render(<FanPolls />);
        publish(poll('a'), poll('b', { closesAt: Date.now() - 1 }));
        await waitFor(() => expect(screen.queryByText('Stoper')).not.toBeInTheDocument());
        fireEvent.click(screen.getByText('Soru b'));
        expect(screen.getByText('Anket bitti')).toBeInTheDocument();
        expect(optionButton(/^Stoper/)).toBeDisabled();
    });

    it('opens the poll a notification points to', () => {
        window.history.replaceState(null, '', '/?anket=b');
        render(<FanPolls />);
        publish(poll('b', { closesAt: Date.now() - 1 }));
        expect(screen.getByText('Stoper')).toBeInTheDocument();
        expect(window.location.search).toBe('');
    });

    it('asks before an admin removes a poll', async () => {
        isAdmin = true;
        deletePoll.mockResolvedValue({ success: true });
        render(<FanPolls />);
        publish(poll('a'));
        fireEvent.click(screen.getByText('Anketi kaldır'));
        expect(deletePoll).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('Evet, sil'));
        await waitFor(() => expect(deletePoll).toHaveBeenCalledWith('a'));
    });
});
