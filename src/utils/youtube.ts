const VIDEO_ID = /^[\w-]{11}$/;

const parseStart = (value: string | null): number => {
    const match = value?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    return match ? (Number(match[1]) || 0) * 3600 + (Number(match[2]) || 0) * 60 + (Number(match[3]) || 0) : 0;
};

export interface YouTubeVideo {
    embedUrl: string;
    /** Shorts are taller than wide. */
    isShort: boolean;
}

/** Address of YouTube's own player for a video link; null for a channel, a playlist or another site. */
export const getYouTubeVideo = (link: string): YouTubeVideo | null => {
    let url: URL;
    try {
        url = new URL(link);
    } catch {
        return null;
    }
    const host = url.hostname.toLowerCase().replace(/^(?:www|m|music)\./, '');
    const [first, second] = url.pathname.split('/').filter(Boolean);
    let id: string | null | undefined;
    if (host === 'youtu.be') id = first;
    else if (host === 'youtube.com') id = first === 'watch' ? url.searchParams.get('v') : /^(?:shorts|live|embed)$/.test(first) ? second : null;
    if (!id || !VIDEO_ID.test(id)) return null;

    const start = parseStart(url.searchParams.get('t') ?? url.searchParams.get('start'));
    return {
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0${start ? `&start=${start}` : ''}`,
        isShort: host === 'youtube.com' && first === 'shorts'
    };
};
