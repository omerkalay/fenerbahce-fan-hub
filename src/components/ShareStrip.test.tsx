// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ShareItem } from '../types';

let isAdmin = false;
let user: { uid: string; getIdToken: () => Promise<string> } | null = null;
const signIn = vi.fn().mockResolvedValue('cancelled');
const listeners = new Map<string, (snapshot: { val: () => unknown }) => void>();
const submitReaction = vi.fn();
const fetchImage = vi.fn();
const fan = { uid: 'fan', getIdToken: async () => 'token' };
const deleteShare = vi.fn();
const createShare = vi.fn();
const fetchReactors = vi.fn();
const previewLink = vi.fn();
const createPoll = vi.fn();

vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ isAdmin, user, signInWithGoogle: signIn }) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    },
    get: vi.fn().mockResolvedValue({ val: () => null })
}));
vi.mock('../services/api', () => ({
    fetchShareImage: (...args: unknown[]) => fetchImage(...args),
    submitShareReaction: (...args: unknown[]) => submitReaction(...args)
}));
vi.mock('../services/admin', () => ({
    deleteAdminShare: (...args: unknown[]) => deleteShare(...args),
    fetchAdminShareReactions: (...args: unknown[]) => fetchReactors(...args),
    createAdminShare: (...args: unknown[]) => createShare(...args),
    createAdminFanPoll: (...args: unknown[]) => createPoll(...args),
    previewAdminShareLink: (...args: unknown[]) => previewLink(...args)
}));

const { default: ShareStrip } = await import('./ShareStrip');

const share = (id: string, extra: Partial<ShareItem> = {}): ShareItem => ({
    id, kind: 'image', caption: `Not ${id}`, hasImage: true,
    createdAt: Date.now() - 2 * 3_600_000, expiresAt: Date.now() + 22 * 3_600_000, ...extra
});
const link = { url: 'https://haber.example.com/a', site: 'web' as const, siteName: 'Haber', title: 'Derbi bitti', text: '', author: '', handle: '' };
const publish = (items: ShareItem[]) => act(() => {
    listeners.get('shares/items')?.({ val: () => Object.fromEntries(items.map((item) => [item.id, item])) });
});

