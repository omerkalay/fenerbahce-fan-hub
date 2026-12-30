import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshBirthdays } = await import('./birthdays.js');

describe('refreshBirthdays', () => {
    it('stores dates of squad players only and keeps the list on an empty answer', async () => {
        const set = vi.fn();
        const database = { ref: () => ({ set }) };
        const squad = [{ id: 361004, name: 'Marco Asensio' }, { id: 5, name: 'Kuzey Sapaz' }];
        const athletes = [
            { displayName: 'Marco Asensio', dateOfBirth: '1996-01-21T08:00Z' },
            { displayName: 'Kuzey Sapaz' },
            { displayName: 'Eski Oyuncu', dateOfBirth: '1990-01-01T08:00Z' }
        ];
        expect(await refreshBirthdays({ squad, database, fetchJson: async () => ({ athletes }) })).toBe(1);
        expect(set).toHaveBeenCalledWith([{ id: 361004, name: 'Marco Asensio', date: '1996-01-21' }]);
        set.mockClear();
        expect(await refreshBirthdays({ squad, database, fetchJson: async () => ({}) })).toBe(0);
        expect(set).not.toHaveBeenCalled();
    });
});
