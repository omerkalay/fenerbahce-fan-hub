import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');
const { refreshCachedImage } = await import('./imageCache.js');

describe('refreshCachedImage', () => {
    const set = vi.fn();
    const useRecord = (record) => {
        config.db.ref = () => ({ once: async () => ({ val: () => record }), set });
    };

    beforeEach(() => {
        set.mockReset();
        vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    it('keeps the stored picture when the source has none', async () => {
        useRecord({ contentType: 'image/png', body: 'AAAA', updatedAt: 1 });
        await refreshCachedImage('player', 7);
        expect(set).not.toHaveBeenCalled();
    });

    it('remembers a missing picture when nothing is stored', async () => {
        useRecord(null);
        await refreshCachedImage('player', 7);
        expect(set).toHaveBeenCalledWith(expect.objectContaining({ missing: true }));
    });
});
