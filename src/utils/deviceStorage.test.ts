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
});
