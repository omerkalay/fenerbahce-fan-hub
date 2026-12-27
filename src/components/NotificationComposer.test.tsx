// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
    fetchAdminNotificationGroups: vi.fn(),
    fetchAdminNotificationUsers: vi.fn(),
    createAdminNotificationGroup: vi.fn(),
    updateAdminNotificationGroup: vi.fn(),
    deleteAdminNotificationGroup: vi.fn(),
    sendAdminNotificationTest: vi.fn(),
    sendAdminNotificationBroadcast: vi.fn()
}));
vi.mock('../services/admin', () => api);

const { default: NotificationComposer } = await import('./NotificationComposer');

const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';
const person = (id: string, displayName: string, eligible = true) => ({
    id, displayName, maskedEmail: `${id}***@example.com`, photoURL: null, disabled: false,
    notificationStatus: eligible ? 'eligible' : 'opted_out', eligible
});
const group = { id: 'g1', name: 'Maç ekibi', userUids: ['a'], revision: 1, createdAt: 1, updatedAt: 1 };
const write = (title = 'Kadro açıklandı', body = 'İlk 11 belli oldu.') => {
    fireEvent.change(screen.getByLabelText('Başlık'), { target: { value: title } });
    fireEvent.change(screen.getByLabelText('Mesaj'), { target: { value: body } });
};
const setup = () => {
    const onSent = vi.fn();
    render(<NotificationComposer onClose={vi.fn()} onSent={onSent} />);
    return onSent;
};

describe('NotificationComposer', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        api.fetchAdminNotificationGroups.mockResolvedValue({ groups: [] });
        api.fetchAdminNotificationUsers.mockResolvedValue({ users: [person('a', 'Ali'), person('b', 'Banu', false)], nextPageToken: null });
        api.sendAdminNotificationTest.mockResolvedValue({ testId: 't1', expiresAt: Date.now() + 600_000 });
        api.sendAdminNotificationBroadcast.mockResolvedValue({ success: true });
    });

    it('sends to everyone only after a test, with the tested content', async () => {
        const onSent = setup();
        expect(screen.getByText('Önce bana gönder')).toBeDisabled();
        expect(api.fetchAdminNotificationUsers).not.toHaveBeenCalled();
        write();
        expect(screen.queryByText('Herkese gönder')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('Önce bana gönder'));
        fireEvent.click(await screen.findByText('Herkese gönder'));
        await waitFor(() => expect(onSent).toHaveBeenCalledWith('Bildirim herkese gönderildi.'));
        const payload = { title: 'Kadro açıklandı', body: 'İlk 11 belli oldu.', url: APP_URL, audience: { type: 'topic', topic: 'all_fans' } };
        expect(api.sendAdminNotificationTest).toHaveBeenCalledWith(payload);
        expect(api.sendAdminNotificationBroadcast).toHaveBeenCalledWith(payload, 't1');
    });

    it('sends to any https link and says where it leads', async () => {
        setup();
        write();
        fireEvent.click(screen.getByText('Link ekle'));
        fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'http://youtube.com/watch?v=1' } });
        fireEvent.click(screen.getByText('Önce bana gönder'));
        expect(screen.getByRole('alert')).toHaveTextContent('Bu link açılmaz');
        expect(api.sendAdminNotificationTest).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Link'), { target: { value: ' www.youtube.com/watch?v=1 ' } });
        fireEvent.click(screen.getByText('Önce bana gönder'));
        expect(await screen.findByText('Dokununca youtube.com açılır.')).toBeInTheDocument();
        expect(api.sendAdminNotificationTest.mock.calls[0][0].url).toBe('https://www.youtube.com/watch?v=1');
    });

    it('asks for a new test after going back to edit', async () => {
        setup();
        write();
        fireEvent.click(screen.getByText('Önce bana gönder'));
        fireEvent.click(await screen.findByText('Düzelt'));
        expect(screen.getByLabelText('Mesaj')).toHaveValue('İlk 11 belli oldu.');
        expect(screen.queryByText('Herkese gönder')).not.toBeInTheDocument();
        expect(screen.getByText('Önce bana gönder')).toBeEnabled();
    });

    it('sends to chosen fans and skips the ones who cannot get pushes', async () => {
        const onSent = setup();
        api.sendAdminNotificationBroadcast.mockResolvedValue({ delivery: { requested: 1, eligible: 1, accepted: 1, failed: 0, skipped: 0 } });
        fireEvent.click(screen.getByText('Kişi seç'));
        fireEvent.click(await screen.findByLabelText('Ali'));
        expect(screen.getByLabelText('Banu')).toBeDisabled();
        fireEvent.click(screen.getByText('Tamam'));
        expect(screen.getByText('1 kişi seçili')).toBeInTheDocument();
        write();
        fireEvent.click(screen.getByText('Önce bana gönder'));
        fireEvent.click(await screen.findByText('1 kişiye gönder'));
        await waitFor(() => expect(onSent).toHaveBeenCalledWith('Bildirim 1 kişiye gitti.'));
        expect(api.sendAdminNotificationTest.mock.calls[0][0].audience).toEqual({ type: 'users', userUids: ['a'] });
    });

    it('creates a group and selects it, then deletes it after asking', async () => {
        setup();
        api.createAdminNotificationGroup.mockResolvedValue({ group });
        api.deleteAdminNotificationGroup.mockResolvedValue({ success: true });
        fireEvent.click(screen.getByText('Grup'));
        fireEvent.click(await screen.findByText('Yeni grup'));
        fireEvent.change(screen.getByLabelText('Grup adı'), { target: { value: 'Maç ekibi' } });
        fireEvent.click(await screen.findByLabelText('Ali'));
        fireEvent.click(screen.getByText('Grubu kaydet'));
        expect(await screen.findByRole('button', { name: /^Maç ekibi/, pressed: true })).toBeInTheDocument();
        expect(api.createAdminNotificationGroup).toHaveBeenCalledWith('Maç ekibi', ['a']);
        fireEvent.click(screen.getByLabelText('Maç ekibi grubunu düzenle'));
        fireEvent.click(screen.getByText('Grubu sil'));
        expect(api.deleteAdminNotificationGroup).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('Evet, sil'));
        await waitFor(() => expect(screen.queryByText('Maç ekibi')).not.toBeInTheDocument());
        expect(api.deleteAdminNotificationGroup).toHaveBeenCalledWith(group);
    });

    it('goes back for a new test when sending fails or the test is too old', async () => {
        const onSent = setup();
        write();
        api.sendAdminNotificationBroadcast.mockRejectedValue(new Error('Firebase bildirimi kabul etmedi.'));
        fireEvent.click(screen.getByText('Önce bana gönder'));
        fireEvent.click(await screen.findByText('Herkese gönder'));
        expect(await screen.findByRole('alert')).toHaveTextContent('Firebase bildirimi kabul etmedi.');
        api.sendAdminNotificationTest.mockResolvedValue({ testId: 't2', expiresAt: Date.now() - 1 });
        fireEvent.click(screen.getByText('Önce bana gönder'));
        fireEvent.click(await screen.findByText('Herkese gönder'));
        expect(screen.getByRole('alert')).toHaveTextContent('Denemenin süresi doldu');
        expect(api.sendAdminNotificationBroadcast).toHaveBeenCalledTimes(1);
        expect(onSent).not.toHaveBeenCalled();
    });
});
