import { describe, expect, it } from 'vitest';
import { formations } from '../data/formations';
import type { Player } from '../types';
import { buildXiOutcome, describeCorrect } from './xiOutcome';

const ROLES = ['ST', 'GK', 'CB', 'LB', 'CB', 'RB', 'DM', 'CM', 'LW', 'AM', 'RW', 'GK'];
const squad = ROLES.map((role, index) => ({ id: index + 1, name: `Oyuncu Soyad${index + 1}`, number: index + 1, position: 'M', role })) as Player[];
const players = squad.slice(0, 11).map(({ id, name, number }) => ({ id, name, number }));
const starters = players.map(({ id, name }) => ({ id, name }));

describe('describeCorrect', () => {
    it('gives every number its ending', () => {
        expect([0, 1, 2, 3, 6, 8, 9, 10, 11].map(describeCorrect)).toEqual([
            '11 oyuncudan hiçbirini bilemedin', '11 oyuncudan 1’ini bildin', '11 oyuncudan 2’sini bildin', '11 oyuncudan 3’ünü bildin',
            '11 oyuncudan 6’sını bildin', '11 oyuncudan 8’ini bildin', '11 oyuncudan 9’unu bildin', '11 oyuncudan 10’unu bildin',
            '11 oyuncunun hepsini bildin'
        ]);
    });
});

describe('buildXiOutcome', () => {
    it('puts players without a saved place where they really play', () => {
        const outcome = buildXiOutcome({ players, formation: '4-2-3-1' }, { predictions: 1, starters }, squad)!;
        expect(outcome).toMatchObject({ correct: 11, points: 16, missed: [], hasNames: false });
        expect(outcome.picks[0].id).toBe(2);
        expect(outcome.picks[10].id).toBe(1);
        const at = (id: number) => outcome.picks.find((player) => player.id === id)!;
        expect(at(4).left).toBeLessThan(20);
        expect(at(6).left).toBeGreaterThan(80);
    });

    it.each(Object.keys(formations))('keeps saved places and the lines of %s apart', (formation) => {
        const slots = Object.keys((formations as Record<string, object>)[formation]);
        const outcome = buildXiOutcome({ players: players.map((player, index) => ({ ...player, slot: slots[index] })), formation }, { predictions: 1, starters }, squad)!;
        const tops = [...new Set(outcome.picks.map(({ top }) => Math.round(top)))];
        expect(new Set(outcome.picks.map(({ left, top }) => `${left}/${top}`)).size).toBe(11);
        tops.slice(1).forEach((top, index) => expect(tops[index] - top).toBeGreaterThanOrEqual(15));
    });

    it('knows the diamond from before its name was saved whole', () => {
        const slots = Object.keys(formations['4-1-2-1-2 Diamond']);
        const placed = players.map((player, index) => ({ ...player, slot: slots[index] }));
        const draw = (formation: string) => buildXiOutcome({ players: placed, formation }, { predictions: 1, starters }, squad)!.picks.map(({ id, left, top }) => [id, left, top]);
        expect(draw('4-1-2-1-2 Diamon')).toEqual(draw('4-1-2-1-2 Diamond'));
        expect(draw('4-1-2-1-2 Diamond')).not.toEqual(draw('4-2-3-1'));
    });

    it('shows nothing for a broken record', () => {
        const broken = (change: unknown) => [...players.slice(0, 10), change] as typeof players;
        expect(buildXiOutcome({ players: broken(null) }, { predictions: 1, starters }, squad)).toBeNull();
        expect(buildXiOutcome({ players: broken(players[0]) }, { predictions: 1, starters }, squad)).toBeNull();
        expect(buildXiOutcome({ players }, { predictions: 1, starters: broken(null) }, squad)).toBeNull();
    });

    it('counts a starter nobody knows as missed, and waits for a full lineup', () => {
        const unknown = [...starters.slice(0, 10), { name: 'Yeni Transfer' }];
        const outcome = buildXiOutcome({ players }, { predictions: 6, picks: { 1: 3 }, starters: unknown }, squad)!;
        expect(outcome).toMatchObject({ correct: 10, points: 12, hasNames: true });
        expect(outcome.missed).toMatchObject([{ id: null, name: 'Yeni Transfer', percent: null }]);
        expect(outcome.picks.find(({ id }) => id === 1)!.percent).toBe(50);
        expect(buildXiOutcome({ players }, { predictions: 6 }, squad)).toBeNull();
        expect(buildXiOutcome({ players: [] }, { predictions: 6, starters }, squad)).toBeNull();
    });
});