describe('ShareStrip', () => {
    beforeEach(() => {
        isAdmin = false;
        user = fan;
        listeners.clear();
        localStorage.clear();
        vi.clearAllMocks();
        fetchImage.mockResolvedValue(new Blob(['x']));
        window.history.replaceState(null, '', '/');
    });

    it('takes no space for fans without a live share', () => {
        const { container } = render(<ShareStrip />);
        publish([share('old', { expiresAt: Date.now() - 1 })]);
        expect(container).toBeEmptyDOMElement();
    });

    it('opens a share full screen without admin buttons', () => {
        render(<ShareStrip />);
        publish([share('a'), share('b', { createdAt: Date.now() - 3_600_000, kind: 'link', link })]);
        expect(screen.queryByText('Paylaş')).not.toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        expect(screen.getByText('Not a')).toBeInTheDocument();
        expect(screen.queryByText('Paylaşımı kaldır')).not.toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Sonraki paylaşım'));
        expect(screen.getByText('Derbi bitti')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Siteyi aç' })).toHaveAttribute('href', link.url);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows the automatic predictor card with its points', () => {
        render(<ShareStrip />);
        const predictor = {
            winners: [{ name: 'Banu T.', points: 6.5, scorePoints: 1, xiPoints: 5.5, xiCorrect: 9 }],
            others: 0, points: 6.5, participants: 14, opponentName: 'Konyaspor', fenerbahceIsHome: false, fenerbahce: 2, opponent: 1
        };
        const card = share('p', { kind: 'predictor', caption: '', hasImage: false, predictor });
        publish([card]);
        fireEvent.click(screen.getByLabelText('Haftanın tahmincisi, 2 sa önce'));
        expect(screen.getByText('Banu T.')).toBeInTheDocument();
        expect(screen.getByText('Bu maçta 6,5 puan')).toBeInTheDocument();
        expect(screen.getByText('9/11 doğru')).toBeInTheDocument();
        expect(screen.getByText('1-2').parentElement).toHaveTextContent('Konyaspor1-2Fenerbahçe');
        const winners = ['Ali K.', 'Can D.'].map((name) => ({ name, points: 3, scorePoints: 3 }));
        publish([{ ...card, predictor: { ...predictor, winners, points: 3 } }]);
        expect(screen.getByText('Haftanın tahmincileri')).toBeInTheDocument();
        expect(screen.getByText('Berabere, 3 puan')).toBeInTheDocument();
    });

    it('opens the share a notification points to', () => {
        window.history.replaceState(null, '', '/?paylasim=b');
        render(<ShareStrip />);
        publish([share('a'), share('b')]);
        expect(screen.getByText('Not b')).toBeInTheDocument();
        expect(window.location.search).toBe('');
    });

    it('is pulled along with the mouse without opening a share', async () => {
        const { container } = render(<ShareStrip />);
        publish([share('a')]);
        const row = container.querySelector<HTMLElement>('.share-strip-row')!;
        Object.defineProperty(row, 'scrollWidth', { value: 900 });
        Object.defineProperty(row, 'clientWidth', { value: 300 });
        const bubble = screen.getByLabelText('Paylaşımı aç, 2 sa önce');
        const pull = (distance: number) => {
            fireEvent.pointerDown(bubble, { pointerType: 'mouse', button: 0, clientX: 250 });
            fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 250 - distance });
            fireEvent.pointerUp(window, { pointerType: 'mouse' });
            fireEvent.click(bubble);
        };
        pull(120);
        expect(row.scrollLeft).toBe(120);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        await new Promise((resolve) => setTimeout(resolve));
        pull(2);
        expect(row.scrollLeft).toBe(120);
        expect(await screen.findByRole('dialog')).toBeInTheDocument();
    });

    it('says so when the share of a notification is over', () => {
        window.history.replaceState(null, '', '/?paylasim=gone');
        render(<ShareStrip />);
        publish([]);
        expect(screen.getByText('Bu paylaşım artık yok.')).toBeInTheDocument();
    });

    it('reads nothing for a signed-out visitor and offers sign-in on a share link', async () => {
        user = null;
        const { container, unmount } = render(<ShareStrip />);
        expect(listeners.size).toBe(0);
        expect(container).toBeEmptyDOMElement();
        unmount();

        window.history.replaceState(null, '', '/?paylasim=a');
        const { rerender } = render(<ShareStrip />);
        expect(listeners.size).toBe(0);
        fireEvent.click(screen.getByText('Google ile Giriş Yap'));
        await waitFor(() => expect(signIn).toHaveBeenCalled());
        user = fan;
        rerender(<ShareStrip />);
        publish([share('a')]);
        expect(screen.getByText('Not a')).toBeInTheDocument();
        expect(screen.queryByText('Görmek için giriş yap')).not.toBeInTheDocument();
    });

    it('loads the picture with the fan\'s sign-in, once', async () => {
        render(<ShareStrip />);
        publish([share('resim')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        expect(await screen.findByAltText('Not resim')).toHaveAttribute('src', expect.stringMatching(/^blob:/));
        expect(fetchImage).toHaveBeenCalledTimes(1);
        expect(fetchImage).toHaveBeenCalledWith('resim', 'token');
    });

    it('plays a YouTube link inside the share after a tap', () => {
        render(<ShareStrip />);
        publish([share('v', { kind: 'link', hasImage: false, link: { ...link, site: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' } })]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        expect(document.querySelector('iframe')).toBeNull();
        fireEvent.click(screen.getByLabelText('Videoyu oynat'));
        expect(document.querySelector('iframe')?.getAttribute('src')).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
    });

    it('closes with a swipe down, not with a short pull or a sideways move', async () => {
        render(<ShareStrip />);
        publish([share('a')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        const swipe = (dx: number, dy: number) => {
            const target = screen.getByLabelText('Güldüm');
            const at = (x: number, y: number) => [{ clientX: x, clientY: y, identifier: 0, target }] as unknown as Touch[];
            fireEvent.touchStart(target, { touches: at(100, 100) });
            fireEvent.touchMove(target, { touches: at(100 + dx, 100 + dy), cancelable: true });
            fireEvent.touchEnd(target, { touches: [], changedTouches: at(100 + dx, 100 + dy) });
        };
        swipe(150, 20);
        swipe(0, 30);
        swipe(0, -200);
        await new Promise((resolve) => setTimeout(resolve, 260));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        swipe(10, 200);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(submitReaction).not.toHaveBeenCalled();
    });

    it('sends a reaction', async () => {
        submitReaction.mockResolvedValue({ reaction: 'laugh', counts: { laugh: 3 } });
        render(<ShareStrip />);
        publish([share('a')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        fireEvent.click(screen.getByLabelText('Güldüm'));
        expect(await screen.findByText('3')).toBeInTheDocument();
        expect(submitReaction).toHaveBeenCalledWith('a', 'laugh', 'token');
    });

    it('reacts with any emoji through the plus button', async () => {
        submitReaction.mockResolvedValueOnce({ reaction: '🐤', counts: { '🐤': 1, laugh: 2 } })
            .mockResolvedValueOnce({ reaction: '🐝', counts: { '🐝': 1, laugh: 2 } });
        render(<ShareStrip />);
        publish([share('a')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        fireEvent.click(screen.getByLabelText('Başka emoji seç'));
        fireEvent.click(screen.getByRole('button', { name: '🐤' }));
        expect(await screen.findByLabelText('🐤 tepkisi')).toHaveAttribute('aria-pressed', 'true');
        expect(submitReaction).toHaveBeenCalledWith('a', '🐤', 'token');

        fireEvent.click(screen.getByLabelText('Başka emoji seç'));
        const field = screen.getByLabelText('Klavyeden başka emoji yaz');
        fireEvent.change(field, { target: { value: 'gol' } });
        expect(screen.getByText(/bir emoji seç/)).toBeInTheDocument();
        fireEvent.change(field, { target: { value: 'gol🐝' } });
        await waitFor(() => expect(submitReaction).toHaveBeenLastCalledWith('a', '🐝', 'token'));
        expect(await screen.findByLabelText('🐝 tepkisi')).toBeInTheDocument();

        fireEvent.click(screen.getByLabelText('Başka emoji seç'));
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByLabelText('Emoji seç')).not.toBeInTheDocument();
        expect(screen.getByLabelText('Paylaşım')).toBeInTheDocument();
    });

    it('shows only an admin who reacted, and follows new reactions', async () => {
        const react = (counts: Record<string, number>) => act(() => {
            listeners.get('shares/reactions/a/counts')?.({ val: () => counts });
        });
        const { unmount } = render(<ShareStrip />);
        publish([share('a')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        react({ fire: 1 });
        expect(screen.queryByText(/kişi tepki verdi/)).not.toBeInTheDocument();
        unmount();

        isAdmin = true;
        const ali = { id: '1', displayName: 'Ali Kaya', photoURL: null, reaction: 'fire' };
        fetchReactors.mockResolvedValueOnce({ people: [ali] })
            .mockResolvedValueOnce({ people: [ali, { id: '2', displayName: 'Ayşe Demir', photoURL: null, reaction: '🐤' }] });
        render(<ShareStrip />);
        publish([share('a')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        expect(screen.queryByText(/kişi tepki verdi/)).not.toBeInTheDocument();
        react({ fire: 1 });
        expect(fetchReactors).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('1 kişi tepki verdi'));
        expect((await screen.findByText('Ali Kaya')).parentElement).toHaveTextContent('🔥');
        react({ fire: 1, '🐤': 1 });
        expect((await screen.findByText('Ayşe Demir')).parentElement).toHaveTextContent('🐤');
        expect(fetchReactors).toHaveBeenLastCalledWith('a');
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByLabelText('Tepki verenler')).not.toBeInTheDocument();
        expect(screen.getByLabelText('Paylaşım')).toBeInTheDocument();
    });

    it('asks before an admin removes a share', async () => {
        isAdmin = true;
        deleteShare.mockResolvedValue({ success: true });
        render(<ShareStrip />);
        publish([share('a')]);
        fireEvent.click(screen.getByLabelText('Paylaşımı aç, 2 sa önce'));
        expect(screen.queryByText('Paylaşımı kaldır')).not.toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Paylaşım seçenekleri'));
        fireEvent.click(screen.getByText('Paylaşımı kaldır'));
        expect(deleteShare).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('Vazgeç'));
        fireEvent.click(screen.getByText('Paylaşımı kaldır'));
        fireEvent.click(screen.getByText('Evet, sil'));
        expect(await screen.findByText('Paylaşım kaldırıldı.')).toBeInTheDocument();
        expect(deleteShare).toHaveBeenCalledWith('a');
    });

    it('lets an admin share a link, with the push off by default', async () => {
        isAdmin = true;
        previewLink.mockResolvedValue({ link: { ...link, image: null } });
        createShare.mockResolvedValue({ success: true, share: share('n'), notification: null });
        render(<ShareStrip />);
        fireEvent.click(screen.getByText('Paylaş'));
        expect(await screen.findByText('24 saatliğine paylaş')).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'Şuna bak https://haber.example.com/a' } });
        expect(await screen.findByText('Derbi bitti', undefined, { timeout: 3000 })).toBeInTheDocument();
        fireEvent.click(screen.getByText('24 saatliğine paylaş'));
        expect(await screen.findByText('Paylaşıldı.')).toBeInTheDocument();
        expect(createShare).toHaveBeenCalledWith({ kind: 'link', url: link.url, caption: '', notify: false });
    });

    it('gives only the admin the panel and poll buttons', () => {
        const openAdmin = vi.fn();
        const { unmount } = render(<ShareStrip onOpenAdmin={openAdmin} />);
        publish([share('a')]);
        expect(screen.queryByText('Yönetim')).not.toBeInTheDocument();
        expect(screen.queryByText('Anket')).not.toBeInTheDocument();
        expect(screen.queryByText('Bildirim')).not.toBeInTheDocument();
        unmount();
        isAdmin = true;
        render(<ShareStrip onOpenAdmin={openAdmin} />);
        fireEvent.click(screen.getByText('Yönetim'));
        expect(openAdmin).toHaveBeenCalledOnce();
    });

    it('starts a poll with a ready-made duration', async () => {
        isAdmin = true;
        createPoll.mockResolvedValue({ success: true, poll: {}, notification: null });
        render(<ShareStrip />);
        fireEvent.click(screen.getByText('Anket'));
        const start = await screen.findByText('Anketi başlat');
        fireEvent.change(screen.getByLabelText('Soru'), { target: { value: 'Kaptan kim olsun?' } });
        fireEvent.change(screen.getByLabelText('1. seçenek'), { target: { value: 'Fred' } });
        expect(start).toBeDisabled();
        fireEvent.change(screen.getByLabelText('2. seçenek'), { target: { value: 'fred' } });
        expect(start).toBeDisabled();
        fireEvent.change(screen.getByLabelText('2. seçenek'), { target: { value: 'Asensio' } });
        fireEvent.click(screen.getByText('Seçenek ekle'));
        fireEvent.click(screen.getByText('1 ay'));
        fireEvent.click(start);
        expect(await screen.findByText('Anket başladı.')).toBeInTheDocument();
        expect(createPoll).toHaveBeenCalledWith({ question: 'Kaptan kim olsun?', options: ['Fred', 'Asensio'], duration: 'month', notify: false });
    });

    it('keeps the shares when the page comes back, but never for another account', () => {
        const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><ShareStrip /></Activity>;
        const { container, rerender } = render(page('visible'));
        publish([share('one')]);
        rerender(page('hidden'));
        rerender(page('visible'));
        expect(container.querySelectorAll('.share-bubble')).toHaveLength(1);

        user = { ...fan, uid: 'other' };
        rerender(page('visible'));
        expect(container.querySelectorAll('.share-bubble')).toHaveLength(0);
    });
});
