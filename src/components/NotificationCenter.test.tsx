// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    listeners: new Map<string, (snapshot: { val: () => unknown }) => void>(),
    user: null as { uid: string } | null,
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        mocks.listeners.set(path, callback);
        return () => mocks.listeners.delete(path);
    },
}));
vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user: mocks.user }) }));

import NotificationCenter from './NotificationCenter';

const HOME = 'https://omerkalay.com/fenerbahce-fan-hub/';
const HOUR = 60 * 60 * 1000;
const row = (id: string, at: number, extra = {}) => ({ [id]: { id, kind: 'poll', title: `Satır ${id}`, body: '', url: HOME, at, ...extra } });
const emit = (path: string, value: unknown) => act(() => mocks.listeners.get(path)?.({ val: () => value }));
const emitFeed = (value: unknown) => emit('notificationFeed/items', value);
const bell = () => screen.getByRole('button', { name: /^Bildirimler/ });

const setup = () => {
    const onGoHome = vi.fn();
    render(<NotificationCenter onGoHome={onGoHome} />);
    return onGoHome;
};

describe('NotificationCenter', () => {
    beforeEach(() => {
        localStorage.clear();
        mocks.listeners.clear();
        mocks.user = null;
    });

    it('starts without a number, then counts only news and clears when opened', () => {
        const now = Date.now();
        setup();
        emitFeed(row('a', now - HOUR));
        expect(bell()).toHaveAccessibleName('Bildirimler');

        emitFeed({ ...row('a', now - HOUR), ...row('b', now) });
        expect(bell()).toHaveAccessibleName('Bildirimler, 1 yeni');

        fireEvent.click(bell());
        expect(screen.getAllByRole('img', { name: 'Yeni' })).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', { name: 'Bildirimleri kapat' }));
        expect(bell()).toHaveAccessibleName('Bildirimler');
        expect(localStorage.getItem('fb_feed_seen_at')).toBe(String(now));
    });

    it('opens the link of a row inside the site and an outside post in a new tab', () => {
        const now = Date.now();
        const onGoHome = setup();
        emitFeed({
            ...row('poll', now, { url: `${HOME}?anket=p1` }),
            ...row('post', now - 1, { kind: 'announcement', url: 'https://x.com/Fenerbahce/status/1' }),
        });
        fireEvent.click(bell());
        expect(screen.getByRole('link', { name: /Satır post/ })).toHaveAttribute('href', 'https://x.com/Fenerbahce/status/1');
        fireEvent.click(screen.getByRole('button', { name: /Satır poll/ }));
        expect(onGoHome).toHaveBeenCalledTimes(1);
        expect(new URL(window.location.href).searchParams.get('anket')).toBe('p1');
        expect(screen.queryByRole('dialog')).toBeNull();
        window.history.replaceState(null, '', '/');
    });

    it('lists and counts shares only for a signed-in fan', () => {
        const now = Date.now();
        const shareRow = row('foto', now, { kind: 'share' });
        localStorage.setItem('fb_feed_seen_at', '1');
        const { rerender } = render(<NotificationCenter onGoHome={vi.fn()} />);
        // A row written before shares moved to their own list.
        emitFeed({ ...row('a', now - HOUR), ...shareRow });
        expect(mocks.listeners.has('notificationFeed/memberItems')).toBe(false);
        expect(bell()).toHaveAccessibleName('Bildirimler, 1 yeni');

        mocks.user = { uid: 'u1' };
        rerender(<NotificationCenter onGoHome={vi.fn()} />);
        emitFeed(row('a', now - HOUR));
        emit('notificationFeed/memberItems', shareRow);
        expect(bell()).toHaveAccessibleName('Bildirimler, 2 yeni');

        mocks.user = null;
        rerender(<NotificationCenter onGoHome={vi.fn()} />);
        expect(mocks.listeners.has('notificationFeed/memberItems')).toBe(false);
        fireEvent.click(bell());
        expect(screen.queryByText('Satır foto')).toBeNull();
    });

    it('hides the prediction reminder after the fan predicted, and rows that are over', () => {
        const now = Date.now();
        mocks.user = { uid: 'u1' };
        setup();
        emitFeed({
            ...row('tahmin', now, { kind: 'prediction', matchId: '7', expiresAt: now + HOUR }),
            ...row('biten', now, { expiresAt: now - 1 }),
        });
        fireEvent.click(bell());
        expect(screen.getByText('Satır tahmin')).toBeInTheDocument();
        expect(screen.queryByText('Satır biten')).toBeNull();
        emit('predictions/matches/7/entries/u1', { fenerbahce: 2, opponent: 0 });
        expect(screen.queryByText('Satır tahmin')).toBeNull();
        expect(screen.getByText(/yeni bir şey yok/)).toBeInTheDocument();
    });
});
