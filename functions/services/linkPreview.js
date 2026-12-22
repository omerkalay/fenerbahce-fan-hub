const { fetchPublic, parsePublicUrl } = require('../utils/publicFetch');
const { detectImageType } = require('../utils/shareImage');

const MAX_LINK_IMAGE_BYTES = 2 * 1024 * 1024;
const NAMED_ENTITIES = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
    rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ccedil: 'ç', Ccedil: 'Ç', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü'
};

const decodeEntities = (value) => String(value || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] !== '#') return NAMED_ENTITIES[code] ?? match;
    const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
});

const cleanText = (value, maxLength) => {
    const text = decodeEntities(value).replace(/[ \t\r\f\v]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    const characters = Array.from(text);
    return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join('').trimEnd()}…` : text;
};

const hostMatches = (hostname, domain) => hostname === domain || hostname.endsWith(`.${domain}`);

const describeSite = (url) => {
    const hostname = url.hostname.toLowerCase();
    if (hostMatches(hostname, 'x.com') || hostMatches(hostname, 'twitter.com')) return { site: 'x', siteName: 'X' };
    if (hostMatches(hostname, 'instagram.com')) return { site: 'instagram', siteName: 'Instagram' };
    if (hostMatches(hostname, 'youtube.com') || hostname === 'youtu.be') return { site: 'youtube', siteName: 'YouTube' };
    return { site: 'web', siteName: hostname.replace(/^www\./, '') };
};

/** Returns the clean address of a tweet, without the tracking part X adds when copying. */
const normalizeTweetUrl = (url) => {
    const match = url.pathname.match(/^\/([A-Za-z0-9_]{1,30})\/status\/(\d{1,25})/);
    return match ? `https://x.com/${match[1]}/status/${match[2]}` : null;
};

const parseTweetEmbed = (payload) => {
    const paragraph = String(payload?.html || '').match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '';
    const text = paragraph
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/\s*pic\.(?:twitter|x)\.com\/\w+\s*$/i, '');
    const handle = String(payload?.author_url || '').match(/^https:\/\/(?:twitter|x)\.com\/(\w{1,30})$/)?.[1];
    return {
        author: cleanText(payload?.author_name, 80),
        handle: handle ? `@${handle}` : '',
        text: cleanText(text, 600)
    };
};

const decodeHtml = ({ body, headers }) => {
    const declared = String(headers['content-type'] || '').match(/charset=["']?([\w-]+)/i)?.[1]
        || body.toString('latin1', 0, 2048).match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1]
        || 'utf-8';
    try {
        return new TextDecoder(declared).decode(body);
    } catch {
        return body.toString('utf8');
    }
};

const parsePageMetadata = (html) => {
    const meta = {};
    for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
        const attributes = {};
        for (const [, name, , double, single] of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
            attributes[name.toLowerCase()] = double ?? single ?? '';
        }
        const key = String(attributes.property || attributes.name || '').toLowerCase();
        if (key && attributes.content && !meta[key]) meta[key] = attributes.content;
    }
    return {
        title: cleanText(meta['og:title'] || meta['twitter:title'] || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1], 160),
        text: cleanText(meta['og:description'] || meta['twitter:description'] || meta.description, 280),
        siteName: cleanText(meta['og:site_name'], 60),
        image: decodeEntities(meta['og:image'] || meta['og:image:url'] || meta['twitter:image']).trim()
    };
};

const fetchLinkImage = async (address, baseUrl, fetcher) => {
    if (!address) return null;
    try {
        const { body } = await fetcher(new URL(address, baseUrl).href, { accept: 'image/*', maxBytes: MAX_LINK_IMAGE_BYTES });
        const contentType = detectImageType(body);
        return contentType ? { contentType, buffer: body } : null;
    } catch (error) {
        console.warn('Link picture skipped:', error?.message || 'unknown');
        return null;
    }
};

const fetchJson = async (address, fetcher) => (
    JSON.parse((await fetcher(address, { accept: 'application/json' })).body.toString('utf8'))
);

/**
 * Describes a shared link. A site that refuses the preview still gives a plain
 * card with its name, so the link itself can always be shared.
 */
const buildLinkPreview = async (value, { fetcher = fetchPublic } = {}) => {
    const url = parsePublicUrl(value);
    if (!url) return null;
    const { site, siteName } = describeSite(url);
    const tweetUrl = site === 'x' ? normalizeTweetUrl(url) : null;
    const link = { url: tweetUrl || url.href, site, siteName, title: '', text: '', author: '', handle: '' };
    let image = null;

    try {
        if (tweetUrl) {
            Object.assign(link, parseTweetEmbed(await fetchJson(
                `https://publish.x.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(tweetUrl)}`,
                fetcher
            )));
        } else if (site === 'youtube') {
            const video = await fetchJson(
                `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.href)}`,
                fetcher
            );
            link.title = cleanText(video.title, 160);
            link.author = cleanText(video.author_name, 80);
            image = await fetchLinkImage(video.thumbnail_url, url, fetcher);
        } else {
            const page = await fetcher(url.href, { accept: 'text/html', allowPartial: true });
            const metadata = parsePageMetadata(decodeHtml(page));
            link.title = metadata.title;
            link.text = metadata.text === metadata.title ? '' : metadata.text;
            if (site === 'web' && metadata.siteName) link.siteName = metadata.siteName;
            image = await fetchLinkImage(metadata.image, page.url || url, fetcher);
        }
    } catch (error) {
        console.warn(`Link preview unavailable for ${url.hostname}:`, error?.message || 'unknown');
    }

    if (!link.title && !link.text && !link.author) {
        link.title = tweetUrl ? `X gönderisi · @${tweetUrl.split('/')[3]}` : url.hostname.replace(/^www\./, '');
    }
    return { link, image };
};

module.exports = { buildLinkPreview, parsePageMetadata, parseTweetEmbed };
