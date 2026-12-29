import { beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');
const { ensureStoredImage, refreshCachedImage } = await import('./imageCache.js');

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

    it('makes a fresh but heavy stored picture lighter without fetching it again', async () => {
        const update = vi.fn();
        const png = await sharp({ create: { width: 150, height: 150, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 20 } } }).png().toBuffer();
        const record = { contentType: 'image/png', body: png.toString('base64'), updatedAt: Date.now() };
        config.db.ref = () => ({ once: async () => ({ val: () => record }), set, update });
        expect(await refreshCachedImage('player', 7)).toBe(false);
        expect(update).toHaveBeenCalledWith({ contentType: 'image/webp', body: expect.any(String) });
        expect(fetch).not.toHaveBeenCalled();
        expect(set).not.toHaveBeenCalled();
    });

    it('remembers a missing picture when nothing is stored', async () => {
        useRecord(null);
        await refreshCachedImage('player', 7);
        expect(set).toHaveBeenCalledWith(expect.objectContaining({ missing: true }));
    });

    it('never fetches a stored picture again when it is kept for good', async () => {
        useRecord({ contentType: 'image/png', body: 'AAAA', updatedAt: 1 });
        expect(await ensureStoredImage('player', 7)).toBe(true);
        expect(fetch).not.toHaveBeenCalled();
    });

    it('leaves a new or recently missing picture alone when it may not fetch', async () => {
        useRecord(null);
        expect(await ensureStoredImage('player', 7, { canFetch: () => false })).toBe(false);
        useRecord({ missing: true, updatedAt: Date.now() });
        expect(await ensureStoredImage('player', 7)).toBe(false);
        expect(fetch).not.toHaveBeenCalled();
    });
});
