import { describe, expect, it } from 'vitest';
import { describePosition } from './playerPosition';

describe('describePosition', () => {
    it('prefers the real role and falls back to the general position', () => {
        expect(describePosition({ role: 'W', position: 'M' })).toBe('Kanat');
        expect(describePosition({ role: null, position: 'D' })).toBe('Defans');
        expect(describePosition({ role: 'XX', position: 'F' })).toBe('Forvet');
        expect(describePosition({ position: '' })).toBeNull();
    });
});
