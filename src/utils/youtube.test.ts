import { describe, expect, it } from 'vitest';
import { getYouTubeVideo } from './youtube';

describe('getYouTubeVideo', () => {
    it.each([
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=share',
        'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://youtu.be/dQw4w9WgXcQ?si=abc',
        'https://www.youtube.com/live/dQw4w9WgXcQ',
        'https://youtube.com/shorts/dQw4w9WgXcQ',
    ])('plays %s in the private player', (link) => {
        const video = getYouTubeVideo(link);
        expect(video?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&playsinline=1&rel=0');
        expect(video?.isShort).toBe(link.includes('/shorts/'));
    });

    it('starts at the shared moment', () => {
        expect(getYouTubeVideo('https://youtu.be/dQw4w9WgXcQ?t=1m30s')?.embedUrl).toMatch(/&start=90$/);
        expect(getYouTubeVideo('https://youtu.be/dQw4w9WgXcQ?t=42')?.embedUrl).toMatch(/&start=42$/);
    });

    it.each([
        'https://www.youtube.com/@fenerbahce',
        'https://www.youtube.com/playlist?list=PL123',
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ%22onload',
        'https://youtube.com.example.com/watch?v=dQw4w9WgXcQ',
        'nope',
    ])('leaves %s as a plain link', (link) => expect(getYouTubeVideo(link)).toBeNull());
});
