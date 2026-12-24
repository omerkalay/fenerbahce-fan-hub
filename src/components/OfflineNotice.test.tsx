// @vitest-environment happy-dom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OfflineNotice from './OfflineNotice';

const setOnline = (online: boolean) => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
    act(() => { window.dispatchEvent(new Event(online ? 'online' : 'offline')); });
};

describe('OfflineNotice', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => { cleanup(); vi.restoreAllMocks(); });

    it('appears without a connection, tells the age of the data and leaves again', () => {
        localStorage.setItem('fb_saved_fixtures', JSON.stringify({ savedAt: Date.now() - 3 * 60 * 60_000, data: {} }));
        render(<OfflineNotice resources={['fixtures']} />);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();

        setOnline(false);
        expect(screen.getByRole('status')).toHaveTextContent('İnternet yok. 3 saat önceki bilgileri görüyorsun.');

        setOnline(true);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('says when a page has nothing saved', () => {
        render(<OfflineNotice resources={[]} />);
        setOnline(false);
        expect(screen.getByRole('status')).toHaveTextContent('Bu sayfa internetle açılır.');
    });
});
