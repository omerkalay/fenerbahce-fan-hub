// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminUsagePanel from './AdminUsagePanel';

const mocks = vi.hoisted(() => ({ fetchAdminUsage: vi.fn(), fetchAdminFans: vi.fn(), fetchAdminPushHistory: vi.fn() }));
vi.mock('../../services/admin', () => mocks);

const usage = {
    generatedAt: Date.UTC(2026, 11, 21, 15, 0),
    users: { total: 42, active7d: 12, active30d: 30, new30d: 5, truncated: false },
    notifications: {
        withDevice: 20,
        generalOn: 18,
        options: {
            threeHours: 4, oneHour: 10, thirtyMinutes: 3, fifteenMinutes: 2,
            dailyCheck: 6, predictionReminder: 15, liveGoals: 17, liveMatchEvents: 1, shares: 4
        }
    },
    nextMatch: { id: '1', homeTeam: 'Fenerbahçe', awayTeam: 'Rakip', scorePredictions: 9, xiPredictions: 4, pollVotes: 11 },
    motm: null,
    predictionLeague: {
        seasonStartYear: 2026, monthKey: '2026-12',
        scorePlayersSeason: 14, xiPlayersSeason: 6, scorePlayersMonth: 8, xiPlayersMonth: 3
    }
};
const fan = (id: string, name: string, x: object = {}) => ({
    id, name, photoURL: null, joinedAt: 1, lastSeenAt: 2, hasDevice: true, notifications: [], history: [], ...x
});
const directory = {
    truncated: false,
    fans: [fan('a', 'Deneme Bir', { notifications: ['liveGoals'] }), fan('b', 'Deneme İki', { hasDevice: false })],
    questions: [{
        id: 'poll-1', kind: 'poll', title: 'Hangi mevki?', match: null, closesAt: null, total: 2,
        groups: [{ label: 'Stoper', people: [{ id: 'a' }] }, { label: 'Forvet', people: [{ id: 'gone' }] }]
    }]
};

describe('AdminUsagePanel', () => {
    beforeEach(() => {
        mocks.fetchAdminFans.mockResolvedValue(directory);
        mocks.fetchAdminPushHistory.mockResolvedValue({ pushes: [] });
    });

    it('shows the usage counts from the admin API', async () => {
        mocks.fetchAdminUsage.mockResolvedValue(usage);

        render(<AdminUsagePanel />);

        expect(await screen.findByText('42')).toBeTruthy();
        expect(screen.getByText('Son 7 günde giren').nextElementSibling?.textContent).toBe('12');
    });

    it('shows the error when the request fails', async () => {
        mocks.fetchAdminUsage.mockRejectedValue(new Error('Yetki yok'));
        render(<AdminUsagePanel />);
        expect(await screen.findByText('Yetki yok')).toBeTruthy();
    });

    it('opens a fan and shows who chose what in a poll', async () => {
        mocks.fetchAdminUsage.mockRejectedValue(new Error('x'));
        render(<AdminUsagePanel />);

        fireEvent.click(await screen.findByRole('button', { name: /Deneme Bir/ }));
        const sheet = screen.getByRole('dialog', { name: 'Deneme Bir' });
        expect(within(sheet).getByText('Stoper')).toBeTruthy();
        expect(within(sheet).getByText('Goller')).toBeTruthy();
        fireEvent.click(within(sheet).getByRole('button', { name: /Kapat/ }));

        fireEvent.click(await screen.findByRole('button', { name: /Hangi mevki/ }));
        const poll = await screen.findByRole('dialog', { name: 'Anket' });
        expect(within(poll).getByText('Deneme Bir')).toBeTruthy();
        expect(within(poll).getByText('Silinmiş hesap')).toBeTruthy();
    });

    it('keeps the counts when only the fan list fails', async () => {
        mocks.fetchAdminUsage.mockResolvedValue(usage);
        mocks.fetchAdminFans.mockRejectedValue(new Error('Bulunamadı'));
        render(<AdminUsagePanel />);
        expect(await screen.findByText(/Liste yüklenemedi/)).toBeTruthy();
        expect(await screen.findByText('42')).toBeTruthy();
    });

    it('shows who a sent push went to', async () => {
        mocks.fetchAdminUsage.mockResolvedValue(usage);
        mocks.fetchAdminPushHistory.mockResolvedValue({ pushes: [
            { id: 'a', kind: 'share', at: 2, title: null, body: 'Derbi haftası', failed: false, delivery: { reached: 1, missed: 1, off: 1 }, people: { reached: ['a'], missed: ['gone'], off: ['b'] }, devices: null },
            { id: 'b', kind: 'share', at: 1, title: null, body: null, failed: false, delivery: null, people: null, devices: 9 }
        ] });
        render(<AdminUsagePanel />);

        const row = await screen.findByRole('button', { name: /Derbi haftası/ });
        expect(within(row).getByText('1 kişi')).toBeTruthy();
        expect(within(row).getByText('1 kişiye gitmedi')).toBeTruthy();
        expect(screen.getByText('9 cihaz')).toBeTruthy();
        fireEvent.click(row);
        const sheet = screen.getByRole('dialog', { name: 'Paylaşım' });
        const names = within(sheet).getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent);
        expect(names).toEqual(['Deneme Bir', 'Silinmiş hesap', 'Deneme İki']);
    });
});
