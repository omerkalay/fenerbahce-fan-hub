import { describe, expect, it } from 'vitest';
import template from '../../public/firebase-messaging-sw-template.js?raw';

const ORIGIN = 'https://omerkalay.com';

/** The policy lives in the service worker, so read it from there. */
const policySource = template.slice(0, template.indexOf("self.addEventListener('notificationclick'"));
const resolveNotificationTarget = new Function('self', `${policySource}\nreturn resolveNotificationTarget;`)({
    location: { origin: ORIGIN },
}) as (url: unknown) => { url: string; external: boolean };

describe('notification link policy', () => {
    it.each([
        'https://omerkalay.com/fenerbahce-fan-hub/',
        'https://x.com/baska/status/123456',
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://vm.tiktok.com/ZMabc123/',
        'https://www.example.com/haber?id=5'
    ])('accepts an https notification link: %s', (url) => {
        expect(resolveNotificationTarget(url).url).toBe(url);
    });

    it.each([
        'http://www.youtube.com/watch?v=1',
        'https://user:pass@x.com/Fenerbahce/status/123',
        'javascript:alert(1)'
    ])('falls back for an unsafe notification link: %s', (url) => {
        expect(resolveNotificationTarget(url)).toEqual({
            url: 'https://omerkalay.com/fenerbahce-fan-hub/',
            external: false
        });
    });

    it('opens only other sites outside the app', () => {
        expect(resolveNotificationTarget('https://youtu.be/dQw4w9WgXcQ').external).toBe(true);
        expect(resolveNotificationTarget('https://omerkalay.com/').external).toBe(true);
        expect(resolveNotificationTarget('https://omerkalay.com/fenerbahce-fan-hub/?anket=1').external).toBe(false);
    });
});
