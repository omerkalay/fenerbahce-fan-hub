import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceStorage } from './deviceStorage';

describe('deviceStorage', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('remembers until the page closes while the browser blocks its storage', () => {
        const refuse = () => { throw new DOMException('blocked', 'SecurityError'); };
        vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
        deviceStorage.setItem('a', '1');
        expect(deviceStorage.getItem('a')).toBe('1');
        deviceStorage.removeItem('a');
        expect(deviceStorage.getItem('a')).toBeNull();
    });

    it('goes by what was written last when only writing fails', () => {
        const stored = new Map([['b', 'old']]);
        let isFull = true;
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => {
                if (isFull) throw new DOMException('full', 'QuotaExceededError');
                stored.set(key, value);
            },
            removeItem: (key: string) => stored.delete(key)
        });
        expect(deviceStorage.getItem('b')).toBe('old');
        deviceStorage.setItem('b', 'new');
        expect(deviceStorage.getItem('b')).toBe('new');
        isFull = false;
        deviceStorage.setItem('b', 'newer');
        expect([deviceStorage.getItem('b'), stored.get('b')]).toEqual(['newer', 'newer']);
        deviceStorage.removeItem('b');
        expect(deviceStorage.getItem('b')).toBeNull();
    });
});
