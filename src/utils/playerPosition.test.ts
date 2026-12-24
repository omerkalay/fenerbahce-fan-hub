import { describe, expect, it } from 'vitest';
import { FORMATION_PLACE_SLOTS, formations } from '../data/formations';
import { describePosition, describeSlot, fitsSlot } from './playerPosition';

describe('describePosition', () => {
    it('prefers the real role and falls back to the general position', () => {
        expect(describePosition({ role: 'W', position: 'M' })).toBe('Kanat');
        expect(describePosition({ role: null, position: 'D' })).toBe('Defans');
        expect(describePosition({ role: 'XX', position: 'F' })).toBe('Forvet');
        expect(describePosition({ position: '' })).toBeNull();
    });
});

describe('fitsSlot', () => {
    it('knows a role for every place in every formation', () => {
        const slots = [...Object.values(formations).flatMap(Object.keys), ...Object.values(FORMATION_PLACE_SLOTS).flat()];
        expect(slots.filter((slot) => !describeSlot(slot))).toEqual([]);
    });

    it('matches players to the places they play in', () => {
        expect(fitsSlot({ role: 'W', position: 'M' }, 'RAM')).toBe(true);
        expect(fitsSlot({ role: 'LW', position: 'F' }, 'RAM')).toBe(false);
        expect(fitsSlot({ role: 'CB', position: 'D' }, 'CB2')).toBe(true);
        expect(fitsSlot({ role: null, position: 'D' }, 'CB2')).toBe(false);
        expect(fitsSlot({ role: null, position: 'G' }, 'GK')).toBe(true);
    });
});
