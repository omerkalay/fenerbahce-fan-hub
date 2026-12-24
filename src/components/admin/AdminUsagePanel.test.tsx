// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminUsagePanel from './AdminUsagePanel';

const mocks = vi.hoisted(() => ({ fetchAdminUsage: vi.fn() }));
vi.mock('../../services/admin', () => mocks);

describe('AdminUsagePanel', () => {
    it('shows the usage counts from the admin API', async () => {
        mocks.fetchAdminUsage.mockResolvedValue({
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
        });

        render(<AdminUsagePanel />);

        expect(await screen.findByText('42')).toBeTruthy();
        expect(screen.getByText('Son 7 günde giren').nextElementSibling?.textContent).toBe('12');
        expect(screen.getByText('Skor tahmini').nextElementSibling?.textContent).toBe('9');
        expect(screen.getByText(/Fenerbahçe - Rakip/)).toBeTruthy();
    });

    it('shows the error when the request fails', async () => {
        mocks.fetchAdminUsage.mockRejectedValue(new Error('Yetki yok'));
        render(<AdminUsagePanel />);
        expect(await screen.findByText('Yetki yok')).toBeTruthy();
    });
});
