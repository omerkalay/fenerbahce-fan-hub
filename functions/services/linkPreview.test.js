import { describe, expect, it, vi } from 'vitest';
import { buildLinkPreview, parsePageMetadata, parseTweetEmbed } from './linkPreview.js';
import { isPublicAddress, parsePublicUrl } from '../utils/publicFetch.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const reply = (body, contentType = 'text/html') => ({ status: 200, headers: { 'content-type': contentType }, body: Buffer.from(body), url: 'https://haber.example.com/a' });

describe('link addresses', () => {
    it('allows only public https pages', () => {
        expect(parsePublicUrl('https://x.com/a/status/1')?.hostname).toBe('x.com');
        for (const value of [
            'http://example.com', 'https://localhost/', 'https://127.0.0.1/', 'https://2130706433/', 'https://[::1]/',
            'https://metadata.google.internal/', 'https://user:pass@example.com/', 'https://example.com:8443/', 'javascript:alert(1)', ''
        ]) expect(parsePublicUrl(value), value).toBeNull();
    });

    it('recognises private network addresses', () => {
        for (const value of ['10.0.0.1', '127.0.0.1', '169.254.169.254', '192.168.1.1', '172.20.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1', '64:ff9b::a00:1']) {
            expect(isPublicAddress(value), value).toBe(false);
        }
        expect(isPublicAddress('8.8.8.8')).toBe(true);
        expect(isPublicAddress('2606:4700::1111')).toBe(true);
    });
});

describe('link previews', () => {
    it('reads a tweet and drops tracking and the picture link', async () => {
        const html = '<blockquote class="twitter-tweet"><p lang="tr" dir="ltr">Ne ma&ccedil;t&#305; ama!<br>Fener &amp; biz <a href="https://t.co/x">pic.twitter.com/AbC1</a></p>&mdash; Ad (@ad) <a href="#">22 Aralık</a></blockquote>';
        expect(parseTweetEmbed({ html, author_name: 'Ad', author_url: 'https://twitter.com/ad' }))
            .toEqual({ author: 'Ad', handle: '@ad', text: 'Ne maçtı ama!\nFener & biz' });

        const fetcher = vi.fn(async () => reply(JSON.stringify({ html, author_name: 'Ad', author_url: 'https://x.com/ad' })));
        const preview = await buildLinkPreview('https://twitter.com/ad/status/123?s=20&t=abc', { fetcher });
        expect(preview.link).toMatchObject({ url: 'https://x.com/ad/status/123', site: 'x', handle: '@ad' });
        expect(fetcher.mock.calls[0][0]).toContain('https://publish.x.com/oembed?');
    });

    it('reads page metadata in any attribute order and quoting', () => {
        expect(parsePageMetadata(`<title>yedek</title><meta content="Derbi &quot;bitti&quot;" property="og:title">
            <meta name='description' content='Kadıköy&#39;de gece'><meta property="og:image" content="/k.jpg?a=1&amp;b=2">`))
            .toEqual({ title: 'Derbi "bitti"', text: "Kadıköy'de gece", siteName: '', image: '/k.jpg?a=1&b=2' });
    });

    it('keeps a page picture only when it really is a picture', async () => {
        const page = '<meta property="og:title" content="Haber"><meta property="og:image" content="/k.jpg">';
        const withImage = await buildLinkPreview('https://haber.example.com/a', {
            fetcher: async (url) => (url.endsWith('/k.jpg') ? reply(JPEG, 'image/jpeg') : reply(page))
        });
        expect(withImage.image.contentType).toBe('image/jpeg');
        const fake = await buildLinkPreview('https://haber.example.com/a', {
            fetcher: async (url) => (url.endsWith('/k.jpg') ? reply('<html>', 'image/jpeg') : reply(page))
        });
        expect(fake).toMatchObject({ link: { title: 'Haber' }, image: null });
    });

    it('still gives a plain card when the site refuses', async () => {
        const fetcher = async () => { throw new Error('403'); };
        expect((await buildLinkPreview('https://www.instagram.com/p/abc/', { fetcher })).link)
            .toMatchObject({ site: 'instagram', title: 'instagram.com' });
        expect((await buildLinkPreview('https://x.com/ad/status/9', { fetcher })).link.title).toBe('X gönderisi · @ad');
        expect(await buildLinkPreview('https://10.0.0.1/', { fetcher })).toBeNull();
    });
});
