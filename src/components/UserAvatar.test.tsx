// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
    user: null as { uid?: string; displayName: string | null; email: string } | null,
    isAdmin: false,
    signInWithGoogle: vi.fn(async () => 'success'),
    signOut: vi.fn(async () => undefined),
}));
vi.mock('../contexts/authContextDef', () => ({ useAuth: () => auth }));
const fetchFanName = vi.hoisted(() => vi.fn(async () => 'Taraftar 3448'));
vi.mock('../services/api', () => ({ fetchFanName }));

import UserAvatar from './UserAvatar';

const setup = () => {
    const onOpenAdmin = vi.fn();
    render(<UserAvatar onOpenAdmin={onOpenAdmin}><img src="logo.png" alt="Fenerbahçe logosu" /></UserAvatar>);
    return onOpenAdmin;
};

describe('the logo as the way into the account', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.assign(auth, { user: null, isAdmin: false });
    });

    it('offers sign-in to a signed-out fan', () => {
        setup();
        fireEvent.click(screen.getByRole('button', { name: 'Giriş yap' }));
        fireEvent.click(screen.getByRole('button', { name: 'Google ile Giriş Yap' }));
        expect(auth.signInWithGoogle).toHaveBeenCalledTimes(1);
    });

    it('opens the account with sign-out, and the admin panel only for an admin', () => {
        Object.assign(auth, { user: { displayName: 'Taraftar', email: 'a@b.c' }, isAdmin: true });
        const onOpenAdmin = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Hesap menüsü' }));
        fireEvent.click(screen.getByRole('button', { name: 'Yönetim' }));
        expect(onOpenAdmin).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Hesap menüsü' }));
        fireEvent.click(screen.getByRole('button', { name: 'Çıkış Yap' }));
        expect(auth.signOut).toHaveBeenCalledTimes(1);
        expect(fetchFanName).not.toHaveBeenCalled();
    });

    it('shows a fan without a name the number the tables use', async () => {
        Object.assign(auth, { user: { uid: 'ornek-1', displayName: null, email: 'a@b.c' } });
        setup();
        fireEvent.click(screen.getByRole('button', { name: 'Hesap menüsü' }));
        expect(await screen.findByRole('dialog', { name: 'Taraftar 3448' })).toBeTruthy();
    });
});
