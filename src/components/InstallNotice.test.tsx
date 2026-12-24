// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InstallNotice from './InstallNotice';
import { clearInstallPrompt, INSTALL_NOTICE_STORAGE_KEY } from '../utils/installNotice';

const DAY = 24 * 60 * 60 * 1000;
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

const setUp = (userAgent: string, standalone = false) => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: standalone && query.includes('standalone') }));
};

const firePrompt = (outcome: 'accepted' | 'dismissed' = 'accepted') => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: vi.fn(async () => undefined),
        userChoice: Promise.resolve({ outcome }),
    });
    act(() => { window.dispatchEvent(event); });
    return event;
};

const notice = () => screen.queryByRole('region', { name: 'Ana ekrana ekle' });
const close = () => fireEvent.click(screen.getByRole('button', { name: 'Ana ekrana ekleme uyarısını kapat' }));

describe('InstallNotice', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => {
        act(() => clearInstallPrompt());
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('never shows inside the installed app', () => {
        setUp(SAFARI, true);
        render(<InstallNotice />);
        expect(notice()).not.toBeInTheDocument();
    });

    it('shows the steps in iPhone Safari', () => {
        setUp(SAFARI);
        render(<InstallNotice />);
        fireEvent.click(screen.getByRole('button', { name: 'Nasıl?' }));
        expect(screen.getByRole('dialog', { name: 'Ana ekranına ekle' })).toHaveTextContent('Ana Ekrana Ekle');
    });

    it('stays away from browsers inside other apps', () => {
        setUp(INSTAGRAM);
        render(<InstallNotice />);
        expect(notice()).not.toBeInTheDocument();
    });

    it('opens the browser prompt on Android, even when it arrived before the page was drawn', async () => {
        setUp(ANDROID);
        const event = firePrompt();
        expect(event.defaultPrevented).toBe(true);
        render(<InstallNotice />);
        fireEvent.click(screen.getByRole('button', { name: 'Ekle' }));
        await waitFor(() => expect(notice()).not.toBeInTheDocument());
        expect(event.prompt).toHaveBeenCalledOnce();
        expect(JSON.parse(localStorage.getItem(INSTALL_NOTICE_STORAGE_KEY)!).count).toBe(2);
    });

    it('counts a refused browser prompt as one closing', async () => {
        setUp(ANDROID);
        firePrompt('dismissed');
        render(<InstallNotice />);
        fireEvent.click(screen.getByRole('button', { name: 'Ekle' }));
        await waitFor(() => expect(notice()).not.toBeInTheDocument());
        expect(JSON.parse(localStorage.getItem(INSTALL_NOTICE_STORAGE_KEY)!).count).toBe(1);
    });

    it('leaves computers to their own install button', () => {
        setUp(DESKTOP);
        const event = firePrompt();
        render(<InstallNotice />);
        expect(event.defaultPrevented).toBe(false);
        expect(notice()).not.toBeInTheDocument();
    });

    it('comes back once after 30 days, then never again', () => {
        vi.useFakeTimers({ now: 1_800_000_000_000, toFake: ['Date'] });
        setUp(SAFARI);
        const visit = () => {
            const view = render(<InstallNotice />);
            const shown = notice() !== null;
            if (shown) close();
            view.unmount();
            return shown;
        };
        expect(visit()).toBe(true);
        vi.setSystemTime(Date.now() + 29 * DAY);
        expect(visit()).toBe(false);
        vi.setSystemTime(Date.now() + 2 * DAY);
        expect(visit()).toBe(true);
        vi.setSystemTime(Date.now() + 400 * DAY);
        expect(visit()).toBe(false);
    });
});
