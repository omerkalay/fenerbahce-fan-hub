import { describe, expect, it } from 'vitest';
import { pickRole, toRole } from './playerRoles.js';

const repeat = (role, count) => Array.from({ length: count }, () => role);

describe('toRole', () => {
    it.each([
        // The central pair and the wingers of the same 4-2-3-1.
        [16, '4-2-3-1', 'CM'], [17, '4-2-3-1', 'CM'], [32, '4-2-3-1', 'LW'], [33, '4-2-3-1', 'RW'], [14, '4-2-3-1', 'AM'],
        [17, '4-3-3', 'CM'], [25, '4-3-3', 'RW'],
        [16, '4-4-2', 'LW'], [17, '4-1-4-1', 'RW'], [6, '4-1-4-1', 'DM'],
        [16, '3-5-2', 'LB'], [17, '3-4-1-2', 'RB'],
        [4, '4-4-2', 'CB'], [27, '4-4-2', null], [16, undefined, null]
    ])('reads ESPN position %s in %s as %s', (positionId, formation, role) => {
        expect(toRole({ positionId, formation })).toBe(role);
    });

    it('treats paired forwards as strikers unless one plays between them', () => {
        expect(toRole({ positionId: 20, formation: '4-4-2', lineupPositionIds: ['20', '21'] })).toBe('ST');
        expect(toRole({ positionId: 20, formation: '3-4-3', lineupPositionIds: ['20', '19', '21'] })).toBe('LW');
    });
});

describe('pickRole', () => {
    it('takes the most common role and needs three starts', () => {
        expect(pickRole([[...repeat('RW', 17), ...repeat('AM', 7)]])).toBe('RW');
        expect(pickRole([repeat('CB', 2)])).toBeNull();
        expect(pickRole([['CB'], repeat('CB', 2)])).toBe('CB');
    });

    it('names no side for a player who uses both', () => {
        expect(pickRole([[...repeat('LW', 11), ...repeat('RW', 5)]])).toBe('W');
        expect(pickRole([[...repeat('LB', 3), ...repeat('RB', 3)]])).toBe('FB');
        expect(pickRole([[...repeat('RB', 13), 'LB']])).toBe('RB');
    });

    it('counts the latest season double', () => {
        expect(pickRole([repeat('AM', 6), [...repeat('AM', 8), ...repeat('CM', 14)]])).toBe('AM');
    });
});
