import { describe, expect, it } from 'vitest';
import { findUniquePlayer } from './playerNameMatch.js';

const find = (name, squad) => findUniquePlayer(name, squad.map(([id, playerName]) => ({ id, name: playerName })))?.id ?? null;

describe('findUniquePlayer', () => {
    it('accepts another spelling of a long first name', () => {
        expect(find('Alexey Batrakov', [[1, 'Aleksey Batrakov'], [2, 'Victor Osimhen']])).toBe(1);
        expect(find('Mehmet Yılmaz', [[1, 'Murat Yılmaz']])).toBeNull();
        expect(find('Alexey Batrakov', [[1, 'Aleksey Batrakov'], [2, 'Alexej Batrakov']])).toBeNull();
    });

    it('counts a player listed twice once', () => {
        expect(find('Donyell Malen', [[1, 'Donyell Malen'], [1, 'Donyell Malen']])).toBe(1);
        expect(find('Donyell Malen', [[1, 'Donyell Malen'], [2, 'Donyell Malen']])).toBeNull();
    });
});
